import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { CLEANUP_CLAIM_REFRESH_MS, CLEANUP_CLAIM_TTL_MS, UPLOAD_LEASE_TTL_MS } from "../shares/activityLeases";
import type { FileStorage } from "../shares/storage/fileStorage";

export type CleanupStats = {
  sharesExamined: number;
  sharesExpired: number;
  sharesDeleted: number;
  filesDeleted: number;
  cleanupFailures: number;
};

export type CleanupOptions = {
  pendingUploadTtlMs: number;
  batchSize: number;
};

type CleanupClaim = { id: string; token: string };

const errorType = (error: unknown): string => error instanceof Error ? error.name : "UnknownError";

export class CleanupService {
  constructor(
    private readonly db: PrismaClient,
    private readonly storage: FileStorage,
    private readonly options: CleanupOptions,
  ) {}

  async runOnce(): Promise<CleanupStats> {
    const stats: CleanupStats = {
      sharesExamined: 0,
      sharesExpired: 0,
      sharesDeleted: 0,
      filesDeleted: 0,
      cleanupFailures: 0,
    };
    const now = new Date();

    const expired = await this.db.share.updateMany({
      where: { status: "ACTIVE", expiresAt: { lte: now } },
      data: { status: "EXPIRED" },
    });
    stats.sharesExpired = expired.count;
    stats.sharesExamined += expired.count;

    await this.db.downloadLease.deleteMany({ where: { expiresAt: { lte: now } } });
    const claims = await this.claimBatch();
    stats.sharesExamined += claims.length;

    const activeClaims = new Set(claims.map((claim) => claim.id));
    const lostClaims = new Set<string>();
    let heartbeatTask: Promise<void> | undefined;
    const heartbeatTimer = setInterval(() => {
      if (heartbeatTask || activeClaims.size === 0) return;
      heartbeatTask = this.refreshClaims(claims[0].token, [...activeClaims])
        .then((ownedIds) => {
          for (const id of activeClaims) if (!ownedIds.has(id)) lostClaims.add(id);
        })
        .catch(() => {
          for (const id of activeClaims) lostClaims.add(id);
        })
        .finally(() => { heartbeatTask = undefined; });
    }, CLEANUP_CLAIM_REFRESH_MS);
    heartbeatTimer.unref();

    try {
      for (const claim of claims) {
        try {
          if (lostClaims.has(claim.id)) throw new Error("Cleanup claim was lost");
          const files = await this.db.sharedFile.findMany({
            where: { shareId: claim.id, status: { not: "DELETED" } },
            select: { id: true, storageKey: true },
          });

          for (const file of files) {
            if (lostClaims.has(claim.id)) throw new Error("Cleanup claim was lost");
            stats.filesDeleted += await this.storage.removeArtifacts(file.storageKey);
            const marked = await this.db.sharedFile.updateMany({
              where: { id: file.id, shareId: claim.id, status: "DELETING" },
              data: { status: "DELETED", uploadTokenHash: null },
            });
            if (marked.count !== 1) throw new Error("File cleanup state changed");
          }

          await this.finalizeShare(claim);
          activeClaims.delete(claim.id);
          stats.sharesDeleted += 1;
        } catch (error: unknown) {
          stats.cleanupFailures += 1;
          console.error("Share cleanup failed", { shareId: claim.id, errorType: errorType(error) });
          await this.releaseForRetry(claim).catch(() => {
            console.error("Share cleanup retry scheduling failed", { shareId: claim.id });
          });
          activeClaims.delete(claim.id);
        }
      }
    } finally {
      clearInterval(heartbeatTimer);
      if (heartbeatTask) await heartbeatTask;
    }

    try {
      const knownFiles = await this.db.sharedFile.findMany({ select: { storageKey: true } });
      const knownKeys = new Set(knownFiles.map((file) => file.storageKey.toLowerCase()));
      stats.filesDeleted += await this.storage.cleanupOrphanedObjects(
        knownKeys,
        new Date(Date.now() - this.options.pendingUploadTtlMs),
      );
    } catch (error: unknown) {
      stats.cleanupFailures += 1;
      console.error("Orphan storage cleanup failed", { errorType: errorType(error) });
    }

    return stats;
  }

