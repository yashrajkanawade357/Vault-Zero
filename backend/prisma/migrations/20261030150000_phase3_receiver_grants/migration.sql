CREATE TABLE "ReceiverAccessGrant" (
    "id" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "shareId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReceiverAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReceiverAccessGrant_tokenHash_key" ON "ReceiverAccessGrant"("tokenHash");
CREATE INDEX "ReceiverAccessGrant_shareId_expiresAt_idx" ON "ReceiverAccessGrant"("shareId", "expiresAt");
CREATE INDEX "ReceiverAccessGrant_expiresAt_idx" ON "ReceiverAccessGrant"("expiresAt");

ALTER TABLE "ReceiverAccessGrant" ADD CONSTRAINT "ReceiverAccessGrant_shareId_fkey"
    FOREIGN KEY ("shareId") REFERENCES "Share"("id") ON DELETE CASCADE ON UPDATE CASCADE;
