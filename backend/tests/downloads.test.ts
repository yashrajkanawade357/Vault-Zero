import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { PassThrough, Readable } from "node:stream";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import type { Response as SupertestResponse } from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { hashSecretToken } from "../src/lib/secretTokens";
import { createShareRouter } from "../src/modules/shares/share.routes";
import { DownloadService } from "../src/modules/shares/download.service";
import { ReceiverService } from "../src/modules/shares/receiver.service";
import { LocalFileStorage } from "../src/modules/shares/storage/fileStorage";

const shareId = "a2f37939-55cc-473f-b411-3788d0992a4d";
const fileId = "5b5af587-36ac-47f9-aafe-5f58a4e53560";
const otherFileId = "b2f37939-55cc-473f-b411-3788d0992a4d";
const storageKey = "c175d25a-0959-4a0b-b971-f836d1fbc492";
const shareToken = "s".repeat(43);
const receiverToken = "r".repeat(43);
const content = Buffer.from("private file contents");
const storageDirectories: string[] = [];

type DownloadHarnessOptions = {
  passwordProtected?: boolean;
  maxDownloads?: number;
  downloadsUsed?: number;
  status?: string;
  expiresAt?: Date;
  fileStatus?: string;
  file?: boolean;
  storeFile?: boolean;
  originalName?: string;
  grant?: { shareId: string; expiresAt: Date } | null;
};

async function makeHarness(options: DownloadHarnessOptions = {}) {
  const directory = await mkdtemp(join(process.cwd(), ".test-storage-download-"));
  storageDirectories.push(directory);
  const storage = new LocalFileStorage(directory);
  const share: Record<string, unknown> = {
    id: shareId,
    status: options.status ?? "ACTIVE",
    expiresAt: options.expiresAt ?? new Date(Date.now() + 60 * 60_000),
    downloadsUsed: options.downloadsUsed ?? 0,
    maxDownloads: options.maxDownloads ?? 3,
    passwordHash: options.passwordProtected ? "argon2id hash" : null,
  };
  const file = {
    originalName: options.originalName ?? "report.pdf",
    storageKey,
    sizeBytes: BigInt(content.length),
    status: options.fileStatus ?? "STORED",
    mimeType: "text/html",
  };
  const shareFindUnique = vi.fn().mockImplementation(async () => ({ ...share }));
  const fileFindFirst = vi.fn().mockImplementation(async ({ where }: { where: { id: string; shareId: string } }) => {
    if (options.file === false || where.id !== fileId || where.shareId !== shareId) return null;
    return file;
  });
  const grantFindFirst = vi.fn().mockImplementation(async ({ where }: { where: { tokenHash: string; shareId: string } }) => {
    const grant = Object.prototype.hasOwnProperty.call(options, "grant")
      ? options.grant
      : { shareId, expiresAt: new Date(Date.now() + 10 * 60_000) };
    if (!options.passwordProtected || !grant || grant.shareId !== where.shareId || where.tokenHash !== hashSecretToken(receiverToken)) return null;
    return grant;
  });
  const atomicClaim = vi.fn().mockImplementation(async (strings: TemplateStringsArray) => {
    const sql = strings.join("?");
    expect(sql).toContain('"downloadsUsed" < "maxDownloads"');
    if (share.status !== "ACTIVE" || share.expiresAt instanceof Date && share.expiresAt.getTime() <= Date.now() || Number(share.downloadsUsed) >= Number(share.maxDownloads)) return [];
    if (sql.includes("SELECT")) return [{ id: shareId }];
    share.downloadsUsed = Number(share.downloadsUsed) + 1;
    if (Number(share.downloadsUsed) >= Number(share.maxDownloads)) share.status = "EXHAUSTED";
    return [{ id: shareId }];
  });
  const leaseCreate = vi.fn().mockResolvedValue({ id: "c275d25a-0959-4a0b-b971-f836d1fbc492" });
  const leaseUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
  const leaseDeleteMany = vi.fn().mockResolvedValue({ count: 1 });
  const transaction = {
    $queryRaw: atomicClaim,
    receiverAccessGrant: { findFirst: grantFindFirst },
    downloadLease: { create: leaseCreate, updateMany: leaseUpdateMany, deleteMany: leaseDeleteMany },
  };
  const db = {
    share: { findUnique: shareFindUnique },
    sharedFile: { findFirst: fileFindFirst },
    receiverAccessGrant: { findFirst: grantFindFirst },
    downloadLease: { create: leaseCreate, updateMany: leaseUpdateMany, deleteMany: leaseDeleteMany },
    $transaction: (callback: (tx: typeof transaction) => unknown) => callback(transaction),
  } as unknown as PrismaClient;

  if (options.storeFile !== false) {
    const temp = await storage.writeTemporary(storageKey, Readable.from([content]));
    await storage.finalize(storageKey, temp.temporaryPath);
  }

  const receivers = new ReceiverService(db);
  const downloads = new DownloadService(db, storage, receivers);
  const noShareService = { create: vi.fn(), upload: vi.fn(), complete: vi.fn() };
  const app = createApp(createShareRouter(noShareService as never, receivers, downloads));
  return { app, db, share, file, shareFindUnique, fileFindFirst, grantFindFirst, atomicClaim, storage };
}

