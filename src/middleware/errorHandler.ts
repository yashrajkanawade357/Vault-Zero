import type { ErrorRequestHandler } from "express";
export class HttpError extends Error {
  constructor(public readonly statusCode: number, message: string) { super(message); this.name = "HttpError"; }
}
export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const status = error instanceof HttpError ? error.statusCode : 500;
  const message = error instanceof HttpError ? error.message : "Internal server error";
  if (status >= 500) console.error(error);
  res.status(status).json({ error: { status, message } });
};
