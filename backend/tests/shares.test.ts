import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "../src/middleware/errorHandler";
import { createShareSchema } from "../src/modules/shares/share.schemas";
import { ShareService } from "../src/modules/shares/share.service";
import { LocalFileStorage } from "../src/modules/shares/storage/fileStorage";

const hash = (value: string): string => createHash("sha256").update(value).digest("hex");
const temporaryDirectories: string[] = [];
const shareId = "a2f37939-55cc-473f-b411-3788d0992a4d";
const fileId = "5b5af587-36ac-47f9-aafe-5f58a4e53560";
const storageKey = "c175d25a-0959-4a0b-b971-f836d1fbc492";
const uploadToken = "u".repeat(43);

async function makeStorage(): Promise<LocalFileStorage> {
  const directory = await mkdtemp(join(process.cwd(), ".test-storage-share-"));
  temporaryDirectories.push(directory);
  return new LocalFileStorage(directory);
}

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("share creation", () => {
  it("enforces expiry, download, file-count, and combined-size limits", () => {
    const base = { expiryMinutes: 10, maxDownloads: 3, files: [{ originalName: "report.pdf", sizeBytes: 12 }] };
    for (const expiryMinutes of [10, 60, 1440]) {
      expect(createShareSchema.safeParse({ ...base, expiryMinutes }).success).toBe(true);
    }
    for (const maxDownloads of [1, 3, 10]) {
      expect(createShareSchema.safeParse({ ...base, maxDownloads }).success).toBe(true);
    }
    expect(createShareSchema.safeParse(base).success).toBe(true);
    expect(createShareSchema.safeParse({ ...base, expiryMinutes: 11 }).success).toBe(false);
    expect(createShareSchema.safeParse({ ...base, maxDownloads: 2 }).success).toBe(false);
    expect(createShareSchema.safeParse({ ...base, files: Array.from({ length: 11 }, () => base.files[0]) }).success).toBe(false);
    expect(createShareSchema.safeParse({ ...base, files: [{ originalName: "a", sizeBytes: 60 * 1024 * 1024 }, { originalName: "b", sizeBytes: 41 * 1024 * 1024 }] }).success).toBe(false);
    expect(createShareSchema.safeParse({ ...base, files: [{ originalName: "..\\secret", sizeBytes: 1 }] }).success).toBe(false);
  });

  it("returns one-time credentials and persists only token hashes and an Argon2id password hash", async () => {
    const created = {
      id: "a2f37939-55cc-473f-b411-3788d0992a4d",
      status: "PENDING_UPLOAD",
      sharedFiles: [{ id: "5b5af587-36ac-47f9-aafe-5f58a4e53560", originalName: "secret.txt", sizeBytes: 4n }],
    };
    const shareCreate = vi.fn().mockResolvedValue(created);
    const db = { share: { create: shareCreate } } as unknown as PrismaClient;
    const service = new ShareService(db, await makeStorage());

    const response = await service.create({
      expiryMinutes: 10,
      maxDownloads: 1,
      password: "correct horse battery staple",
      files: [{ originalName: "secret.txt", sizeBytes: 4 }],
    });
    const saved = shareCreate.mock.calls[0][0].data;
    const passwordHash = saved.passwordHash as string;
    const savedFile = saved.sharedFiles.create[0] as { uploadTokenHash: string; sizeBytes: bigint };

    const uploadToken = "uploadToken" in response.files[0] ? response.files[0].uploadToken : "";
    expect(response.managementToken).toHaveLength(43);
    expect(uploadToken).toHaveLength(43);
    expect(saved.managementTokenHash).toBe(hash(response.managementToken));
    expect(saved.managementTokenHash).not.toBe(response.managementToken);
    expect(savedFile.uploadTokenHash).toBe(hash(uploadToken));
    expect(savedFile.uploadTokenHash).not.toBe(uploadToken);
    expect(await argon2.verify(passwordHash, "correct horse battery staple")).toBe(true);
    expect(passwordHash).not.toContain("correct horse battery staple");
    expect(response).not.toHaveProperty("shareToken");
  });
});

