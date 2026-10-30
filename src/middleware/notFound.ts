import type { RequestHandler } from "express";
import { HttpError } from "./errorHandler";
export const notFound: RequestHandler = (req, _res, next) => next(new HttpError(404, `Route not found: ${req.method} ${req.path}`));
