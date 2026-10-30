import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Transform } from "node:stream";
import argon2 from "argon2";
import type { Prisma, PrismaClient } from "@prisma/client";
import type { Readable } from "node:stream";
import { HttpError } from "../../middleware/errorHandler";
import type { CreateShareInput } from "./share.schemas";
import type { FileStorage } from "./storage/fileStorage";

const token = (): string => randomBytes(32).toString("base64url");
const hashToken = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex");
const bearerToken = (value: string | undefined): string => {
  const match = value?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
  if (!match) throw new HttpError(401, "A valid bearer token is required");
  return match[1];
};

export class ShareService {
  constructor(private readonly db: PrismaClient, private readonly storage: FileStorage) {}

  async create(input: CreateShareInput) {
    const managementToken = token();
    const uploadTokens = input.files.map(() => token());
    const passwordHash = input.password ? await argon2.hash(input.password, { type: argon2.argon2id }) : null;
    const share = await this.db.share.create({
      data: {
        managementTokenHash: hashToken(managementToken),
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
            uploadTokenHash: hashToken(uploadTokens[index]),
            status: "PENDING_UPLOAD",
          })),
        },
      },
      include: { sharedFiles: true },
    });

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
    const rawToken = bearerToken(authorization);
    const file = await this.db.sharedFile.findFirst({ where: { id: fileId, shareId }, include: { share: true } });
    if (!file || file.share.status !== "PENDING_UPLOAD" || file.status !== "PENDING_UPLOAD" || file.uploadTokenHash !== hashToken(rawToken)) {
      throw new HttpError(404, "Upload is unavailable");
    }

    const expectedBytes = Number(file.sizeBytes);
    if (contentLength !== undefined && (!/^\d+$/.test(contentLength) || Number(contentLength) !== expectedBytes)) {
      throw new HttpError(400, "Content-Length does not match the declared file size");
    }

    const claimed = await this.db.sharedFile.updateMany({
      where: { id: fileId, shareId, status: "PENDING_UPLOAD", uploadTokenHash: hashToken(rawToken) },
      data: { status: "UPLOADING" },
    });
    if (claimed.count !== 1) throw new HttpError(409, "Upload token has already been used");

    let temporaryPath: string | undefined;
    let finalized = false;
    let byteCount = 0;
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
      const temporary = await this.storage.writeTemporary(file.storageKey, source, meter);
      temporaryPath = temporary.temporaryPath;
      if (byteCount !== expectedBytes) throw new HttpError(400, "Uploaded file size does not match its declaration");
      await this.storage.finalize(file.storageKey, temporaryPath);
      finalized = true;
      await this.db.sharedFile.update({
        where: { id: fileId },
        data: { status: "STORED", sizeBytes: BigInt(byteCount), sha256: digest.digest("hex") },
      });
      return { id: fileId, status: "STORED", sizeBytes: byteCount };
    } catch (error: unknown) {
      if (temporaryPath) await this.storage.removeTemporary(temporaryPath).catch(() => undefined);
      if (finalized) await this.storage.remove(file.storageKey).catch(() => undefined);
      await this.db.sharedFile.updateMany({ where: { id: fileId, status: "UPLOADING" }, data: { status: "PENDING_UPLOAD" } }).catch(() => undefined);
      throw error;
    }
  }

  async complete(shareId: string, authorization: string | undefined) {
    const rawToken = bearerToken(authorization);
    const now = new Date();
    const result = await this.db.$transaction(async (transaction: Prisma.TransactionClient) => {
      const share = await transaction.share.findFirst({ where: { id: shareId }, include: { sharedFiles: true } });
      if (!share || share.status !== "PENDING_UPLOAD" || share.managementTokenHash !== hashToken(rawToken)) {
        throw new HttpError(404, "Share cannot be completed");
      }
      if (share.sharedFiles.length === 0 || share.sharedFiles.some((file) => file.status !== "STORED")) {
        throw new HttpError(409, "Every file must finish uploading before activation");
      }

      const shareToken = token();
      const updated = await transaction.share.updateMany({
        where: { id: shareId, status: "PENDING_UPLOAD", managementTokenHash: hashToken(rawToken) },
        data: {
          status: "ACTIVE",
          tokenHash: hashToken(shareToken),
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