describe("streamed uploads", () => {
  it("streams to a temporary file, finalizes atomically, hashes bytes, and prevents replay", async () => {
    const body = Buffer.from("sensitive payload");
    const file = { id: fileId, shareId, storageKey, uploadTokenHash: hash(uploadToken), status: "PENDING_UPLOAD", sizeBytes: BigInt(body.length), share: { status: "PENDING_UPLOAD" } };
    const updateMany = vi.fn().mockImplementation(async ({ data }: { data: { status: string } }) => {
      if (data.status === "UPLOADING" && file.status === "PENDING_UPLOAD") { file.status = "UPLOADING"; return { count: 1 }; }
      if (data.status === "STORED" && file.status === "UPLOADING") { file.status = "STORED"; return { count: 1 }; }
      if (data.status === "PENDING_UPLOAD" && file.status === "UPLOADING") { file.status = "PENDING_UPLOAD"; return { count: 1 }; }
      return { count: 0 };
    });
    const tx = { $queryRaw: vi.fn().mockResolvedValue([{ id: shareId }]), sharedFile: { updateMany } };
    const db = {
      sharedFile: { findFirst: vi.fn().mockResolvedValue(file), updateMany },
      $transaction: (callback: (transaction: typeof tx) => unknown) => callback(tx),
    } as unknown as PrismaClient;
    const storage = await makeStorage();
    const service = new ShareService(db, storage);

    const result = await service.upload(shareId, fileId, `Bearer ${uploadToken}`, Readable.from([body]), String(body.length));
    expect(result).toEqual({ id: fileId, status: "STORED", sizeBytes: body.length });
    expect(await readFile(join((storage as unknown as { root: string }).root, storageKey))).toEqual(body);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "STORED", sha256: hash(body.toString()) }) }));

    await expect(service.upload(shareId, fileId, `Bearer ${uploadToken}`, Readable.from([body]), String(body.length)))
      .rejects.toMatchObject({ statusCode: 404 });
  });

  it("rejects actual size mismatches and returns the file to a retryable pending state", async () => {
    const file = { id: fileId, shareId, storageKey, uploadTokenHash: hash(uploadToken), status: "PENDING_UPLOAD", sizeBytes: 20n, share: { status: "PENDING_UPLOAD" } };
    const updateMany = vi.fn().mockImplementation(async ({ data }: { data: { status: string } }) => {
      if (data.status === "UPLOADING" && file.status === "PENDING_UPLOAD") { file.status = "UPLOADING"; return { count: 1 }; }
      if (data.status === "PENDING_UPLOAD" && file.status === "UPLOADING") { file.status = "PENDING_UPLOAD"; return { count: 1 }; }
      return { count: 0 };
    });
    const tx = { $queryRaw: vi.fn().mockResolvedValue([{ id: shareId }]), sharedFile: { updateMany } };
    const db = { sharedFile: { findFirst: vi.fn().mockResolvedValue(file), updateMany }, $transaction: (callback: (transaction: typeof tx) => unknown) => callback(tx) } as unknown as PrismaClient;
    const service = new ShareService(db, await makeStorage());

    await expect(service.upload(shareId, fileId, `Bearer ${uploadToken}`, Readable.from([Buffer.from("short")]), "20"))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "PENDING_UPLOAD" }),
    }));
  });
});

describe("share activation", () => {
  it("starts expiry on activation and invalidates management and upload hashes", async () => {
    const managementToken = "m".repeat(43);
    const updateShare = vi.fn().mockResolvedValue({ count: 1 });
    const updateFiles = vi.fn().mockResolvedValue({ count: 1 });
    const tx = {
      share: {
        findFirst: vi.fn().mockResolvedValue({
          id: shareId,
          status: "PENDING_UPLOAD",
          managementTokenHash: hash(managementToken),
          expiryMinutes: 10,
          sharedFiles: [{ status: "STORED" }],
        }),
        updateMany: updateShare,
      },
      sharedFile: { updateMany: updateFiles },
    };
    const db = { $transaction: (callback: (value: typeof tx) => unknown) => callback(tx) } as unknown as PrismaClient;
    const service = new ShareService(db, await makeStorage());

    const result = await service.complete(shareId, `Bearer ${managementToken}`);
    const shareUpdate = updateShare.mock.calls[0][0];
    expect(result.status).toBe("ACTIVE");
    expect(result.shareToken).toHaveLength(43);
    expect(shareUpdate.data.status).toBe("ACTIVE");
    expect(shareUpdate.data.tokenHash).toBe(hash(result.shareToken));
    expect(shareUpdate.data.managementTokenHash).toBeNull();
    expect(shareUpdate.data.activatedAt).toBeInstanceOf(Date);
    expect(shareUpdate.data.expiresAt.getTime() - shareUpdate.data.activatedAt.getTime()).toBe(10 * 60_000);
    expect(updateFiles).toHaveBeenCalledWith(expect.objectContaining({ data: { uploadTokenHash: null } }));
  });

  it("does not activate until every file has been stored", async () => {
    const tx = {
      share: {
        findFirst: vi.fn().mockResolvedValue({ id: shareId, status: "PENDING_UPLOAD", managementTokenHash: hash("m".repeat(43)), expiryMinutes: 10, sharedFiles: [{ status: "UPLOADING" }] }),
        updateMany: vi.fn(),
      },
      sharedFile: { updateMany: vi.fn() },
    };
    const db = { $transaction: (callback: (value: typeof tx) => unknown) => callback(tx) } as unknown as PrismaClient;
    const service = new ShareService(db, await makeStorage());
    await expect(service.complete(shareId, `Bearer ${"m".repeat(43)}`)).rejects.toBeInstanceOf(HttpError);
    expect(tx.share.updateMany).not.toHaveBeenCalled();
  });
});
