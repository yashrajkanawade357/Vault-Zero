import argon2 from "argon2";
import type { PrismaClient } from "@prisma/client";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { hashSecretToken } from "../src/lib/secretTokens";
import { HttpError } from "../src/middleware/errorHandler";
import { createApp } from "../src/app";
import { createShareRouter } from "../src/modules/shares/share.routes";
import { ReceiverService } from "../src/modules/shares/receiver.service";

const shareId = "a2f37939-55cc-473f-b411-3788d0992a4d";
const rawShareToken = "s".repeat(43);
const receiverToken = "r".repeat(43);
const rawPassword = "private password";

function activeShare(overrides: Record<string, unknown> = {}) {
  return {
    id: shareId,
    tokenHash: hashSecretToken(rawShareToken),
    managementTokenHash: "management hash must stay private",
    status: "ACTIVE",
    expiresAt: new Date(Date.now() + 60 * 60_000),
    downloadsUsed: 0,
    maxDownloads: 3,
    passwordHash: null,
    sharedFiles: [{
      id: "4b8f1c52-7f0e-4d1e-9a52-0a6f3c1d7e11",
      originalName: "private-report.pdf",
      sizeBytes: 1234n,
      mimeType: "application/pdf",
      storageKey: "private-storage-key",
      sha256: "private-file-digest",
      uploadTokenHash: "private-upload-hash",
    }],
    ...overrides,
  };
}

function serviceWith(share: unknown, grantFindFirst = vi.fn()) {
  const shareFindUnique = vi.fn().mockResolvedValue(share);
  const grantCreate = vi.fn().mockResolvedValue({});
  const db = {
    share: { findUnique: shareFindUnique },
    receiverAccessGrant: { findFirst: grantFindFirst, create: grantCreate },
  } as unknown as PrismaClient;
  return { service: new ReceiverService(db), shareFindUnique, grantFindFirst, grantCreate };
}

describe("recipient share lookup", () => {
  it("looks up a valid token by SHA-256 hash and returns only safe metadata for an unprotected share", async () => {
    const { service, shareFindUnique } = serviceWith(activeShare());
    const response = await service.getMetadata(rawShareToken);

    expect(shareFindUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { tokenHash: hashSecretToken(rawShareToken) } }));
    expect(response).toMatchObject({
      passwordRequired: false,
      downloadsRemaining: 3,
      files: [{ id: "4b8f1c52-7f0e-4d1e-9a52-0a6f3c1d7e11", originalName: "private-report.pdf", sizeBytes: 1234, mimeType: "application/pdf" }],
    });
    expect(JSON.stringify(response)).not.toMatch(/management hash|private-storage-key|private-file-digest|private-upload-hash|tokenHash|passwordHash/);
  });

  it("rejects invalid share tokens", async () => {
    const { service } = serviceWith(null);
    await expect(service.getMetadata(rawShareToken)).rejects.toMatchObject({ statusCode: 404 });
  });

  it.each([
    ["expired by time", { expiresAt: new Date(Date.now() - 1) }, 410],
    ["expired status", { status: "EXPIRED" }, 410],
    ["exhausted status", { status: "EXHAUSTED" }, 410],
    ["deleting status", { status: "DELETING" }, 410],
    ["deleted status", { status: "DELETED" }, 410],
    ["inactive status", { status: "PENDING_UPLOAD" }, 404],
  ])("rejects shares that are %s", async (_label, overrides, statusCode) => {
    const { service } = serviceWith(activeShare(overrides as Record<string, unknown>));
    await expect(service.getMetadata(rawShareToken)).rejects.toMatchObject({ statusCode });
  });

  it("reveals no private metadata for a protected share before unlock", async () => {
    const { service } = serviceWith(activeShare({ passwordHash: "argon2 hash" }));
    const response = await service.getMetadata(rawShareToken);
    expect(response).toEqual({ passwordRequired: true });
    expect(JSON.stringify(response)).not.toContain("private-report.pdf");
  });

  it("rejects a valid-looking receiver token that has expired", async () => {
    const grantFindFirst = vi.fn().mockResolvedValue({
      shareId,
      expiresAt: new Date(Date.now() - 1),
    });
    const { service } = serviceWith(activeShare({ passwordHash: "argon2 hash" }), grantFindFirst);
    const response = await service.getMetadata(rawShareToken, `Bearer ${receiverToken}`);
    expect(response).toEqual({ passwordRequired: true });
    expect(grantFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        tokenHash: hashSecretToken(receiverToken),
        shareId,
        expiresAt: { gt: expect.any(Date) },
      }),
    }));
  });

  it("does not accept a receiver token associated with a different share", async () => {
    const grantFindFirst = vi.fn().mockResolvedValue({
      shareId: "b2f37939-55cc-473f-b411-3788d0992a4d",
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });
    const { service } = serviceWith(activeShare({ passwordHash: "argon2 hash" }), grantFindFirst);
    expect(await service.getMetadata(rawShareToken, `Bearer ${receiverToken}`)).toEqual({ passwordRequired: true });
  });

  it("returns metadata only for a valid, unexpired grant belonging to this share", async () => {
    const grantFindFirst = vi.fn().mockResolvedValue({ shareId, expiresAt: new Date(Date.now() + 10 * 60_000) });
    const { service } = serviceWith(activeShare({ passwordHash: "argon2 hash" }), grantFindFirst);
    const response = await service.getMetadata(rawShareToken, `Bearer ${receiverToken}`);
    expect(response).toMatchObject({ passwordRequired: false, files: [{ originalName: "private-report.pdf" }] });
    expect(JSON.stringify(response)).not.toContain("private-storage-key");
  });
});

