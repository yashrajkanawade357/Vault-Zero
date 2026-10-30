import { app } from "./app";
import { env } from "./config/env";
import { prisma } from "./lib/prisma";
const server = app.listen(env.PORT, () => console.log(`Ephemeral Vault API listening on port ${env.PORT}`));
const shutdown = async (signal: string): Promise<void> => {
  console.log(`${signal} received; shutting down`);
  server.close(async () => { await prisma.$disconnect(); process.exit(0); });
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
