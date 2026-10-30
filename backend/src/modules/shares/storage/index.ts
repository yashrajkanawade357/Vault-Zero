import { env } from "../../../config/env";
import { LocalFileStorage, type FileStorage } from "./fileStorage";
import { SupabaseStorage, type DirectStorage } from "./supabaseStorage";

/** Picks the storage backend from STORAGE_DRIVER. Only object storage offers direct browser transfers. */
export function createStorage(): { storage: FileStorage; direct?: DirectStorage } {
  if (env.STORAGE_DRIVER === "supabase") {
    const supabase = new SupabaseStorage(env.SUPABASE_URL as string, env.SUPABASE_SERVICE_ROLE_KEY as string, env.SUPABASE_BUCKET);
    return { storage: supabase, direct: supabase };
  }
  return { storage: new LocalFileStorage(env.STORAGE_DIR) };
}

export const { storage, direct } = createStorage();
