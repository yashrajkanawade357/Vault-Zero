import { pipeline } from "node:stream/promises";
import type { Request, Response } from "express";
import type { Readable } from "node:stream";
import type { PrismaClient } from "@prisma/client";
import { hashSecretToken } from "../../lib/secretTokens";
import { HttpError } from "../../middleware/errorHandler";
import { ReceiverService, assertShareAvailable } from "./receiver.service";
import type { FileStorage } from "./storage/fileStorage";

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

  constructor(private readonly db: PrismaClient, private readonly storage: FileStorage, receiverService?: ReceiverService) {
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

    let source: Readable;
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
      if (share.passwordHash && !await this.receiverService.hasValidAccessToken(share.id, authorization)) {
        throw new HttpError(401, "Receiver authorization required");
      }

      // One conditional UPDATE serializes concurrent requests and moves the final slot to EXHAUSTED.
      const claimed = await this.db.$queryRaw<Array<{ id: string }>>`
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
      if (claimed.length !== 1) throw new HttpError(410, "Share is no longer available");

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
    }
  }
}
