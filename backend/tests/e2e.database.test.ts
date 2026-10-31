import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import request from "supertest";
import type { Response as SupertestResponse } from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { hashSecretToken } from "../src/lib/secretTokens";
import { createShareRouter } from "../src/modules/shares/share.routes";
import { DownloadService } from "../src/modules/shares/download.service";
import { ReceiverService } from "../src/modules/shares/receiver.service";
import { ShareService } from "../src/modules/shares/share.service";
import { LocalFileStorage } from "../src/modules/shares/storage/fileStorage";

const databaseIntegration = process.env.RUN_DB_INTEGRATION_TESTS === "1" ? describe : describe.skip;

const binaryParser = (response: SupertestResponse, callback: (error: Error | null, body: Buffer) => void): void => {
  const chunks: Buffer[] = [];
  response.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  response.on("end", () => callback(null, Buffer.concat(chunks)));
  response.on("error", (error: Error) => callback(error, Buffer.alloc(0)));
};

databaseIntegration("database and filesystem end-to-end workflow", () => {
  it("creates, uploads, unlocks, and downloads a real file through PostgreSQL and private storage", async () => {
    const db = new PrismaClient();
    const storageRoot = await mkdtemp(join(process.cwd(), ".test-storage-e2e-"));
    const storage = new LocalFileStorage(storageRoot);
    let createdShareId: string | undefined;
    let step = "connect to PostgreSQL";

    try {
      await db.$connect();
      const receiver = new ReceiverService(db);
      const shareService = new ShareService(db, storage);
      const downloadService = new DownloadService(db, storage, receiver);
      const app = createApp(createShareRouter(shareService, receiver, downloadService));
      const readiness = await request(app).get("/api/v1/ready");
      expect(readiness.status).toBe(200);
      expect(readiness.body.database).toBe("connected");
      const contents = Buffer.alloc(256 * 1024);
      for (let index = 0; index < contents.length; index += 1) contents[index] = index % 251;
      const password = "e2e-only-password";

      step = "create pending share";
      const created = await request(app).post("/api/v1/shares").send({
        expiryMinutes: 60,
        maxDownloads: 3,
        password,
        files: [{ originalName: "evidence.bin", sizeBytes: contents.length, mimeType: "application/octet-stream" }],
      });
      expect(created.status).toBe(201);
      createdShareId = created.body.id;
      const { managementToken } = created.body as { managementToken: string };
      const file = created.body.files[0] as { id: string; uploadToken: string };
      expect(managementToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(file.uploadToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

      step = "verify stored credentials";
      const initial = await db.share.findUniqueOrThrow({
        where: { id: createdShareId },
        select: { managementTokenHash: true, tokenHash: true, passwordHash: true },
      });
      const initialFile = await db.sharedFile.findUniqueOrThrow({ where: { id: file.id }, select: { uploadTokenHash: true } });
      expect(initial.managementTokenHash).toBe(hashSecretToken(managementToken));
      expect(initial.tokenHash).toBeNull();
      expect(initial.passwordHash).not.toContain(password);
      expect(initialFile.uploadTokenHash).toBe(hashSecretToken(file.uploadToken));

      step = "reject incomplete completion";
      expect((await request(app).post(`/api/v1/shares/${createdShareId}/complete`).set("Authorization", `Bearer ${managementToken}`)).status).toBe(409);
      step = "reject invalid upload token";
      const invalidCredential = await request(app)
        .put(`/api/v1/shares/${createdShareId}/files/${file.id}`)
        .set("Content-Type", "application/octet-stream")
        .set("Authorization", `Bearer ${"x".repeat(43)}`)
        .send(contents);
      expect(invalidCredential.status).toBe(404);

      step = "stream actual file upload";
      const uploaded = await request(app)
        .put(`/api/v1/shares/${createdShareId}/files/${file.id}`)
        .set("Content-Type", "application/octet-stream")
        .set("Authorization", `Bearer ${file.uploadToken}`)
        .send(contents);
      expect(uploaded.status).toBe(200);
      expect(uploaded.body).toMatchObject({ status: "STORED", sizeBytes: contents.length });

      step = "reject upload token replay";
      const replay = await request(app)
        .put(`/api/v1/shares/${createdShareId}/files/${file.id}`)
        .set("Content-Type", "application/octet-stream")
        .set("Authorization", `Bearer ${file.uploadToken}`)
        .send(contents);
      expect([404, 409]).toContain(replay.status);

      step = "complete share";
      const completed = await request(app)
        .post(`/api/v1/shares/${createdShareId}/complete`)
        .set("Authorization", `Bearer ${managementToken}`);
      expect(completed.status).toBe(200);
      const shareToken = completed.body.shareToken as string;
      expect(shareToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const activated = await db.share.findUniqueOrThrow({
        where: { id: createdShareId },
        select: { tokenHash: true, managementTokenHash: true, expiresAt: true, activatedAt: true },
      });
      expect(activated.tokenHash).toBe(hashSecretToken(shareToken));
      expect(activated.managementTokenHash).toBeNull();
      expect(activated.expiresAt).not.toBeNull();
      expect(activated.activatedAt).not.toBeNull();
      expect((await db.sharedFile.findUniqueOrThrow({ where: { id: file.id }, select: { uploadTokenHash: true } })).uploadTokenHash).toBeNull();

      step = "verify hidden metadata and password rejection";
      const hidden = await request(app).get(`/api/v1/shares/${shareToken}`);
      expect(hidden.status).toBe(200);
      expect(hidden.headers["cache-control"]).toBe("no-store");
      expect(hidden.body).toEqual({ passwordRequired: true });
      expect(JSON.stringify(hidden.body)).not.toContain("evidence.bin");
      expect((await request(app).post(`/api/v1/shares/${shareToken}/unlock`).send({ password: "wrong" })).status).toBe(401);

      step = "unlock and verify access grant";
      const unlocked = await request(app).post(`/api/v1/shares/${shareToken}/unlock`).send({ password });
      expect(unlocked.status).toBe(200);
      expect(unlocked.headers["cache-control"]).toBe("no-store");
      const accessToken = unlocked.body.accessToken as string;
      expect(accessToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const grant = await db.receiverAccessGrant.findFirstOrThrow({ where: { shareId: createdShareId } });
      expect(grant.tokenHash).toBe(hashSecretToken(accessToken));
      expect(grant.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 15 * 60_000);

      step = "read authorized metadata";
      const metadata = await request(app)
        .get(`/api/v1/shares/${shareToken}`)
        .set("Authorization", `Bearer ${accessToken}`);
      expect(metadata.status).toBe(200);
      expect(metadata.body.files).toEqual([{
        id: file.id,
        originalName: "evidence.bin",
        sizeBytes: contents.length,
        mimeType: "application/octet-stream",
      }]);

      step = "concurrent actual downloads";
      const downloadPath = `/api/v1/shares/${shareToken}/files/${file.id}/download`;
      const concurrent = await Promise.all(Array.from({ length: 6 }, () => request(app)
        .get(downloadPath)
        .set("Authorization", `Bearer ${accessToken}`)
        .buffer(true)
        .parse(binaryParser)));
      const successes = concurrent.filter((response) => response.status === 200);
      expect(successes).toHaveLength(3);
      expect(concurrent.filter((response) => response.status === 410)).toHaveLength(3);
      for (const response of successes) {
        expect(response.body).toEqual(contents);
        expect(response.headers["content-type"]).toBe("application/octet-stream");
        expect(response.headers["content-disposition"]).toContain("filename=\"evidence.bin\"");
        expect(response.headers["cache-control"]).toBe("no-store");
      }

      step = "verify exhausted share and released leases";
      const finalShare = await db.share.findUniqueOrThrow({ where: { id: createdShareId }, select: { downloadsUsed: true, status: true } });
      expect(finalShare).toEqual({ downloadsUsed: 3, status: "EXHAUSTED" });
      expect(await db.downloadLease.count({ where: { shareId: createdShareId } })).toBe(0);
    } catch (error: unknown) {
      throw new Error(`End-to-end step failed (${step}): ${error instanceof Error ? error.message : "Unknown error"}`, { cause: error });
    } finally {
      if (createdShareId) {
        const files = await db.sharedFile.findMany({ where: { shareId: createdShareId }, select: { storageKey: true } }).catch(() => []);
        for (const file of files) await storage.removeArtifacts(file.storageKey).catch(() => undefined);
        await db.share.deleteMany({ where: { id: createdShareId } }).catch(() => undefined);
      }
      await db.$disconnect();
      await rm(storageRoot, { recursive: true, force: true });
    }
  }, 60_000);
});
