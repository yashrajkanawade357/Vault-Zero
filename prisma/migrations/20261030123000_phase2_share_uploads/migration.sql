-- Shares are pending until upload completion, so share tokens do not exist yet.
ALTER TABLE "Share" ALTER COLUMN "tokenHash" DROP NOT NULL;
ALTER TABLE "Share" ADD COLUMN "managementTokenHash" TEXT;
ALTER TABLE "Share" ADD COLUMN "expiryMinutes" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "Share" ALTER COLUMN "expiryMinutes" DROP DEFAULT;
ALTER TABLE "Share" ALTER COLUMN "expiresAt" DROP NOT NULL;
CREATE UNIQUE INDEX "Share_managementTokenHash_key" ON "Share"("managementTokenHash");

-- A share may contain up to ten files, each with its own one-use upload token.
DROP INDEX "SharedFile_shareId_key";
ALTER TYPE "FileStatus" ADD VALUE 'UPLOADING';
ALTER TABLE "SharedFile" ADD COLUMN "uploadTokenHash" TEXT;
CREATE UNIQUE INDEX "SharedFile_uploadTokenHash_key" ON "SharedFile"("uploadTokenHash");
CREATE INDEX "SharedFile_shareId_status_idx" ON "SharedFile"("shareId", "status");
