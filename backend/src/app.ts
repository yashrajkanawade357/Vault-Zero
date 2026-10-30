import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env";
import { errorHandler } from "./middleware/errorHandler";
import { notFound } from "./middleware/notFound";
import { healthRouter } from "./modules/health/health.routes";
import { sharesRouter } from "./modules/shares/share.routes";
import { backgroundCleanup, cleanupRouter } from "./modules/cleanup/cleanup.routes";
import type { Router } from "express";
export const createApp = (shareRoutes: Router = sharesRouter) => {
  const app = express();
  // Behind nginx or a load balancer, rate limits need the real client IP.
  if (env.TRUST_PROXY > 0) app.set("trust proxy", env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_ORIGIN }));
  app.use((req, res, next) => {
    if (req.path === "/api/v1/shares" || req.path.startsWith("/api/v1/shares/")) res.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.use("/api/v1", healthRouter);
  app.use("/api/v1", cleanupRouter);
  app.use("/api/v1/shares", backgroundCleanup);
  app.use("/api/v1", shareRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
};
export const app = createApp();