describe("recipient password unlock", () => {
  it("rejects an incorrect password without exposing share details", async () => {
    const passwordHash = await argon2.hash(rawPassword, { type: argon2.argon2id });
    const { service } = serviceWith(activeShare({ passwordHash }));
    await expect(service.unlock(rawShareToken, "wrong password")).rejects.toMatchObject({
      statusCode: 401,
      message: "Invalid share or password",
    });
  });

  it("issues a one-time hashed access token capped at 15 minutes", async () => {
    const passwordHash = await argon2.hash(rawPassword, { type: argon2.argon2id });
    const expiresAt = new Date(Date.now() + 60 * 60_000);
    const { service, grantCreate } = serviceWith(activeShare({ passwordHash, expiresAt }));
    const before = Date.now();

    const response = await service.unlock(rawShareToken, rawPassword);
    const grant = grantCreate.mock.calls[0][0].data;
    const grantLifetime = grant.expiresAt.getTime() - before;

    expect(response.accessToken).toHaveLength(43);
    expect(grant.tokenHash).toBe(hashSecretToken(response.accessToken));
    expect(grant.tokenHash).not.toBe(response.accessToken);
    expect(grant.shareId).toBe(shareId);
    expect(grant.expiresAt.getTime()).toBeLessThanOrEqual(expiresAt.getTime());
    expect(grantLifetime).toBeLessThanOrEqual(15 * 60_000);
    expect(grantLifetime).toBeGreaterThan(14 * 60_000);
    expect(JSON.stringify(response)).not.toContain("passwordHash");
  });

  it("never grants access beyond the remaining share lifetime", async () => {
    const passwordHash = await argon2.hash(rawPassword, { type: argon2.argon2id });
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const { service, grantCreate } = serviceWith(activeShare({ passwordHash, expiresAt }));

    const response = await service.unlock(rawShareToken, rawPassword);
    const grant = grantCreate.mock.calls[0][0].data;
    expect(grant.expiresAt.getTime()).toBeLessThanOrEqual(expiresAt.getTime());
    expect(response.expiresAt).toBe(grant.expiresAt.toISOString());
  });

  it("uses the same error for unknown share tokens", async () => {
    const { service } = serviceWith(null);
    await expect(service.unlock(rawShareToken, rawPassword)).rejects.toBeInstanceOf(HttpError);
  });
});

describe("recipient HTTP protections", () => {
  it("rate limits unlock attempts and marks responses no-store", async () => {
    const shareService = { create: vi.fn(), upload: vi.fn(), complete: vi.fn() };
    const receiverService = {
      getMetadata: vi.fn().mockResolvedValue({ passwordRequired: true }),
      unlock: vi.fn().mockResolvedValue({ accessToken: "a".repeat(43), expiresAt: new Date().toISOString() }),
    };
    const app = createApp(createShareRouter(shareService as never, receiverService as never));

    const unknownPath = await request(app).get(`/api/v1/shares/${rawShareToken}/unknown`);
    expect(unknownPath.status).toBe(404);
    expect(unknownPath.body.error.message).toBe("Share not found");
    expect(JSON.stringify(unknownPath.body)).not.toContain(rawShareToken);
    expect(unknownPath.headers["cache-control"]).toBe("no-store");

    let lastResponse;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      lastResponse = await request(app)
        .post(`/api/v1/shares/${rawShareToken}/unlock`)
        .send({ password: rawPassword });
    }
    expect(lastResponse?.status).toBe(429);
    expect(lastResponse?.headers["cache-control"]).toBe("no-store");
  }, 15_000);
});
