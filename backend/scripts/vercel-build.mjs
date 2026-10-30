// Vercel build step: generate the Prisma client and apply migrations.
// The Supabase integration names its URLs POSTGRES_*; map them to what Prisma expects.
import { execSync } from "node:child_process";

const env = { ...process.env };
env.DATABASE_URL ??= env.POSTGRES_PRISMA_URL;
env.DIRECT_URL ??= env.POSTGRES_URL_NON_POOLING ?? env.DATABASE_URL;
if (!env.DATABASE_URL || !env.DIRECT_URL) {
  console.error("Set DATABASE_URL and DIRECT_URL (or connect the Supabase integration) before deploying.");
  process.exit(1);
}

const run = (command) => execSync(command, { stdio: "inherit", env });
run("npx prisma generate");
run("npx prisma migrate deploy");
