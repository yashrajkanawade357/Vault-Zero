import "dotenv/config";
import { z } from "zod";
// The Supabase integration on Vercel names its connection strings POSTGRES_*; accept them without renaming.
process.env.DATABASE_URL ??= process.env.POSTGRES_PRISMA_URL;
process.env.DIRECT_URL ??= process.env.POSTGRES_URL_NON_POOLING ?? process.env.DATABASE_URL;
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1).default("postgresql://vault_user:change_me@localhost:5432/ephemeral_vault?schema=public"),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(process.env.VERCEL ? 1 : 0),
  STORAGE_DIR: z.string().min(1).default(".vault-storage"),
  // local: files on disk, streamed through the API. supabase: direct browser uploads/downloads via signed URLs (needed on Vercel).
  STORAGE_DRIVER: z.enum(["local", "supabase"]).default(process.env.VERCEL ? "supabase" : "local"),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  SUPABASE_BUCKET: z.string().min(3).max(63).default("vault-files"),
  // Vercel Cron sends this as a bearer token to the cleanup endpoint.
  CRON_SECRET: z.string().min(16).optional(),
  CLEANUP_INTERVAL_MS: z.coerce.number().int().min(1000).default(300000),
  PENDING_UPLOAD_TTL_MS: z.coerce.number().int().min(1000).default(3600000),
  CLEANUP_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(50),
});
const result = schema.superRefine((value, context) => {
  if (value.STORAGE_DRIVER === "supabase" && (!value.SUPABASE_URL || !value.SUPABASE_SERVICE_ROLE_KEY)) {
    context.addIssue({ code: "custom", path: ["SUPABASE_URL"], message: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when STORAGE_DRIVER=supabase" });
  }
}).safeParse(process.env);
if (!result.success) {
  const details = result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}
export const env = result.data;
