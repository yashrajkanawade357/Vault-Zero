import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FileStorage } from "./fileStorage";

/**
 * Object storage where the browser talks to the bucket directly through signed URLs.
 * Used on serverless hosts (Vercel), which have no persistent disk and cap request bodies at 4.5 MB.
 */
export interface DirectStorage {
  createUploadTarget(storageKey: string, contentType: string): Promise<{ uploadUrl: string; headers: Record<string, string> }>;
  /** Size of the stored object, or null when nothing was uploaded under that key. */
  sizeOf(storageKey: string): Promise<number | null>;
  createDownloadUrl(storageKey: string, filename: string, expiresInSeconds: number): Promise<string>;
}

const validStorageKey = (key: string): boolean => /^[0-9a-f-]{36}$/i.test(key);
const keyOrThrow = (key: string): string => {
  if (!validStorageKey(key)) throw new Error("Invalid internal storage key");
  return key;
};

export const SUPABASE_MAX_FILE_BYTES = 50 * 1024 * 1024;

export class SupabaseStorage implements FileStorage, DirectStorage {
  private readonly client: SupabaseClient;
  private bucketReady: Promise<void> | undefined;

  constructor(url: string, serviceRoleKey: string, private readonly bucket: string) {
    this.client = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  /** Creates the private bucket on first use, so setup needs no clicks in the Supabase dashboard. */
  private ensureBucket(): Promise<void> {
    this.bucketReady ??= (async () => {
      const existing = await this.client.storage.getBucket(this.bucket);
      if (existing.data) return;
      const created = await this.client.storage.createBucket(this.bucket, { public: false, fileSizeLimit: SUPABASE_MAX_FILE_BYTES });
      if (created.error && !/already exists/i.test(created.error.message)) throw created.error;
    })().catch((error: unknown) => {
      this.bucketReady = undefined;
      throw error;
    });
    return this.bucketReady;
  }

  private files() {
    return this.client.storage.from(this.bucket);
  }

  async createUploadTarget(storageKey: string, contentType: string) {
    await this.ensureBucket();
    const { data, error } = await this.files().createSignedUploadUrl(keyOrThrow(storageKey));
    if (error || !data) throw new Error("Could not create an upload URL");
    return { uploadUrl: data.signedUrl, headers: { "Content-Type": contentType, "x-upsert": "false" } };
  }

  async sizeOf(storageKey: string): Promise<number | null> {
    await this.ensureBucket();
    const { data, error } = await this.files().info(keyOrThrow(storageKey));
    if (error || !data) return null;
    return typeof data.size === "number" ? data.size : null;
  }

  async createDownloadUrl(storageKey: string, filename: string, expiresInSeconds: number): Promise<string> {
    const { data, error } = await this.files().createSignedUrl(keyOrThrow(storageKey), expiresInSeconds, { download: filename });
    if (error || !data) throw new Error("Stored file is unavailable");
    return data.signedUrl;
  }

  async remove(storageKey: string): Promise<void> {
    await this.removeArtifacts(storageKey);
  }

  async removeArtifacts(storageKey: string): Promise<number> {
    const { data, error } = await this.files().remove([keyOrThrow(storageKey)]);
    if (error) throw error;
    return data.length;
  }

  async cleanupOrphanedObjects(): Promise<number> {
    // Files are deleted through their share records; uploads that never completed are removed with their pending share.
    return 0;
  }

  writeTemporary(): never {
    throw new Error("Supabase storage receives uploads directly from the browser");
  }

  finalize(): never {
    throw new Error("Supabase storage receives uploads directly from the browser");
  }

  openRead(): never {
    throw new Error("Supabase storage serves downloads through signed URLs");
  }

  async removeTemporary(): Promise<void> {
    // No temporary files exist in direct-upload mode.
  }
}
