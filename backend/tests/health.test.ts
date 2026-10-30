import request from "supertest";
import express from "express";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { errorHandler, HttpError } from "../src/middleware/errorHandler";
const app = createApp();
describe("health API", () => {
  it("returns the health status and expected response structure", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", service: "ephemeral-vault-api" });
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });
  it("returns a consistent 404 response for unknown routes", async () => {
    const response = await request(app).get("/missing");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { status: 404, message: "Route not found: GET /missing" } });
  });
  it("passes unsupported methods through the same error handler", async () => {
    const response = await request(app).post("/api/v1/health").send({});
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { status: 404, message: "Route not found: POST /api/v1/health" } });
  });
  it("formats application errors consistently", async () => {
    const errorApp = express();
    errorApp.get("/failure", (_req, _res, next) => next(new HttpError(400, "Invalid request")));
    errorApp.use(errorHandler);
    const response = await request(errorApp).get("/failure");

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { status: 400, message: "Invalid request" } });
  });
});
