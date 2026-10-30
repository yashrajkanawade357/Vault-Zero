// Must match createShareSchema on the backend.
export const MAX_FILES = 10;
export const MAX_TOTAL_BYTES = 100 * 1024 * 1024;
// Supabase Storage caps one object at 50 MB on the free plan.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_PASSWORD_LENGTH = 128;

export const EXPIRY_OPTIONS = [
  { value: 10, label: "10 min" },
  { value: 60, label: "1 hour" },
  { value: 1440, label: "24 hours" },
] as const;

export const DOWNLOAD_OPTIONS = [
  { value: 1, label: "1 download" },
  { value: 3, label: "3 downloads" },
  { value: 10, label: "10 downloads" },
] as const;

export type ExpiryMinutes = (typeof EXPIRY_OPTIONS)[number]["value"];
export type MaxDownloads = (typeof DOWNLOAD_OPTIONS)[number]["value"];
