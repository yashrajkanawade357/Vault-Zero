import { mkdtemp, readFile, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { PrismaClient } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CleanupService } from "../src/modules/cleanup/cleanup.service";
import { CleanupWorker } from "../src/modules/cleanup/cleanup.worker";
import { LocalFileStorage } from "../src/modules/shares/storage/fileStorage";

const shareId = "a2f37939-55cc-473f-b411-3788d0992a4d";
const fileId = "5b5af587-36ac-47f9-aafe-5f58a4e53560";
const storageKey = "c175d25a-0959-4a0b-b971-f836d1fbc492";
const storageRoots: string[] = [];

type HarnessOptions = {
  candidateIds?: string[];
  files?: Array<{ id: string; storageKey: string; status: string }>;
  expiredCount?: number;
  removeArtifacts?: (key: string) => Promise<number>;
  knownStorageKeys?: string[];
};

function makeHarness(options: HarnessOptions = {}) {
  let claimToken: string | null = null;
  const candidates = options.candidateIds ?? [shareId];
  const files = options.files ?? [{ id: fileId, storageKey, status: "DELETING" }];
  const candidateQuery = vi.fn().mockImplementation(async (strings: TemplateStringsArray) => {
    const sql = strings.join("?");
    expect(sql).toContain("FOR UPDATE OF s SKIP LOCKED");
    expect(sql).toContain('"DownloadLease"');
    expect(sql).toContain("'UPLOADING'::\"FileStatus\"");
    expect(sql).toContain("POWER(2");
    return candidates.map((id) => ({ id }));
  });
  const claimUpdate = vi.fn().mockImplementation(async ({ data }: { data: { status?: string; cleanupClaimToken?: string | null } }) => {
    if (data.status === "DELETING") claimToken = data.cleanupClaimToken ?? null;
    return { count: candidates.length };
  });
  const shareFinalUpdate = vi.fn().mockResolvedValue({ count: 1 });
  const fileUpdateMany = vi.fn().mockImplementation(async ({ data }: { data: { status?: string } }) => {
    for (const file of files) if (data.status) file.status = data.status;
    return { count: files.length };
  });
  const fileFindMany = vi.fn().mockImplementation(async (args: { where?: { shareId?: string; status?: { not?: string } } }) => {
    if (args.where?.shareId) return files.filter((file) => file.status !== args.where?.status?.not);
    return (options.knownStorageKeys ?? files.map((file) => file.storageKey)).map((key) => ({ storageKey: key }));
  });
  const sharedFileCount = vi.fn().mockResolvedValue(0);
  const expiredLeaseDelete = vi.fn().mockResolvedValue({ count: 0 });
  const grantsDelete = vi.fn().mockResolvedValue({ count: 0 });
  const tx = {
    $queryRaw: candidateQuery,
    share: {
      updateMany: vi.fn().mockImplementation(async (args: { data: { status?: string } }) =>
        args.data.status === "DELETED" ? shareFinalUpdate(args) : claimUpdate(args)),
    },
    sharedFile: { updateMany: fileUpdateMany, count: sharedFileCount },
    receiverAccessGrant: { deleteMany: grantsDelete },
    downloadLease: { deleteMany: expiredLeaseDelete },
  };
  const shareUpdateMany = vi.fn().mockImplementation(async ({ data }: { data: { status?: string; cleanupClaimToken?: string | null } }) => {
    if (data.status === "EXPIRED") return { count: options.expiredCount ?? 0 };
    if (data.cleanupClaimToken === null) { claimToken = null; return { count: 1 }; }
    return { count: 0 };
  });
  const shareFindMany = vi.fn().mockImplementation(async () => candidates.map((id) => ({ id })));
  const db = {
    share: { updateMany: shareUpdateMany, findMany: shareFindMany },
    sharedFile: { findMany: fileFindMany, updateMany: fileUpdateMany },
    downloadLease: { deleteMany: expiredLeaseDelete },
    receiverAccessGrant: { deleteMany: grantsDelete },
    $transaction: (callback: (value: typeof tx) => unknown) => callback(tx),
  } as unknown as PrismaClient;
  const storage = {
    removeArtifacts: options.removeArtifacts ?? vi.fn().mockResolvedValue(1),
    cleanupOrphanedObjects: vi.fn().mockResolvedValue(0),
  } as unknown as LocalFileStorage;
  const service = new CleanupService(db, storage, { pendingUploadTtlMs: 60_000, batchSize: 50 });
  return { service, db, storage, candidateQuery, claimUpdate, shareUpdateMany, shareFinalUpdate, fileUpdateMany, fileFindMany, expiredLeaseDelete, grantsDelete, getClaimToken: () => claimToken };
}

