import { describe, expect, it, vi } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { HttpError } from "../src/middleware/errorHandler";
import { createShareRouter } from "../src/modules/shares/share.routes";
import type { ShareService } from "../src/modules/shares/share.service";

const shareId = "a2f37939-55cc-473f-b411-3788d0992a4d";
const fileId = "5b5af587-36ac-47f9-aafe-5f58a4e53560";
const createBody = {
  expiryMinutes: 60,
  maxDownloads: 3,
  files: [{ originalName: "report.pdf", sizeBytes: 3 }],
};

describe("share API routes", () => {
  it("validates share creation input and returns newly issued upload credentials", async () => {
    const service = { create: vi.fn().mockResolvedValue({ id: shareId, status: "PENDING_UPLOAD", managementToken: "m".repeat(43), files: [] }) } as unknown as ShareService;
    const app = createApp(createShareRouter(service));

    const invalid = await request(app).post("/api/v1/shares").send({ ...createBody, expiryMinutes: 15 });
    expect(invalid.status).toBe(400);
    expect(service.create).not.toHaveBeenCalled();

    const valid = await request(app).post("/api/v1/shares").send(createBody);
    expect(valid.status).toBe(201);
    expect(valid.body.managementToken).toBe("m".repeat(43));
    expect(service.create).toHaveBeenCalledWith(createBody);
  });

  it("requires raw octet-stream uploads and forwards bearer credentials", async () => {
    const upload = vi.fn().mockResolvedValue({ id: fileId, status: "STORED", sizeBytes: 3 });
    const service = { upload } as unknown as ShareService;
    const app = createApp(createShareRouter(service));
    const bytes = Buffer.from("abc");

    const rejected = await request(app).put(`/api/v1/shares/${shareId}/files/${fileId}`).send({ unexpected: true });
    expect(rejected.status).toBe(415);
    expect(upload).not.toHaveBeenCalled();

    const accepted = await request(app)
      .put(`/api/v1/shares/${shareId}/files/${fileId}`)
      .set("Content-Type", "application/octet-stream")
      .set("Authorization", `Bearer ${"u".repeat(43)}`)
      .send(bytes);
    expect(accepted.status).toBe(200);
    expect(upload).toHaveBeenCalledWith(shareId, fileId, `Bearer ${"u".repeat(43)}`, expect.anything(), "3");
  });

  it("returns the upload error response when credentials are rejected before consuming the body", async () => {
    const service = { upload: vi.fn().mockRejectedValue(new HttpError(404, "Upload is unavailable")) } as unknown as ShareService;
    const app = createApp(createShareRouter(service));
    const response = await request(app)
      .put(`/api/v1/shares/${shareId}/files/${fileId}`)
      .set("Content-Type", "application/octet-stream")
      .set("Authorization", `Bearer ${"x".repeat(43)}`)
      .send(Buffer.alloc(4096, 7));

    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe("Upload is unavailable");
  });

  it("passes management authorization through the completion route", async () => {
    const complete = vi.fn().mockResolvedValue({ status: "ACTIVE", shareToken: "s".repeat(43), expiresAt: new Date().toISOString() });
    const service = { complete } as unknown as ShareService;
    const app = createApp(createShareRouter(service));
    const authorization = `Bearer ${"m".repeat(43)}`;
    const response = await request(app).post(`/api/v1/shares/${shareId}/complete`).set("Authorization", authorization).send({});

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ACTIVE");
    expect(complete).toHaveBeenCalledWith(shareId, authorization);
  });
});
