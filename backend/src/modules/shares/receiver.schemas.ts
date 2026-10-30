import { z } from "zod";

export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const unlockSchema = z.object({
  password: z.string().min(1).max(128),
}).strict();
