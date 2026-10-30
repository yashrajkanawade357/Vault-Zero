import { createHash, randomUUID } from "node:crypto";
import { Transform } from "node:stream";
import argon2 from "argon2";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Readable } from "node:stream";
import { HttpError } from "../../middleware/errorHandler";
import { generateSecretToken, hashSecretToken } from "../../lib/secretTokens";
import type { CreateShareInput } from "./share.schemas";
import type { FileStorage } from "./storage/fileStorage";
import type { DirectStorage } from "./storage/supabaseStorage";
import { UPLOAD_LEASE_REFRESH_MS } from "./activityLeases";

const bearerToken = (value: string | undefined): string => {
  const match = value?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  if (!match) throw new HttpError(401, "A valid bearer token is required");
  return match[1];
};

export class ShareService {
  constructor(
    private readonly db: PrismaClient,
    private readonly storage: FileStorage,
    /** When set, browsers upload straight to object storage through signed URLs instead of through this API. */
    private readonly direct?: DirectStorage,
  ) {}

  async create(input: CreateShareInput) {
    const managementToken = generateSecretToken();
    const uploadTokens = input.files.map(() => generateSecretToken());
    const passwordHash = input.password ? await argon2.hash(input.password, { type: argon2.argon2id }) : null;
    const share = await this.db.share.create({
      data: {
        managementTokenHash: hashSecretToken(managementToken),
        passwordHash,
        maxDownloads: input.maxDownloads,
        expiryMinutes: input.expiryMinutes,
        status: "PENDING_UPLOAD",
        sharedFiles: {
          create: input.files.map((file, index) => ({
            originalName: file.originalName,
            mimeType: file.mimeType ?? null,
            sizeBytes: BigInt(file.sizeBytes),
            storageKey: randomUUID(),
            uploadTokenHash: hashSecretToken(uploadTokens[index]),
            status: "PENDING_UPLOAD",
          })),
        },
      },
      include: { sharedFiles: true },
    });

    const direct = this.direct;
    if (direct) {
      return {
        id: share.id,
        status: share.status,
        managementToken,
        files: await Promise.all(share.sharedFiles.map(async (file) => ({
          id: file.id,
          originalName: file.originalName,
          sizeBytes: Number(file.sizeBytes),
          ...await direct.createUploadTarget(file.storageKey, file.mimeType ?? "application/octet-stream"),
        }))),
      };
    }

    return {
      id: share.id,
      status: share.status,
      managementToken,
      files: share.sharedFiles.map((file, index) => ({
        id: file.id,
        originalName: file.originalName,
        sizeBytes: Number(file.sizeBytes),
        uploadToken: uploadTokens[index],
        uploadUrl: `/api/v1/shares/${share.id}/files/${file.id}`,
      })),
    };
  }