const binaryParser = (response: SupertestResponse, callback: (error: Error | null, body: Buffer) => void): void => {
  const chunks: Buffer[] = [];
  response.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  response.on("end", () => callback(null, Buffer.concat(chunks)));
  response.on("error", (error: Error) => callback(error, Buffer.alloc(0)));
};

afterEach(async () => {
  await Promise.all(storageDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

const downloadPath = (token = shareToken, id = fileId) => `/api/v1/shares/${token}/files/${id}/download`;

describe("secure file downloads", () => {
  it("streams an unprotected file with safe attachment headers and consumes one slot", async () => {
    const harness = await makeHarness({ maxDownloads: 3, originalName: 'résumé";\r\nX-Evil: yes.txt' });
    const response = await request(harness.app).get(downloadPath()).buffer(true).parse(binaryParser);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(content);
    expect(response.headers["content-type"]).toBe("application/octet-stream");
    expect(response.headers["content-disposition"]).toContain("attachment;");
    expect(response.headers["content-disposition"]).not.toMatch(/[\r\n]/);
    expect(response.headers["content-disposition"]).toContain("filename*=UTF-8''");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["accept-ranges"]).toBe("none");
    expect(harness.share.downloadsUsed).toBe(1);
    const responseText = JSON.stringify(response.headers) + response.body.toString();
    expect(responseText).not.toContain(storageKey);
    expect(responseText).not.toContain(shareId);
    expect(responseText).not.toContain(fileId);
  });

  it("allows a password-protected download with a valid receiver grant", async () => {
    const harness = await makeHarness({ passwordProtected: true });
    const response = await request(harness.app)
      .get(downloadPath())
      .set("Authorization", `Bearer ${receiverToken}`)
      .buffer(true)
      .parse(binaryParser);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(content);
    expect(harness.grantFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tokenHash: hashSecretToken(receiverToken), shareId }),
    }));
    expect(harness.share.downloadsUsed).toBe(1);
  });

  it("rejects protected downloads without receiver authorization", async () => {
    const harness = await makeHarness({ passwordProtected: true });
    const response = await request(harness.app).get(downloadPath());
    expect(response.status).toBe(401);
    expect(harness.share.downloadsUsed).toBe(0);
    expect(harness.atomicClaim).not.toHaveBeenCalled();
  });

  it("rejects invalid, expired, and inactive shares without consuming quota", async () => {
    const invalidToken = await makeHarness({ file: false });
    const invalidResponse = await request(invalidToken.app).get(downloadPath("x".repeat(43)));
    expect(invalidResponse.status).toBe(404);
    expect(invalidToken.atomicClaim).not.toHaveBeenCalled();

    const expired = await makeHarness({ expiresAt: new Date(Date.now() - 1) });
    expect((await request(expired.app).get(downloadPath())).status).toBe(410);
    expect(expired.share.downloadsUsed).toBe(0);

    const inactive = await makeHarness({ status: "PENDING_UPLOAD" });
    expect((await request(inactive.app).get(downloadPath())).status).toBe(404);
    expect(inactive.share.downloadsUsed).toBe(0);
  });

  it("rejects invalid, expired, or cross-share receiver grants", async () => {
    const invalid = await makeHarness({ passwordProtected: true, grant: null });
    expect((await request(invalid.app).get(downloadPath()).set("Authorization", `Bearer ${receiverToken}`)).status).toBe(401);
    expect(invalid.share.downloadsUsed).toBe(0);

    const expired = await makeHarness({ passwordProtected: true, grant: { shareId, expiresAt: new Date(Date.now() - 1) } });
    expect((await request(expired.app).get(downloadPath()).set("Authorization", `Bearer ${receiverToken}`)).status).toBe(401);

    const otherShare = await makeHarness({ passwordProtected: true, grant: { shareId: "b2f37939-55cc-473f-b411-3788d0992a4d", expiresAt: new Date(Date.now() + 60_000) } });
    expect((await request(otherShare.app).get(downloadPath()).set("Authorization", `Bearer ${receiverToken}`)).status).toBe(401);
    expect(otherShare.share.downloadsUsed).toBe(0);
  });

  it("rejects invalid IDs, files belonging to another share, incomplete files, and missing storage", async () => {
    const invalidId = await makeHarness();
    expect((await request(invalidId.app).get(downloadPath(shareToken, "bad-id"))).status).toBe(400);
    expect(invalidId.share.downloadsUsed).toBe(0);

    const otherFile = await makeHarness({ file: false });
    expect((await request(otherFile.app).get(downloadPath(shareToken, otherFileId))).status).toBe(404);
    expect(otherFile.share.downloadsUsed).toBe(0);

    const incomplete = await makeHarness({ fileStatus: "PENDING_UPLOAD" });
    expect((await request(incomplete.app).get(downloadPath())).status).toBe(404);
    expect(incomplete.share.downloadsUsed).toBe(0);

    const deleted = await makeHarness({ fileStatus: "DELETED" });
    expect((await request(deleted.app).get(downloadPath())).status).toBe(404);
    expect(deleted.share.downloadsUsed).toBe(0);

    const missing = await makeHarness({ storeFile: false });
    expect((await request(missing.app).get(downloadPath())).status).toBe(404);
    expect(missing.share.downloadsUsed).toBe(0);
    expect(missing.atomicClaim).not.toHaveBeenCalled();
  });

  it("counts repeated file downloads separately and rejects requests after the last slot", async () => {
    const harness = await makeHarness({ maxDownloads: 2 });
    const first = await request(harness.app).get(downloadPath()).buffer(true).parse(binaryParser);
    const second = await request(harness.app).get(downloadPath()).buffer(true).parse(binaryParser);
    const third = await request(harness.app).get(downloadPath());

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(harness.share.downloadsUsed).toBe(2);
    expect(harness.share.status).toBe("EXHAUSTED");
    expect(third.status).toBe(410);
    expect(harness.share.downloadsUsed).toBe(2);
  });

  it("never exceeds the quota under concurrent download requests", async () => {
    const harness = await makeHarness({ maxDownloads: 3 });
    const responses = await Promise.all(Array.from({ length: 12 }, () => request(harness.app).get(downloadPath()).buffer(true).parse(binaryParser)));
    expect(responses.filter((response) => response.status === 200)).toHaveLength(3);
    expect(responses.filter((response) => response.status === 410)).toHaveLength(9);
    expect(harness.share.downloadsUsed).toBe(3);
    expect(harness.share.status).toBe("EXHAUSTED");
  });

  it("rejects Range requests without consuming a slot", async () => {
    const harness = await makeHarness();
    const response = await request(harness.app).get(downloadPath()).set("Range", "bytes=0-10");
    expect(response.status).toBe(416);
    expect(harness.atomicClaim).not.toHaveBeenCalled();
    expect(harness.share.downloadsUsed).toBe(0);
  });
});

