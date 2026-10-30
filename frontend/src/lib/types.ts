import type { ExpiryMinutes, MaxDownloads } from "./limits";

// Shapes follow the backend branch (`/api/v1`). Fields marked "S3" arrive once
// uploads switch to presigned PUT URLs; fields marked "to do" are the receiver
// endpoints Ayush has not built yet.

export interface CreateShareInput {
  expiryMinutes: ExpiryMinutes;
  maxDownloads: MaxDownloads;
  password?: string;
  files: { originalName: string; sizeBytes: number; mimeType?: string }[];
}

export interface UploadTarget {
  id: string;
  originalName: string;
  sizeBytes: number;
  uploadUrl: string;
  /** Local-disk uploads: sent as `Authorization: Bearer`. */
  uploadToken?: string;
  /** S3: headers the presigned PUT was signed with. */
  headers?: Record<string, string>;
}

export interface CreateShareResponse {
  id: string;
  status: string;
  managementToken: string;
  files: UploadTarget[];
}

export interface CompleteShareResponse {
  status: "ACTIVE";
  shareToken: string;
  expiresAt: string;
}

export interface VaultStatus {
  requiresPassword: boolean;
}

export interface VaultFile {
  id: string;
  originalName: string;
  sizeBytes: number;
  mimeType?: string | null;
}

export interface UnlockResponse {
  accessToken: string;
  expiresAt: string;
  downloadsRemaining: number;
  files: VaultFile[];
}

export interface DownloadResponse {
  downloadsRemaining: number;
  files: { id: string; originalName: string; downloadUrl: string }[];
}

export interface VaultApi {
  createShare(input: CreateShareInput): Promise<CreateShareResponse>;
  uploadFile(file: File, target: UploadTarget, onProgress: (loaded: number) => void, signal: AbortSignal): Promise<void>;
  completeShare(id: string, managementToken: string): Promise<CompleteShareResponse>;
  getVault(shareToken: string): Promise<VaultStatus>;
  unlock(shareToken: string, password?: string): Promise<UnlockResponse>;
  download(shareToken: string, accessToken: string): Promise<DownloadResponse>;
}
