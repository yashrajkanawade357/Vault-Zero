import { z } from "zod";

const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
// Supabase Storage caps a single object at 50 MB on the free plan.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export const createShareSchema = z.object({
  expiryMinutes: z.union([z.literal(10), z.literal(60), z.literal(1440)]),
  maxDownloads: z.union([z.literal(1), z.literal(3), z.literal(10)]),
  password: z.string().min(1).max(128).optional(),
  files: z.array(z.object({
    originalName: z.string().min(1).max(255)
      .refine((name) => !/[\\/\u0000-\u001f\u007f]/.test(name) && name !== "." && name !== "..", "Must be a filename, not a path"),
    sizeBytes: z.number().int().min(0).max(MAX_FILE_BYTES),
    mimeType: z.string().min(1).max(255).optional(),
  }).strict()).min(1).max(10),
}).strict().superRefine((value, context) => {
  const total = value.files.reduce((sum, file) => sum + file.sizeBytes, 0);
  if (total > MAX_TOTAL_BYTES) {
    context.addIssue({ code: "custom", path: ["files"], message: "Combined file size must not exceed 100 MB" });
  }
});

export type CreateShareInput = z.infer<typeof createShareSchema>;
