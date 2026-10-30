import { pipeline } from "node:stream/promises";
import type { Request, Response } from "express";
import type { Readable } from "node:stream";
import type { Prisma, PrismaClient } from "@prisma/client";
import { hashSecretToken } from "../../lib/secretTokens";
import { HttpError } from "../../middleware/errorHandler";
import { ReceiverService, assertShareAvailable } from "./receiver.service";
import type { FileStorage } from "./storage/fileStorage";
import type { DirectStorage } from "./storage/supabaseStorage";
import { DOWNLOAD_LEASE_REFRESH_MS, DOWNLOAD_LEASE_TTL_MS } from "./activityLeases";

const SIGNED_DOWNLOAD_SECONDS = 60;

type DownloadFile = {
  originalName: string;
  storageKey: string;
  sizeBytes: bigint;
  status: string;
};

const contentDisposition = (originalName: string): string => {
  const sanitized = Array.from(originalName.replace(/[\\/\u0000-\u001f\u007f]/g, "_").trim()).slice(0, 255).join("") || "download";
  const fallback = sanitized.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(sanitized).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
};

export class DownloadService {
  private readonly receiverService: ReceiverService;

  constructor(
    private readonly db: PrismaClient,
    private readonly storage: FileStorage,
    receiverService?: ReceiverService,
    private readonly direct?: DirectStorage,
  ) {
    this.receiverService = receiverService ?? new ReceiverService(db);
  }

  async download(rawShareToken: string, fileId: string, authorization: string | undefined, request: Request, response: Response): Promise<void> {
    const share = await this.db.share.findUnique({
      where: { tokenHash: hashSecretToken(rawShareToken) },
      select: { id: true, status: true, expiresAt: true, downloadsUsed: true, maxDownloads: true, passwordHash: true },
    });
    if (!share) throw new HttpError(404, "Share not found");
    assertShareAvailable(share, new Date());

    if (share.passwordHash && !await this.receiverService.hasValidAccessToken(share.id, authorization)) {
      throw new HttpError(401, "Receiver authorization required");
    }

    const file = await this.db.sharedFile.findFirst({
      where: { id: fileId, shareId: share.id },
      select: { originalName: true, storageKey: true, sizeBytes: true, status: true },
    }) as DownloadFile | null;
    if (!file || file.status !== "STORED") throw new HttpError(404, "File unavailable");
    if (this.direct) return this.downloadDirect(this.direct, share, fileId, file, authorization, response);

    let source: Readable;
    let leaseId: string | undefined;
    let refreshTask: Promise<void> | undefined;
    let refreshTimer: ReturnType<typeof setInterval> | undefined;
    try {
      // Open the trusted database key before claiming quota so missing files do not consume a slot.
      source = await this.storage.openRead(file.storageKey);
    } catch {
      throw new HttpError(404, "File unavailable");
    }

    try {
      if (request.aborted || response.destroyed) {
        source.destroy();
        return;
      }
      leaseId = await this.claimDownload(share, fileId, authorization);

      refreshTimer = setInterval(() => {
        if (refreshTask) return;
        refreshTask = this.db.downloadLease.updateMany({
          where: { id: leaseId, expiresAt: { gt: new Date() } },
          data: { expiresAt: new Date(Date.now() + DOWNLOAD_LEASE_TTL_MS) },
        }).then((result) => {
          if (result.count !== 1) throw new Error("Download lease expired");
        }).catch(() => {
          source.destroy();
          response.destroy();
        }).finally(() => { refreshTask = undefined; });
      }, DOWNLOAD_LEASE_REFRESH_MS);
      refreshTimer.unref();

      response.statusCode = 200;
      response.setHeader("Content-Type", "application/octet-stream");
      response.setHeader("Content-Disposition", contentDisposition(file.originalName));
      response.setHeader("Content-Length", file.sizeBytes.toString());
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader("Accept-Ranges", "none");
      response.setHeader("Cache-Control", "no-store");
      response.flushHeaders();
      await pipeline(source, response);
    } catch (error: unknown) {
      source.destroy();
      if (response.headersSent || response.destroyed) {
        // Once headers are sent the client has started a counted transfer; terminate a truncated stream.
        if (!response.destroyed) response.destroy();
        return;
      }
      throw error;
    } finally {
      if (refreshTimer) clearInterval(refreshTimer);
      if (refreshTask) await refreshTask;
      if (leaseId) {
        await this.db.downloadLease.deleteMany({ where: { id: leaseId } }).catch(() => {
          // If release cannot reach PostgreSQL, the lease expires on its own after five minutes.
          console.error("Download lease release failed");
        });
      }
    }
  }

  /**
   * Locks the share while validating authorization, consuming quota, and installing the lease.
   * Cleanup claims take the same row lock, so it cannot delete the file between these steps.
   */
  private claimDownload(share: { id: string; passwordHash: string | null }, fileId: string, authorization: string | undefined): Promise<string> {
    return this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const available = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Share"
        WHERE "id" = ${share.id}::uuid
          AND "status" = 'ACTIVE'::"ShareStatus"
          AND "expiresAt" IS NOT NULL
          AND "expiresAt" > ${new Date()}
          AND "downloadsUsed" < "maxDownloads"
        FOR UPDATE
      `;
      if (available.length !== 1) throw new HttpError(410, "Share is no longer available");
      if (share.passwordHash && !await this.receiverService.hasValidAccessToken(share.id, authorization, transaction)) {
        throw new HttpError(401, "Receiver authorization required");
      }

      // This conditional update remains the authoritative atomic download counter.
      const counted = await transaction.$queryRaw<Array<{ id: string }>>`
        UPDATE "Share"
        SET "downloadsUsed" = "downloadsUsed" + 1,
            "status" = CASE
              WHEN "downloadsUsed" + 1 >= "maxDownloads" THEN 'EXHAUSTED'::"ShareStatus"
              ELSE 'ACTIVE'::"ShareStatus"
            END
        WHERE "id" = ${share.id}::uuid
          AND "status" = 'ACTIVE'::"ShareStatus"
          AND "expiresAt" IS NOT NULL
          AND "expiresAt" > ${new Date()}
          AND "downloadsUsed" < "maxDownloads"
        RETURNING "id"
      `;
      if (counted.length !== 1) throw new HttpError(410, "Share is no longer available");

      const lease = await transaction.downloadLease.create({
        data: {
          shareId: share.id,
          fileId,
          expiresAt: new Date(Date.now() + DOWNLOAD_LEASE_TTL_MS),
        },
        select: { id: true },
      });
      return lease.id;
    });
  }

  /** Object storage mode: count the download, then hand the browser a short-lived signed URL instead of streaming. */
  private async downloadDirect(
    direct: DirectStorage,
    share: { id: string; passwordHash: string | null },
    fileId: string,
    file: DownloadFile,
    authorization: string | undefined,
    response: Response,
  ): Promise<void> {
    let url: string;
    try {
      // Sign before claiming quota so a missing object does not consume a download.
      url = await direct.createDownloadUrl(file.storageKey, file.originalName, SIGNED_DOWNLOAD_SECONDS);
    } catch {
      throw new HttpError(404, "File unavailable");
    }
    // The lease is left to expire on its own: it keeps cleanup away from the object while the signed URL is live.
    await this.claimDownload(share, fileId, authorization);
    response.status(200).json({ url, expiresInSeconds: SIGNED_DOWNLOAD_SECONDS });
  }
}
