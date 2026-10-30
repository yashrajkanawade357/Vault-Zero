import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { HttpError } from "../src/middleware/errorHandler";
import { createShareSchema } from "../src/modules/shares/share.schemas";
import { createShareRouter } from "../src/modules/shares/share.routes";
import { DownloadService } from "../src/modules/shares/download.service";
import { ReceiverService } from "../src/modules/shares/receiver.service";
import { ShareService } from "../src/modules/shares/share.service";
import type { FileStorage } from "../src/modules/shares/storage/fileStorage";
import type { DirectStorage } from "../src/modules/shares/storage/supabaseStorage";

const hash = (value: string): string => createHash("sha256").update(value).digest("hex");
const shareId = "a2f37939-55cc-473f-b411-3788d0992a4d";
const fileId = "5b5af587-36ac-47f9-aafe-5f58a4e53560";
const storageKey = "c175d25a-0959-4a0b-b971-f836d1fbc492";
const managementToken = "m".repeat(43);
const shareToken = "s".repeat(43);

function fakeStorage(sizes: Record<string, number | null> = {}) {
  const direct: DirectStorage = {
    createUploadTarget: vi.fn(async (key: string, contentType: string) => ({
      uploadUrl: `https://project.supabase.co/storage/v1/object/upload/sign/vault-files/${key}?token=signed`,
      headers: { "Content-Type": contentType, "x-upsert": "false" },
    })),
    sizeOf: vi.fn(async (key: string) => sizes[key] ?? null),
    createDownloadUrl: vi.fn(async (key: string, filename: string, seconds: number) => `https://project.supabase.co/signed/${key}?download=${filename}&ttl=${seconds}`),
  };
  const storage = { remove: vi.fn(async () => undefined) } as unknown as FileStorage;
  return { direct, storage };
}

