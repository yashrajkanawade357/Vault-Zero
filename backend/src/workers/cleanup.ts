import { env } from "../config/env";
import { prisma } from "../lib/prisma";
import { CleanupService } from "../modules/cleanup/cleanup.service";
import { CleanupWorker } from "../modules/cleanup/cleanup.worker";
import { LocalFileStorage } from "../modules/shares/storage/fileStorage";

const storage = new LocalFileStorage(env.STORAGE_DIR);
const cleanupService = new CleanupService(prisma, storage, {
  pendingUploadTtlMs: env.PENDING_UPLOAD_TTL_MS,
  batchSize: env.CLEANUP_BATCH_SIZE,
});
const worker = new CleanupWorker(cleanupService, env.CLEANUP_INTERVAL_MS);
let stopping = false;

const shutdown = async (signal: string): Promise<void> => {
  if (stopping) return;
  stopping = true;
  console.info("Cleanup worker shutdown requested", { signal });
  await worker.stop();
  await prisma.$disconnect();
  process.exitCode = 0;
};

process.once("SIGINT", () => { void shutdown("SIGINT"); });
process.once("SIGTERM", () => { void shutdown("SIGTERM"); });
worker.start();
