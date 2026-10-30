import { Router } from "express";
import type { Request, Response } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { LocalFileStorage } from "./storage/fileStorage";
import { createShareSchema } from "./share.schemas";
import { ShareService } from "./share.service";
import { ReceiverService } from "./receiver.service";
import { shareTokenSchema, unlockSchema } from "./receiver.schemas";
import { DownloadService } from "./download.service";

const idSchema = z.string().uuid();
const MAX_REJECTED_UPLOAD_DRAIN_BYTES = 100 * 1024 * 1024;
const drainRequestBody = (req: Request): Promise<boolean> => {
  if (req.readableEnded) return Promise.resolve(true);
  if (req.destroyed) return Promise.resolve(false);
  return new Promise((resolve) => {
    let receivedBytes = 0;
    let settled = false;
    const timeout = setTimeout(() => {
      req.destroy();
      finish(false);
    }, 30_000);
    timeout.unref();
    const finish = (drained: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("close", onClose);
      req.off("error", onError);
      resolve(drained);
    };
    const onData = (chunk: Buffer): void => {
      receivedBytes += chunk.length;
      if (receivedBytes > MAX_REJECTED_UPLOAD_DRAIN_BYTES) {
        req.destroy();
        finish(false);
      }
    };
    const onEnd = (): void => finish(true);
    const onClose = (): void => finish(req.readableEnded);
    const onError = (): void => finish(false);
    req.on("data", onData);
    req.once("end", onEnd);
    req.once("close", onClose);
    req.once("error", onError);
    req.resume();
  });
};
const rateLimitHandler = async (req: Request, res: Response): Promise<void> => {
  if (req.path.includes("/files/") && !await drainRequestBody(req)) return;
  res.setHeader("Cache-Control", "no-store");
  res.status(429).json({ error: { status: 429, message: "Too many requests" } });
};

export const createShareRouter = (
  service: ShareService,
  receiverService: ReceiverService = new ReceiverService(prisma),
  downloadService: DownloadService = new DownloadService(prisma, new LocalFileStorage(env.STORAGE_DIR), receiverService),
): Router => {
  const router = Router();
  const createLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const completeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const metadataLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const unlockLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const downloadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });

  router.post("/shares", createLimiter, async (req, res, next) => {
    const parsed = createShareSchema.safeParse(req.body);
    if (!parsed.success) return next(new HttpError(400, parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")));
    try {
      res.status(201).json(await service.create(parsed.data));
    } catch (error: unknown) { next(error); }
  });

  router.put("/shares/:id/files/:fileId", uploadLimiter, async (req, res, next) => {
    const shareId = idSchema.safeParse(req.params.id);
    const fileId = idSchema.safeParse(req.params.fileId);
    if (!shareId.success || !fileId.success) {
      if (!await drainRequestBody(req)) return;
      return next(new HttpError(400, "Share and file IDs must be UUIDs"));
    }
    if (req.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/octet-stream") {
      if (!await drainRequestBody(req)) return;
      return next(new HttpError(415, "Content-Type must be application/octet-stream"));
    }
    try {
      const result = await service.upload(shareId.data, fileId.data, req.get("authorization"), req, req.get("content-length"));
      res.status(200).json(result);
    } catch (error: unknown) {
      if (!await drainRequestBody(req)) return;
      next(error);
    }
  });

  router.post("/shares/:id/complete", completeLimiter, async (req, res, next) => {
    const shareId = idSchema.safeParse(req.params.id);
    if (!shareId.success) return next(new HttpError(400, "Share ID must be a UUID"));
    try {
      res.status(200).json(await service.complete(shareId.data, req.get("authorization")));
    } catch (error: unknown) { next(error); }
  });

  router.get("/shares/:token", metadataLimiter, async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const parsedToken = shareTokenSchema.safeParse(req.params.token);
    if (!parsedToken.success) return next(new HttpError(404, "Share not found"));
    try {
      res.status(200).json(await receiverService.getMetadata(parsedToken.data, req.get("authorization")));
    } catch (error: unknown) { next(error); }
  });

  router.post("/shares/:token/unlock", unlockLimiter, async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    const parsedToken = shareTokenSchema.safeParse(req.params.token);
    const parsedBody = unlockSchema.safeParse(req.body);
    if (!parsedToken.success) return next(new HttpError(404, "Share not found"));
    if (!parsedBody.success) return next(new HttpError(400, "A valid password is required"));
    try {
      res.status(200).json(await receiverService.unlock(parsedToken.data, parsedBody.data.password));
    } catch (error: unknown) { next(error); }
  });

  router.get("/shares/:token/files/:fileId/download", downloadLimiter, async (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Accept-Ranges", "none");
    const parsedToken = shareTokenSchema.safeParse(req.params.token);
    const parsedFileId = idSchema.safeParse(req.params.fileId);
    if (!parsedToken.success) return next(new HttpError(404, "Share not found"));
    if (!parsedFileId.success) return next(new HttpError(400, "File ID must be a UUID"));
    if (req.get("range")) return next(new HttpError(416, "Range requests are not supported"));
    try {
      await downloadService.download(parsedToken.data, parsedFileId.data, req.get("authorization"), req, res);
    } catch (error: unknown) { next(error); }
  });

  return router;
};

const storage = new LocalFileStorage(env.STORAGE_DIR);
const receiverService = new ReceiverService(prisma);
export const sharesRouter = createShareRouter(
  new ShareService(prisma, storage),
  receiverService,
  new DownloadService(prisma, storage, receiverService),
);
