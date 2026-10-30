import "dotenv/config";
import { z } from "zod";
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1).default("postgresql://vault_user:change_me@localhost:5432/ephemeral_vault?schema=public"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
  STORAGE_DIR: z.string().min(1).default(".vault-storage"),
  CLEANUP_INTERVAL_MS: z.coerce.number().int().min(1000).default(300000),
  PENDING_UPLOAD_TTL_MS: z.coerce.number().int().min(1000).default(3600000),
  CLEANUP_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
});
const result = schema.safeParse(process.env);
if (!result.success) {
  const details = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}
export const env = result.data;