  private async claimBatch(): Promise<CleanupClaim[]> {
    const claimToken = randomUUID();
    return this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const candidates = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT s."id"
        FROM "Share" s
        WHERE (
          (s."status" = 'ACTIVE'::"ShareStatus" AND s."expiresAt" IS NOT NULL AND s."expiresAt" <= CURRENT_TIMESTAMP)
          OR (s."status" = 'EXPIRED'::"ShareStatus" AND s."expiresAt" IS NOT NULL AND s."expiresAt" <= CURRENT_TIMESTAMP)
          OR s."status" = 'EXHAUSTED'::"ShareStatus"
          OR (
            s."status" IN ('PENDING_UPLOAD'::"ShareStatus", 'FAILED'::"ShareStatus")
            AND s."createdAt" <= CURRENT_TIMESTAMP - ${this.options.pendingUploadTtlMs} * INTERVAL '1 millisecond'
            AND NOT EXISTS (
              SELECT 1 FROM "SharedFile" recent
              WHERE recent."shareId" = s."id"
                AND recent."updatedAt" > CURRENT_TIMESTAMP - ${this.options.pendingUploadTtlMs} * INTERVAL '1 millisecond'
            )
          )
          OR (
            s."status" = 'DELETING'::"ShareStatus"
            AND (
              (s."cleanupClaimToken" IS NOT NULL AND
                (s."cleanupClaimedAt" IS NULL OR s."cleanupClaimedAt" <= CURRENT_TIMESTAMP - ${CLEANUP_CLAIM_TTL_MS} * INTERVAL '1 millisecond'))
              OR
              (s."cleanupClaimToken" IS NULL AND
                (s."cleanupClaimedAt" IS NULL OR s."cleanupClaimedAt" <= CURRENT_TIMESTAMP -
                  (LEAST(3600000, 30000 * POWER(2, LEAST(GREATEST(s."cleanupAttempts" - 1, 0), 7))) * INTERVAL '1 millisecond')))
            )
          )
        )
        AND NOT EXISTS (
          SELECT 1 FROM "DownloadLease" lease
          WHERE lease."shareId" = s."id" AND lease."expiresAt" > CURRENT_TIMESTAMP
        )
        AND NOT EXISTS (
          SELECT 1 FROM "SharedFile" uploading
          WHERE uploading."shareId" = s."id"
            AND uploading."status" = 'UPLOADING'::"FileStatus"
            AND uploading."updatedAt" > CURRENT_TIMESTAMP - ${UPLOAD_LEASE_TTL_MS} * INTERVAL '1 millisecond'
        )
        ORDER BY s."createdAt" ASC
        LIMIT ${this.options.batchSize}
        FOR UPDATE OF s SKIP LOCKED
      `;
      if (candidates.length === 0) return [];
      const ids = candidates.map((candidate) => candidate.id);
      const claimed = await transaction.share.updateMany({
        where: { id: { in: ids } },
        data: {
          status: "DELETING",
          cleanupClaimedAt: new Date(),
          cleanupClaimToken: claimToken,
          cleanupAttempts: { increment: 1 },
        },
      });
      if (claimed.count !== ids.length) throw new Error("Cleanup claim changed during transaction");
      await transaction.sharedFile.updateMany({
        where: { shareId: { in: ids }, status: { not: "DELETED" } },
        data: { status: "DELETING", uploadTokenHash: null },
      });
      return ids.map((id) => ({ id, token: claimToken }));
    });
  }

  private async refreshClaims(claimToken: string, ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    await this.db.share.updateMany({
      where: { id: { in: ids }, status: "DELETING", cleanupClaimToken: claimToken },
      data: { cleanupClaimedAt: new Date() },
    });
    const stillOwned = await this.db.share.findMany({
      where: { id: { in: ids }, status: "DELETING", cleanupClaimToken: claimToken },
      select: { id: true },
    });
    return new Set(stillOwned.map((share) => share.id));
  }

  private async finalizeShare(claim: CleanupClaim): Promise<void> {
    await this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const remaining = await transaction.sharedFile.count({
        where: { shareId: claim.id, status: { not: "DELETED" } },
      });
      if (remaining !== 0) throw new Error("Share still has files pending deletion");

      await transaction.receiverAccessGrant.deleteMany({ where: { shareId: claim.id } });
      await transaction.downloadLease.deleteMany({ where: { shareId: claim.id } });
      const result = await transaction.share.updateMany({
        where: { id: claim.id, status: "DELETING", cleanupClaimToken: claim.token },
        data: {
          status: "DELETED",
          tokenHash: null,
          managementTokenHash: null,
          passwordHash: null,
          cleanupClaimedAt: null,
          cleanupClaimToken: null,
          deletedAt: new Date(),
        },
      });
      if (result.count !== 1) throw new Error("Cleanup claim was lost before finalization");
    });
  }

  private async releaseForRetry(claim: CleanupClaim): Promise<void> {
    await this.db.share.updateMany({
      where: { id: claim.id, status: "DELETING", cleanupClaimToken: claim.token },
      data: { cleanupClaimToken: null, cleanupClaimedAt: new Date() },
    });
  }
}
