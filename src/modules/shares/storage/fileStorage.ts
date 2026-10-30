import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { once } from "node:events";
import type { Readable, Transform } from "node:stream";

export interface FileStorage {
  writeTemporary(storageKey: string, source: Readable, transform?: Transform): Promise<{ temporaryPath: string }>;
  finalize(storageKey: string, temporaryPath: string): Promise<void>;
  openRead(storageKey: string): Promise<Readable>;
  removeTemporary(temporaryPath: string): Promise<void>;
  remove(storageKey: string): Promise<void>;
}

const validStorageKey = (key: string): boolean => /^[0-9a-f-]{36}$/i.test(key);

export class LocalFileStorage implements FileStorage {
  private readonly root: string;

  constructor(directory: string) {
    this.root = resolve(directory);
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
  }

  private finalPath(key: string): string {
    if (!validStorageKey(key)) throw new Error("Invalid internal storage key");
    return join(this.root, key);
  }

  async writeTemporary(storageKey: string, source: Readable, transform?: Transform): Promise<{ temporaryPath: string }> {
    this.finalPath(storageKey);
    await this.ensureRoot();
    const temporaryPath = join(this.root, `.${storageKey}.${randomBytes(12).toString("hex")}.part`);
    try {
      if (transform) await pipeline(source, transform, createWriteStream(temporaryPath, { flags: "wx", mode: 0o600 }));
      else await pipeline(source, createWriteStream(temporaryPath, { flags: "wx", mode: 0o600 }));
    } catch (error: unknown) {
      await rm(temporaryPath, { force: true }).catch(() => undefined);
      throw error;
    }
    return { temporaryPath };
  }

  async finalize(storageKey: string, temporaryPath: string): Promise<void> {
    this.finalPath(storageKey);
    const relativePath = relative(this.root, resolve(temporaryPath));
    if (relativePath.startsWith("..") || isAbsolute(relativePath)) {
      throw new Error("Temporary file is outside the private storage directory");
    }
    await rename(temporaryPath, this.finalPath(storageKey));
  }

  async openRead(storageKey: string): Promise<Readable> {
    const source = createReadStream(this.finalPath(storageKey));
    try {
      // Wait for open so missing or unreadable files fail before a download slot is claimed.
      await once(source, "open");
      return source;
    } catch {
      source.destroy();
      throw new Error("Stored file is unavailable");
    }
  }

  async removeTemporary(temporaryPath: string): Promise<void> {
    await rm(temporaryPath, { force: true });
  }

  async remove(storageKey: string): Promise<void> {
    await rm(this.finalPath(storageKey), { force: true });
  }
}
