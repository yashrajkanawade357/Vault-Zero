import { createHash, randomBytes } from "node:crypto";

export const generateSecretToken = (): string => randomBytes(32).toString("base64url");

export const hashSecretToken = (value: string): string =>
  createHash("sha256").update(value, "utf8").digest("hex");