async function makeStorage(): Promise<LocalFileStorage> {
  const root = await mkdtemp(join(process.cwd(), ".test-storage-cleanup-"));
  storageRoots.push(root);
  return new LocalFileStorage(root);
}

afterEach(async () => {
  await Promise.all(storageRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("share cleanup lifecycle", () => {
  it("expires active shares, deletes their stored files, and tombstones only after deletion", async () => {
    const storage = await makeStorage();
    const temp = await storage.writeTemporary(storageKey, Readable.from([Buffer.from("private") ]));
    await storage.finalize(storageKey, temp.temporaryPath);
    const harness = makeHarness({ expiredCount: 1, files: [{ id: fileId, storageKey, status: "DELETING" }] });
    const service = new CleanupService((harness as unknown as { db: PrismaClient }).db, storage, { pendingUploadTtlMs: 60_000, batchSize: 50 });

    const result = await service.runOnce();
    await expect(stat(join(storageRoots.at(-1)!, storageKey))).rejects.toMatchObject({ code: "ENOENT" });
    expect(result).toMatchObject({ sharesExpired: 1, sharesDeleted: 1, filesDeleted: 1, cleanupFailures: 0 });
    expect(harness.shareUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "ACTIVE", expiresAt: { lte: expect.any(Date) } },
      data: { status: "EXPIRED" },
    }));
    expect(harness.shareFinalUpdate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "DELETED" }) }));
  });

  it.each(["EXHAUSTED", "PENDING_UPLOAD"]) ("claims and removes %s shares", async () => {
    const harness = makeHarness();
    const result = await harness.service.runOnce();
    expect(result.sharesDeleted).toBe(1);
    expect(harness.claimUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "DELETING", cleanupAttempts: { increment: 1 } }),
    }));
    expect(harness.candidateQuery).toHaveBeenCalled();
  });

  it("preserves unexpired shares and skips shares with active download leases or uploads", async () => {
    const harness = makeHarness({ candidateIds: [], expiredCount: 0 });
    const result = await harness.service.runOnce();
    expect(result.sharesDeleted).toBe(0);
    expect((harness.storage.removeArtifacts as ReturnType<typeof vi.fn>)).not.toHaveBeenCalled();
    const query = harness.candidateQuery.mock.calls[0][0].join("?");
    expect(query).toContain('lease."expiresAt" > CURRENT_TIMESTAMP');
    expect(query).toContain('uploading."updatedAt" > CURRENT_TIMESTAMP');
  });

  it("expires abandoned leases and makes their shares eligible for cleanup", async () => {
    const harness = makeHarness();
    await harness.service.runOnce();
    expect(harness.expiredLeaseDelete).toHaveBeenCalledWith({ where: { expiresAt: { lte: expect.any(Date) } } });
    expect(harness.candidateQuery.mock.calls[0][0].join("?")).toContain('lease."expiresAt" > CURRENT_TIMESTAMP');
  });

  it("treats missing files as deleted and retries failed storage removal after backoff", async () => {
    const removeArtifacts = vi.fn().mockRejectedValueOnce(new Error("permission detail with path")).mockResolvedValueOnce(0);
    const harness = makeHarness({ removeArtifacts });
    const failed = await harness.service.runOnce();
    expect(failed.cleanupFailures).toBe(1);
    expect(harness.shareUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ cleanupClaimToken: null, cleanupClaimedAt: expect.any(Date) }),
    }));

    const recovered = await harness.service.runOnce();
    expect(recovered.sharesDeleted).toBe(1);
    expect(recovered.filesDeleted).toBe(0);
    expect(removeArtifacts).toHaveBeenCalledTimes(2);
  });

  it("claims idempotently so two workers cannot process the same share concurrently", async () => {
    let selected = false;
    let finishRemoval: (() => void) | undefined;
    const removeArtifacts = vi.fn(() => new Promise<number>((resolve) => {
      finishRemoval = () => resolve(1);
    }));
    const harness = makeHarness({ removeArtifacts });
    harness.candidateQuery.mockImplementation(async () => {
      if (selected) return [];
      selected = true;
      return [{ id: shareId }];
    });
    const first = harness.service.runOnce();
    await vi.waitFor(() => expect(removeArtifacts).toHaveBeenCalledTimes(1));
    const second = await harness.service.runOnce();
    expect(second.sharesDeleted).toBe(0);
    expect(removeArtifacts).toHaveBeenCalledTimes(1);
    finishRemoval?.();
    expect((await first).sharesDeleted).toBe(1);
  });
});