describe("download lease lifecycle", () => {
  it("creates a lease before streaming, refreshes it during transfer, and releases it afterward", async () => {
    vi.useFakeTimers();
    const source = new PassThrough();
    const response = new PassThrough() as PassThrough & {
      statusCode: number;
      headersSent: boolean;
      setHeader: (name: string, value: string) => void;
      flushHeaders: () => void;
    };
    response.statusCode = 200;
    response.headersSent = false;
    response.on("data", () => undefined);
    response.setHeader = () => undefined;
    response.flushHeaders = () => { response.headersSent = true; };

    let signalLeaseCreated: (() => void) | undefined;
    const leaseCreated = new Promise<void>((resolve) => { signalLeaseCreated = resolve; });
    const createLease = vi.fn().mockImplementation(async () => {
      signalLeaseCreated?.();
      return { id: "c275d25a-0959-4a0b-b971-f836d1fbc492" };
    });
    const refreshLease = vi.fn().mockResolvedValue({ count: 1 });
    const releaseLease = vi.fn().mockResolvedValue({ count: 1 });
    const tx = { $queryRaw: vi.fn().mockResolvedValue([{ id: shareId }]), downloadLease: { create: createLease } };
    const db = {
      share: { findUnique: vi.fn().mockResolvedValue({
        id: shareId, status: "ACTIVE", expiresAt: new Date(Date.now() + 60 * 60_000),
        downloadsUsed: 0, maxDownloads: 3, passwordHash: null,
      }) },
      sharedFile: { findFirst: vi.fn().mockResolvedValue({
        originalName: "report.bin", storageKey, sizeBytes: BigInt(content.length), status: "STORED",
      }) },
      downloadLease: { create: createLease, updateMany: refreshLease, deleteMany: releaseLease },
      $transaction: (callback: (transaction: typeof tx) => unknown) => callback(tx),
    } as unknown as PrismaClient;
    const storage = { openRead: vi.fn().mockResolvedValue(source) } as unknown as LocalFileStorage;
    const service = new DownloadService(db, storage);
    const transfer = service.download(shareToken, fileId, undefined, { aborted: false } as never, response as never);

    try {
      await leaseCreated;
      expect(createLease).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ shareId, fileId, expiresAt: expect.any(Date) }),
      }));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(refreshLease).toHaveBeenCalledWith(expect.objectContaining({
        where: { id: "c275d25a-0959-4a0b-b971-f836d1fbc492", expiresAt: { gt: expect.any(Date) } },
        data: { expiresAt: expect.any(Date) },
      }));

      source.end(content);
      await transfer;
      expect(releaseLease).toHaveBeenCalledWith({ where: { id: "c275d25a-0959-4a0b-b971-f836d1fbc492" } });
    } finally {
      source.destroy();
      response.destroy();
      vi.useRealTimers();
    }
  });
});
