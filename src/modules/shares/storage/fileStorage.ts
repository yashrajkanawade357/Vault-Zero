import { constants, createReadStream, createWriteStream } from "node:fs";
import { lstat, mkdir, open, realpath, readdir, rename, unlink } from "node:fs/promises";
import { basename, isAbsolute, join, relative, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { pipeline } from "node:stream/promises";
import type { Readable, Transform } from "node:stream";

export interface FileStorage {
  writeTemporary(storageKey: string, source: Readable, transform?: Transform, signal?: AbortSignal): Promise<{ temporaryPath: string }>;
  finalize(storageKey: string, temporaryPath: string): Promise<void>;
  openRead(storageKey: string): Promise<Readable>;
  removeTemporary(temporaryPath: string): Promise<void>;
  remove(storageKey: string): Promise<void>;
  removeArtifacts(storageKey: string): Promise<number>;
  cleanupOrphanedObjects(knownStorageKeys: ReadonlySet<string>, olderThan: Date): Promise<number>;
}

const validStorageKey = (key: string): boolean => /^[0-9a-f-]{36}$/i.test(key);
const temporaryName = /^\.([0-9a-f-]{36})\.([0-9a-f]{24})\.part$/i;

const isMissing = (error: unknown): boolean =>
  typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";

export class LocalFileStorage implements FileStorage {
  private readonly root: string;

  constructor(directory: string) {
    this.root = resolve(directory);
  }

  private async ensureRoot(): Promise<void> {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Private storage root is unsafe");
  }

  private finalPath(key: string): string {
    if (!validStorageKey(key)) throw new Error("Invalid internal storage key");
    return join(this.root, key);
  }

  private assertInsideRoot(path: string): string {
    const resolvedPath = resolve(path);
    const relativePath = relative(this.root, resolvedPath);
    if (relativePath === "" || relativePath.startsWith("..") || isAbsolute(relativePath)) {
      throw new Error("Storage path is outside the private storage directory");
    }
    return resolvedPath;
  }

  private async unlinkOneFile(path: string): Promise<number> {
    try {
      const info = await lstat(path);
      if (info.isDirectory()) throw new Error("Refusing to remove a storage directory");
      // unlink removes a symlink itself; it never follows the link to its target.
      await unlink(path);
      return 1;
    } catch (error: unknown) {
      if (isMissing(error)) return 0;
      throw error;
    }
  }

  async writeTemporary(storageKey: string, source: Readable, transform?: Transform, signal?: AbortSignal): Promise<{ temporaryPath: string }> {
    this.finalPath(storageKey);
    await this.ensureRoot();
    const temporaryPath = join(this.root, `.${storageKey}.${randomBytes(12).toString("hex")}.part`);
    try {
      if (transform) await pipeline(source, transform, createWriteStream(temporaryPath, { flags: "wx", mode: 0o600 }), { signal });
      else await pipeline(source, createWriteStream(temporaryPath, { flags: "wx", mode: 0o600 }), { signal });
    } catch (error: unknown) {
      await this.unlinkOneFile(temporaryPath).catch(() => undefined);
      throw error;
    }
    return { temporaryPath };
  }

  async finalize(storageKey: string, temporaryPath: string): Promise<void> {
    this.finalPath(storageKey);
    await this.ensureRoot();
    const safeTemporaryPath = this.assertInsideRoot(temporaryPath);
    if (!temporaryName.test(basename(safeTemporaryPath))) throw new Error("Invalid temporary storage name");
    const info = await lstat(safeTemporaryPath);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("Temporary storage object is unsafe");
    await rename(safeTemporaryPath, this.finalPath(storageKey));
  }

  async openRead(storageKey: string): Promise<Readable> {
    await this.ensureRoot();
    const path = this.finalPath(storageKey);
    const rootPath = await realpath(this.root);
    const pathInfo = await lstat(path);
    if (!pathInfo.isFile() || pathInfo.isSymbolicLink()) throw new Error("Stored file is unavailable");
    let handle;
    try {
      // O_NOFOLLOW where supported, plus fstat, keeps a replaced path from opening an external symlink.
      handle = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
      const openedInfo = await handle.stat();
      const openedPath = await realpath(path);
      const relativeOpenedPath = relative(rootPath, openedPath);
      if (!openedInfo.isFile() || relativeOpenedPath === ".." || relativeOpenedPath.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) || isAbsolute(relativeOpenedPath)) {
        throw new Error("Stored file is unavailable");
      }
      return handle.createReadStream({ autoClose: true });
    } catch {
      await handle?.close().catch(() => undefined);
      throw new Error("Stored file is unavailable");
    }
  }

  async removeTemporary(temporaryPath: string): Promise<void> {
    await this.ensureRoot();
    const safeTemporaryPath = this.assertInsideRoot(temporaryPath);
    if (!temporaryName.test(basename(safeTemporaryPath))) throw new Error("Invalid temporary storage name");
    await this.unlinkOneFile(safeTemporaryPath);
  }

  async remove(storageKey: string): Promise<void> {
    await this.ensureRoot();
    await this.unlinkOneFile(this.finalPath(storageKey));
  }

  async removeArtifacts(storageKey: string): Promise<number> {
    this.finalPath(storageKey);
    await this.ensureRoot();
    let removed = await this.unlinkOneFile(this.finalPath(storageKey));
    const entries = await readdir(this.root, { withFileTypes: true });
    for (const entry of entries) {
      const match = temporaryName.exec(entry.name);
      if (match?.[1].toLowerCase() === storageKey.toLowerCase() && (entry.isFile() || entry.isSymbolicLink())) {
        removed += await this.unlinkOneFile(join(this.root, entry.name));
      }
    }
    return removed;
  }

  async cleanupOrphanedObjects(knownStorageKeys: ReadonlySet<string>, olderThan: Date): Promise<number> {
    await this.ensureRoot();
    let removed = 0;
    const entries = await readdir(this.root, { withFileTypes: true });
    for (const entry of entries) {
      let key: string | undefined;
      let isCandidate = false;
      if (validStorageKey(entry.name) && (entry.isFile() || entry.isSymbolicLink())) {
        key = entry.name;
        isCandidate = true;
      } else {
        const match = temporaryName.exec(entry.name);
        if (match && (entry.isFile() || entry.isSymbolicLink())) {
          key = match[1];
          isCandidate = true;
        }
      }
      if (!isCandidate || !key || knownStorageKeys.has(key.toLowerCase())) continue;
      const path = join(this.root, entry.name);
      let info;
      try {
        info = await lstat(path);
      } catch (error: unknown) {
        if (isMissing(error)) continue;
        throw error;
      }
      if (info.mtime <= olderThan) removed += await this.unlinkOneFile(path);
    }
    return removed;
  }
}