describe("private storage cleanup", () => {
  it("removes stale temporary files and never follows or escapes storage paths", async () => {
    const storage = await makeStorage();
    const temp = await storage.writeTemporary(storageKey, Readable.from([Buffer.from("partial") ]));
    const old = new Date(Date.now() - 2 * 60 * 60_000);
    await utimes(temp.temporaryPath, old, old);
    const outsidePath = join(process.cwd(), `.test-outside-${Date.now()}.txt`);
    await import("node:fs/promises").then(({ writeFile }) => writeFile(outsidePath, "keep"));

    try {
      const deleted = await storage.cleanupOrphanedObjects(new Set(), new Date(Date.now() - 60 * 60_000));
      expect(deleted).toBe(1);
      await expect(stat(temp.temporaryPath)).rejects.toMatchObject({ code: "ENOENT" });
      await expect(storage.removeArtifacts("../outside")).rejects.toThrow();
      expect(await readFile(outsidePath, "utf8")).toBe("keep");
    } finally {
      await rm(outsidePath, { force: true });
    }
  });

  it("removes an already-missing storage object idempotently", async () => {
    const storage = await makeStorage();
    await expect(storage.removeArtifacts(storageKey)).resolves.toBe(0);
  });

  it("unlinks a storage symlink without following it", async ({ skip }) => {
    const storage = await makeStorage();
    const outsidePath = join(process.cwd(), `.test-symlink-target-${Date.now()}.txt`);
    const linkPath = join(storageRoots.at(-1)!, storageKey);
    await writeFile(outsidePath, "keep this target");
    try {
      await symlink(outsidePath, linkPath, "file");
    } catch (error: unknown) {
      await rm(outsidePath, { force: true });
      const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
      if (code === "EPERM" || code === "EACCES" || code === "UNKNOWN") skip();
      throw error;
    }

    try {
      expect(await storage.removeArtifacts(storageKey)).toBe(1);
      await expect(stat(linkPath)).rejects.toMatchObject({ code: "ENOENT" });
      expect(await readFile(outsidePath, "utf8")).toBe("keep this target");
    } finally {
      await rm(outsidePath, { force: true });
    }
  });
});

describe("cleanup worker process", () => {
  it("runs immediately and on schedule, stays referenced, handles errors, prevents overlap, and stops gracefully", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    let finishFirst: (() => void) | undefined;
    let finishThird: (() => void) | undefined;
    const runOnce = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }))
      .mockRejectedValueOnce(new Error("temporary database failure"))
      .mockImplementationOnce(() => new Promise<void>((resolve) => { finishThird = resolve; }));
    const worker = new CleanupWorker({ runOnce } as never, 10_000);
    try {
      worker.start();
      expect(runOnce).toHaveBeenCalledTimes(1);
      const timer = (worker as unknown as { timer: NodeJS.Timeout }).timer;
      expect(timer.hasRef()).toBe(true);

      await vi.advanceTimersByTimeAsync(20_000);
      expect(runOnce).toHaveBeenCalledTimes(1);
      finishFirst?.();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(runOnce).toHaveBeenCalledTimes(2);

      await vi.advanceTimersByTimeAsync(10_000);
      expect(runOnce).toHaveBeenCalledTimes(3);

      const stopping = worker.stop();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(runOnce).toHaveBeenCalledTimes(3);
      finishThird?.();
      await stopping;
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});