  async upload(shareId: string, fileId: string, authorization: string | undefined, source: Readable, contentLength?: string) {
    if (this.direct) throw new HttpError(404, "Upload is unavailable");
    const rawToken = bearerToken(authorization);
    const file = await this.db.sharedFile.findFirst({ where: { id: fileId, shareId }, include: { share: true } });
    if (!file || file.share.status !== "PENDING_UPLOAD" || file.status !== "PENDING_UPLOAD" || file.uploadTokenHash !== hashSecretToken(rawToken)) {
      throw new HttpError(404, "Upload is unavailable");
    }

    const expectedBytes = Number(file.sizeBytes);
    if (contentLength !== undefined && (!/^\d+$/.test(contentLength) || Number(contentLength) !== expectedBytes)) {
      throw new HttpError(400, "Content-Length does not match the declared file size");
    }

    const claimed = await this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const activeShare = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Share"
        WHERE "id" = ${shareId}::uuid AND "status" = 'PENDING_UPLOAD'::"ShareStatus"
        FOR UPDATE
      `;
      if (activeShare.length !== 1) return 0;
      const update = await transaction.sharedFile.updateMany({
        where: { id: fileId, shareId, status: "PENDING_UPLOAD", uploadTokenHash: hashSecretToken(rawToken) },
        data: { status: "UPLOADING", updatedAt: new Date() },
      });
      return update.count;
    });
    if (claimed !== 1) throw new HttpError(409, "Upload token has already been used");

    let temporaryPath: string | undefined;
    let finalized = false;
    let byteCount = 0;
    const abortController = new AbortController();
    let heartbeatTask: Promise<void> | undefined;
    const heartbeatTimer = setInterval(() => {
      if (heartbeatTask) return;
      heartbeatTask = this.refreshUploadLease(shareId, fileId).catch(() => {
        abortController.abort(new HttpError(409, "Upload lease is no longer active"));
      }).finally(() => { heartbeatTask = undefined; });
    }, UPLOAD_LEASE_REFRESH_MS);
    heartbeatTimer.unref();
    const digest = createHash("sha256");
    const meter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        byteCount += chunk.length;
        if (byteCount > expectedBytes) {
          callback(new HttpError(413, "Uploaded file exceeds its declared size"));
          return;
        }
        digest.update(chunk);
        callback(null, chunk);
      },
    });

    try {
      const temporary = await this.storage.writeTemporary(file.storageKey, source, meter, abortController.signal);
      temporaryPath = temporary.temporaryPath;
      if (abortController.signal.aborted) throw new HttpError(409, "Upload lease is no longer active");
      if (byteCount !== expectedBytes) throw new HttpError(400, "Uploaded file size does not match its declaration");
      await this.storage.finalize(file.storageKey, temporaryPath);
      finalized = true;
      if (abortController.signal.aborted) throw new HttpError(409, "Upload lease is no longer active");
      const stored = await this.db.sharedFile.updateMany({
        where: { id: fileId, shareId, status: "UPLOADING" },
        data: { status: "STORED", sizeBytes: BigInt(byteCount), sha256: digest.digest("hex"), updatedAt: new Date() },
      });
      if (stored.count !== 1) throw new HttpError(409, "Upload lease is no longer active");
      return { id: fileId, status: "STORED", sizeBytes: byteCount };
    } catch (error: unknown) {
      if (temporaryPath) await this.storage.removeTemporary(temporaryPath).catch(() => undefined);
      if (finalized) await this.storage.remove(file.storageKey).catch(() => undefined);
      await this.db.sharedFile.updateMany({ where: { id: fileId, shareId, status: "UPLOADING" }, data: { status: "PENDING_UPLOAD", updatedAt: new Date() } }).catch(() => undefined);
      throw error;
    } finally {
      clearInterval(heartbeatTimer);
      if (heartbeatTask) await heartbeatTask;
    }
  }

  /** Direct uploads bypass this API, so check each object landed with its declared size before activation. */
  private async confirmDirectUploads(direct: DirectStorage, shareId: string, rawToken: string): Promise<void> {
    const share = await this.db.share.findFirst({ where: { id: shareId }, include: { sharedFiles: true } });
    if (!share || share.status !== "PENDING_UPLOAD" || share.managementTokenHash !== hashSecretToken(rawToken)) {
      throw new HttpError(404, "Share cannot be completed");
    }
    for (const file of share.sharedFiles) {
      if (file.status === "STORED") continue;
      const size = await direct.sizeOf(file.storageKey);
      if (size === null) throw new HttpError(409, "Every file must finish uploading before activation");
      if (size !== Number(file.sizeBytes)) {
        await this.storage.remove(file.storageKey).catch(() => undefined);
        throw new HttpError(400, "Uploaded file size does not match its declaration");
      }
      await this.db.sharedFile.updateMany({
        where: { id: file.id, shareId, status: "PENDING_UPLOAD" },
        data: { status: "STORED", updatedAt: new Date() },
      });
    }
  }

  private async refreshUploadLease(shareId: string, fileId: string): Promise<void> {
    const refreshed = await this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const activeShare = await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Share"
        WHERE "id" = ${shareId}::uuid AND "status" = 'PENDING_UPLOAD'::"ShareStatus"
        FOR UPDATE
      `;
      if (activeShare.length !== 1) return false;
      const update = await transaction.sharedFile.updateMany({
        where: { id: fileId, shareId, status: "UPLOADING" },
        data: { updatedAt: new Date() },
      });
      return update.count === 1;
    });
    if (!refreshed) throw new Error("Upload lease expired");
  }

  async complete(shareId: string, authorization: string | undefined) {
    const rawToken = bearerToken(authorization);
    if (this.direct) await this.confirmDirectUploads(this.direct, shareId, rawToken);
    const now = new Date();
    const result = await this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const share = await transaction.share.findFirst({ where: { id: shareId }, include: { sharedFiles: true } });
      if (!share || share.status !== "PENDING_UPLOAD" || share.managementTokenHash !== hashSecretToken(rawToken)) {
        throw new HttpError(404, "Share cannot be completed");
      }
      if (share.sharedFiles.length === 0 || share.sharedFiles.some((file) => file.status !== "STORED")) {
        throw new HttpError(409, "Every file must finish uploading before activation");
      }

      const shareToken = generateSecretToken();
      const updated = await transaction.share.updateMany({
        where: { id: shareId, status: "PENDING_UPLOAD", managementTokenHash: hashSecretToken(rawToken) },
        data: {
          status: "ACTIVE",
          tokenHash: hashSecretToken(shareToken),
          managementTokenHash: null,
          activatedAt: now,
          expiresAt: new Date(now.getTime() + share.expiryMinutes * 60_000),
        },
      });
      if (updated.count !== 1) throw new HttpError(409, "Share has already been completed");
      const invalidated = await transaction.sharedFile.updateMany({
        where: { shareId, status: "STORED" },
        data: { uploadTokenHash: null },
      });
      if (invalidated.count !== share.sharedFiles.length) throw new HttpError(409, "Share file state changed during activation");
      return { shareToken, expiresAt: new Date(now.getTime() + share.expiryMinutes * 60_000) };
    });

    return { status: "ACTIVE", shareToken: result.shareToken, expiresAt: result.expiresAt.toISOString() };
  }
}