describe("direct uploads to object storage", () => {
  it("caps a single file at 50 MB", () => {
    const file = (sizeBytes: number) => ({ expiryMinutes: 10, maxDownloads: 1, files: [{ originalName: "big.bin", sizeBytes }] });
    expect(createShareSchema.safeParse(file(50 * 1024 * 1024)).success).toBe(true);
    expect(createShareSchema.safeParse(file(50 * 1024 * 1024 + 1)).success).toBe(false);
  });

  it("hands out signed upload URLs instead of API upload tokens", async () => {
    const created = { id: shareId, status: "PENDING_UPLOAD", sharedFiles: [{ id: fileId, originalName: "report.pdf", sizeBytes: 4n, storageKey, mimeType: "application/pdf" }] };
    const db = { share: { create: vi.fn().mockResolvedValue(created) } } as unknown as PrismaClient;
    const { direct, storage } = fakeStorage();
    const response = await new ShareService(db, storage, direct).create({ expiryMinutes: 10, maxDownloads: 1, files: [{ originalName: "report.pdf", sizeBytes: 4, mimeType: "application/pdf" }] });

    expect(response.files[0]).toMatchObject({ id: fileId, uploadUrl: expect.stringContaining("/object/upload/sign/"), headers: { "Content-Type": "application/pdf" } });
    expect(response.files[0]).not.toHaveProperty("uploadToken");
    expect(direct.createUploadTarget).toHaveBeenCalledWith(storageKey, "application/pdf");
  });

  it("refuses API uploads in direct mode", async () => {
    const { direct, storage } = fakeStorage();
    const service = new ShareService({} as PrismaClient, storage, direct);
    await expect(service.upload(shareId, fileId, `Bearer ${"u".repeat(43)}`, {} as never)).rejects.toMatchObject({ statusCode: 404 });
  });

  function completionHarness(sizes: Record<string, number | null>) {
    const pending = { id: shareId, status: "PENDING_UPLOAD", managementTokenHash: hash(managementToken), expiryMinutes: 10, sharedFiles: [{ id: fileId, storageKey, sizeBytes: 4n, status: "PENDING_UPLOAD" }] };
    const markStored = vi.fn().mockResolvedValue({ count: 1 });
    const tx = {
      share: { findFirst: vi.fn().mockResolvedValue({ ...pending, sharedFiles: [{ status: "STORED" }] }), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      sharedFile: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    const db = {
      share: { findFirst: vi.fn().mockResolvedValue(pending) },
      sharedFile: { updateMany: markStored },
      $transaction: (callback: (value: typeof tx) => unknown) => callback(tx),
    } as unknown as PrismaClient;
    const { direct, storage } = fakeStorage(sizes);
    return { service: new ShareService(db, storage, direct), markStored, tx, storage };
  }

  it("activates once every object is in the bucket with its declared size", async () => {
    const { service, markStored } = completionHarness({ [storageKey]: 4 });
    const result = await service.complete(shareId, `Bearer ${managementToken}`);
    expect(result.status).toBe("ACTIVE");
    expect(markStored).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "STORED" }) }));
  });

  it("does not activate while an object is missing", async () => {
    const { service, tx } = completionHarness({});
    await expect(service.complete(shareId, `Bearer ${managementToken}`)).rejects.toMatchObject({ statusCode: 409 });
    expect(tx.share.updateMany).not.toHaveBeenCalled();
  });

  it("deletes and rejects an object whose size differs from its declaration", async () => {
    const { service, storage, tx } = completionHarness({ [storageKey]: 999 });
    await expect(service.complete(shareId, `Bearer ${managementToken}`)).rejects.toBeInstanceOf(HttpError);
    expect(storage.remove).toHaveBeenCalledWith(storageKey);
    expect(tx.share.updateMany).not.toHaveBeenCalled();
  });

  it("rejects completion with the wrong management token", async () => {
    const { service } = completionHarness({ [storageKey]: 4 });
    await expect(service.complete(shareId, `Bearer ${"x".repeat(43)}`)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe("direct downloads from object storage", () => {
  function downloadHarness(maxDownloads = 2) {
    const share = { id: shareId, status: "ACTIVE", expiresAt: new Date(Date.now() + 60 * 60_000), downloadsUsed: 0, maxDownloads, passwordHash: null as string | null };
    const claim = vi.fn().mockImplementation(async (strings: TemplateStringsArray) => {
      if (share.status !== "ACTIVE" || share.downloadsUsed >= share.maxDownloads) return [];
      if (strings.join("?").includes("SET \"downloadsUsed\"")) {
        share.downloadsUsed += 1;
        if (share.downloadsUsed >= share.maxDownloads) share.status = "EXHAUSTED";
      }
      return [{ id: shareId }];
    });
    const transaction = { $queryRaw: claim, downloadLease: { create: vi.fn().mockResolvedValue({ id: "lease" }) } };
    const db = {
      share: { findUnique: vi.fn().mockImplementation(async () => ({ ...share })) },
      sharedFile: { findFirst: vi.fn().mockResolvedValue({ originalName: "report.pdf", storageKey, sizeBytes: 4n, status: "STORED" }) },
      $transaction: (callback: (tx: typeof transaction) => unknown) => callback(transaction),
    } as unknown as PrismaClient;
    const { direct, storage } = fakeStorage();
    const receivers = new ReceiverService(db);
    const downloads = new DownloadService(db, storage, receivers, direct);
    const app = createApp(createShareRouter({ create: vi.fn(), upload: vi.fn(), complete: vi.fn() } as never, receivers, downloads));
    return { app, share, direct };
  }

  it("counts the download and returns a 60-second signed URL", async () => {
    const { app, share, direct } = downloadHarness();
    const response = await request(app).get(`/api/v1/shares/${shareToken}/files/${fileId}/download`);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ url: expect.stringContaining(storageKey), expiresInSeconds: 60 });
    expect(direct.createDownloadUrl).toHaveBeenCalledWith(storageKey, "report.pdf", 60);
    expect(share.downloadsUsed).toBe(1);
  });

  it("stops handing out URLs once the download limit is used", async () => {
    const { app } = downloadHarness(1);
    expect((await request(app).get(`/api/v1/shares/${shareToken}/files/${fileId}/download`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/shares/${shareToken}/files/${fileId}/download`)).status).toBe(410);
  });
});
