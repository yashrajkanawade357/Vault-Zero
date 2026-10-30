import { randomUUID } from "node:crypto";
import argon2 from "argon2";
import type { Prisma, PrismaClient } from "@prisma/client";
import { generateSecretToken, hashSecretToken } from "../../lib/secretTokens";
import { HttpError } from "../../middleware/errorHandler";

const RECEIVER_GRANT_TTL_MS = 15 * 60 * 1000;

type ShareAvailability = {
  status: string;
  expiresAt: Date | null;
  downloadsUsed: number;
  maxDownloads: number;
};

export function assertShareAvailable(share: ShareAvailability, now: Date): asserts share is ShareAvailability & { expiresAt: Date } {
  if (share.status === "EXPIRED" || share.status === "EXHAUSTED" || share.status === "DELETING" || share.status === "DELETED") {
    throw new HttpError(410, "Share is no longer available");
  }
  if (share.status !== "ACTIVE" || share.expiresAt === null) {
    throw new HttpError(404, "Share not found");
  }
  if (share.expiresAt.getTime() <= now.getTime() || share.downloadsUsed >= share.maxDownloads) {
    throw new HttpError(410, "Share is no longer available");
  }
}

const metadataFor = (share: {
  expiresAt: Date;
  downloadsUsed: number;
  maxDownloads: number;
  sharedFiles: Array<{ id: string; originalName: string; sizeBytes: bigint; mimeType: string | null }>;
}) => ({
  passwordRequired: false,
  expiresAt: share.expiresAt.toISOString(),
  downloadsRemaining: Math.max(0, share.maxDownloads - share.downloadsUsed),
  files: share.sharedFiles.map((file) => ({
    id: file.id,
    originalName: file.originalName,
    sizeBytes: Number(file.sizeBytes),
    mimeType: file.mimeType,
  })),
});

export class ReceiverService {
  constructor(private readonly db: PrismaClient) {}

  async getMetadata(rawShareToken: string, authorization?: string) {
    const share = await this.db.share.findUnique({
      where: { tokenHash: hashSecretToken(rawShareToken) },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        downloadsUsed: true,
        maxDownloads: true,
        passwordHash: true,
        sharedFiles: {
          where: { status: "STORED" },
          select: { id: true, originalName: true, sizeBytes: true, mimeType: true },
        },
      },
    });
    if (!share) throw new HttpError(404, "Share not found");
    assertShareAvailable(share, new Date());

    if (!share.passwordHash) return metadataFor(share);

    if (!await this.hasValidAccessToken(share.id, authorization)) return { passwordRequired: true };
    return metadataFor(share);
  }

  async hasValidAccessToken(
    shareId: string,
    authorization?: string,
    client: Pick<PrismaClient, "receiverAccessGrant"> | Prisma.TransactionClient = this.db,
  ): Promise<boolean> {
    const bearerMatch = authorization?.match(/^Bearer ([A-Za-z0-9_-]{43})$/);
    if (!bearerMatch) return false;
    const now = new Date();
    const grant = await client.receiverAccessGrant.findFirst({
      where: {
        tokenHash: hashSecretToken(bearerMatch[1]),
        shareId,
        expiresAt: { gt: now },
      },
      select: { shareId: true, expiresAt: true },
    });
    return Boolean(grant && grant.shareId === shareId && grant.expiresAt.getTime() > now.getTime());
  }

  async unlock(rawShareToken: string, password: string) {
    const share = await this.db.share.findUnique({
      where: { tokenHash: hashSecretToken(rawShareToken) },
      select: { id: true, status: true, expiresAt: true, downloadsUsed: true, maxDownloads: true, passwordHash: true },
    });
    if (!share) throw new HttpError(404, "Share not found");
    const now = new Date();
    assertShareAvailable(share, now);
    if (!share.passwordHash) throw new HttpError(400, "Password unlock is unavailable");

    let validPassword = false;
    try {
      validPassword = await argon2.verify(share.passwordHash, password);
    } catch {
      // Treat malformed stored hashes as failed verification without exposing details.
      validPassword = false;
    }
    if (!validPassword) throw new HttpError(401, "Invalid share or password");

    const accessToken = generateSecretToken();
    const expiresAt = new Date(Math.min(now.getTime() + RECEIVER_GRANT_TTL_MS, share.expiresAt.getTime()));
    await this.db.receiverAccessGrant.create({
      data: {
        id: randomUUID(),
        tokenHash: hashSecretToken(accessToken),
        shareId: share.id,
        expiresAt,
      },
    });

    return { accessToken, expiresAt: expiresAt.toISOString() };
  }
}
