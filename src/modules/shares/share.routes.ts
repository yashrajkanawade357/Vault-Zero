import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { LocalFileStorage } from "./storage/fileStorage";
import { createShareSchema } from "./share.schemas";
import { ShareService } from "./share.service";

const idSchema = z.string().uuid();
const rateLimitHandler = (_req: unknown, res: { status: (code: number) => { json: (body: unknown) => void } }) => {
  res.status(429).json({ error: { status: 429, message: "Too many requests" } });
};

export const createShareRouter = (service: ShareService): Router => {
  const router = Router();
  const createLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });
  const completeLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false, handler: rateLimitHandler });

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
    if (!shareId.success || !fileId.success) return next(new HttpError(400, "Share and file IDs must be UUIDs"));
    if (req.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/octet-stream") {
      return next(new HttpError(415, "Content-Type must be application/octet-stream"));
    }
    try {
      const result = await service.upload(shareId.data, fileId.data, req.get("authorization"), req, req.get("content-length"));
      res.status(200).json(result);
    } catch (error: unknown) { next(error); }
  });

  router.post("/shares/:id/complete", completeLimiter, async (req, res, next) => {
    const shareId = idSchema.safeParse(req.params.id);
    if (!shareId.success) return next(new HttpError(400, "Share ID must be a UUID"));
    try {
      res.status(200).json(await service.complete(shareId.data, req.get("authorization")));
    } catch (error: unknown) { next(error); }
  });

  return router;
};

const storage = new LocalFileStorage(env.STORAGE_DIR);
export const sharesRouter = createShareRouter(new ShareService(prisma, storage));
