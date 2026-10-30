import type { ExpiryMinutes, MaxDownloads } from "./limits";

// Shapes follow the backend (`/api/v1`). Fields marked "S3" arrive once
// uploads switch to presigned PUT URLs.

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

export interface VaultFile {
  id: string;
  originalName: string;
  sizeBytes: number;
  mimeType?: string | null;
}

/** `GET /shares/:token`: a locked share reveals nothing but `passwordRequired`. */
export type VaultView =
  | { passwordRequired: true }
  | { passwordRequired: false; expiresAt: string; downloadsRemaining: number; files: VaultFile[] };

/** `POST /shares/:token/unlock`: a receiver grant, valid for up to 15 minutes. */
export interface UnlockGrant {
  accessToken: string;
  expiresAt: string;
}

/** What the open-vault screen works from: the view plus the grant, if the share has a password. */
export interface VaultSession {
  accessToken?: string;
  expiresAt: string;
  downloadsRemaining: number;
  files: VaultFile[];
}

export interface VaultApi {
  createShare(input: CreateShareInput): Promise<CreateShareResponse>;
  uploadFile(file: File, target: UploadTarget, onProgress: (loaded: number) => void, signal: AbortSignal): Promise<void>;
  completeShare(id: string, managementToken: string): Promise<CompleteShareResponse>;
  getVault(shareToken: string, accessToken?: string): Promise<VaultView>;
  unlock(shareToken: string, password: string): Promise<UnlockGrant>;
  /** Streams one file and saves it. Every file counts as one download. */
  downloadFile(shareToken: string, file: Pick<VaultFile, "id" | "originalName">, accessToken?: string): Promise<void>;
}
