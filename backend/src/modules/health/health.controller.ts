import type { RequestHandler } from "express";
import { prisma } from "../../lib/prisma";
export const getHealth: RequestHandler = (_req, res) => {
  res.status(200).json({ status: "ok", service: "ephemeral-vault-api", timestamp: new Date().toISOString() });
};
export const getReadiness: RequestHandler = async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", database: "connected" });
  } catch (error: unknown) { next(error); }
};
