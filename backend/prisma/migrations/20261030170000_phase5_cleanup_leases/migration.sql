ALTER TABLE "Share"
    ADD COLUMN "cleanupClaimedAt" TIMESTAMP(3),
    ADD COLUMN "cleanupClaimToken" UUID,
    ADD COLUMN "cleanupAttempts" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "Share_status_cleanupClaimedAt_idx" ON "Share"("status", "cleanupClaimedAt");
CREATE INDEX "SharedFile_status_updatedAt_idx" ON "SharedFile"("status", "updatedAt");

CREATE TABLE "DownloadLease" (
    "id" UUID NOT NULL,
    "shareId" UUID NOT NULL,
    "fileId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DownloadLease_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DownloadLease_shareId_expiresAt_idx" ON "DownloadLease"("shareId", "expiresAt");
CREATE INDEX "DownloadLease_fileId_expiresAt_idx" ON "DownloadLease"("fileId", "expiresAt");
CREATE INDEX "DownloadLease_expiresAt_idx" ON "DownloadLease"("expiresAt");

ALTER TABLE "DownloadLease" ADD CONSTRAINT "DownloadLease_shareId_fkey"
    FOREIGN KEY ("shareId") REFERENCES "Share"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DownloadLease" ADD CONSTRAINT "DownloadLease_fileId_fkey"
    FOREIGN KEY ("fileId") REFERENCES "SharedFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
