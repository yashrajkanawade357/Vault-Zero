import type { RequestHandler } from "express";
import { HttpError } from "./errorHandler";
export const notFound: RequestHandler = (req, _res, next) => {
  const message = req.path.startsWith("/api/v1/shares/")
    ? "Share not found"
    : `Route not found: ${req.method} ${req.path}`;
  next(new HttpError(404, message));
};
