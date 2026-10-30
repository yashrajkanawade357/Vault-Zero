import { Router, type RequestHandler } from "express";
import { waitUntil } from "@vercel/functions";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { storage } from "../shares/storage";
import { CleanupService } from "./cleanup.service";

// Serverless hosts have no always-on worker: Vercel Cron calls this route, and requests nudge a run in between.
const cleanupService = new CleanupService(prisma, storage, {
  pendingUploadTtlMs: env.PENDING_UPLOAD_TTL_MS,
  batchSize: env.CLEANUP_BATCH_SIZE,
});

export const cleanupRouter = Router();

cleanupRouter.get("/internal/cleanup", async (req, res, next) => {
  // Without a secret the route stays hidden, so nobody can trigger deletions from outside.
  if (!env.CRON_SECRET || req.get("authorization") !== `Bearer ${env.CRON_SECRET}`) return next(new HttpError(404, "Not found"));
  try {
    res.set("Cache-Control", "no-store").status(200).json(await cleanupService.runOnce());
  } catch (error: unknown) { next(error); }
});

const BACKGROUND_INTERVAL_MS = 60_000;
let lastBackgroundRun = 0;

/** On Vercel, runs a cleanup pass after the response at most once a minute per instance. Hobby cron only fires daily. */
export const backgroundCleanup: RequestHandler = (_req, _res, next) => {
  const now = Date.now();
  if (process.env.VERCEL && now - lastBackgroundRun >= BACKGROUND_INTERVAL_MS) {
    lastBackgroundRun = now;
    waitUntil(cleanupService.runOnce().then(() => undefined, () => console.error("Background cleanup failed")));
  }
  next();
};
