import { ApiError } from "./errors";
import { saveBlob } from "./saveBlob";
import type { VaultApi, VaultFile } from "./types";

// In-browser stand-in for the backend, enabled with VITE_USE_MOCKS=true.
// State lives in localStorage so a share link opened in another tab still works.
// Mock only: passwords are kept in plain text here, never in the real API.

interface MockShare {
  password?: string;
  expiryMinutes: number;
  maxDownloads: number;
  used: number;
  expiresAt?: number;
  files: VaultFile[];
  managementToken: string;
  shareToken?: string;
  failedAttempts: number;
  lockedUntil?: number;
}

const KEY = "vault-zero-mock-db";
const UPLOAD_BYTES_PER_SECOND = 6 * 1024 * 1024;

const read = (): Record<string, MockShare> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    return {};
  }
};
const write = (db: Record<string, MockShare>) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    // Storage blocked: mocks still work within this tab's session.
  }
};

const randomToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const gone = () => new ApiError(404, "VAULT_GONE", "Share not found");

function findActive(db: Record<string, MockShare>, shareToken: string): [string, MockShare] {
  const entry = Object.entries(db).find(([, s]) => s.shareToken === shareToken);
  if (!entry) throw gone();
  const [, share] = entry;
  if (!share.expiresAt || share.expiresAt <= Date.now() || share.used >= share.maxDownloads) throw gone();
  return entry;
}

const GRANT_MS = 15 * 60_000;
const accessTokens = new Map<string, { shareToken: string; expires: number }>();
const grantFor = (shareToken: string, accessToken?: string) => {
  const grant = accessToken ? accessTokens.get(accessToken) : undefined;
  return grant && grant.shareToken === shareToken && grant.expires > Date.now() ? grant : undefined;
};

export const mockApi: VaultApi = {
  async createShare(input) {
    await wait(350);
    const db = read();
    const id = crypto.randomUUID();
    const managementToken = randomToken();
    const files = input.files.map((f) => ({ id: crypto.randomUUID(), originalName: f.originalName, sizeBytes: f.sizeBytes, mimeType: f.mimeType ?? null }));
    db[id] = { password: input.password, expiryMinutes: input.expiryMinutes, maxDownloads: input.maxDownloads, used: 0, files, managementToken, failedAttempts: 0 };
    write(db);
    return {
      id,
      status: "PENDING_UPLOAD",
      managementToken,
      files: files.map((f) => ({ ...f, uploadToken: randomToken(), uploadUrl: `/api/v1/shares/${id}/files/${f.id}` })),
    };
  },

  uploadFile(file, _target, onProgress, signal) {
    return new Promise((resolve, reject) => {
      let loaded = 0;
      const step = 80;
      const timer = setInterval(() => {
        loaded = Math.min(file.size, loaded + (UPLOAD_BYTES_PER_SECOND * step) / 1000);
        onProgress(loaded);
        if (loaded >= file.size) {
          clearInterval(timer);
          resolve();
        }
      }, step);
      signal.addEventListener("abort", () => {
        clearInterval(timer);
        reject(new ApiError(0, "ABORTED", "Aborted"));
      }, { once: true });
    });
  },

  async completeShare(id, managementToken) {
    await wait(400);
    const db = read();
    const share = db[id];
    if (!share || share.managementToken !== managementToken || share.shareToken) throw new ApiError(404, undefined, "Share cannot be completed");
    share.shareToken = randomToken();
    share.expiresAt = Date.now() + share.expiryMinutes * 60_000;
    write(db);
    return { status: "ACTIVE", shareToken: share.shareToken, expiresAt: new Date(share.expiresAt).toISOString() };
  },

  async getVault(shareToken, accessToken) {
    await wait(300);
    const [, share] = findActive(read(), shareToken);
    if (share.password && !grantFor(shareToken, accessToken)) return { passwordRequired: true };
    return {
      passwordRequired: false,
      expiresAt: new Date(share.expiresAt!).toISOString(),
      downloadsRemaining: share.maxDownloads - share.used,
      files: share.files,
    };
  },

  async unlock(shareToken, password) {
    await wait(500);
    const db = read();
    const [, share] = findActive(db, shareToken);
    if (share.lockedUntil && share.lockedUntil > Date.now()) {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests", Math.ceil((share.lockedUntil - Date.now()) / 1000));
    }
    if (share.password !== password) {
      share.failedAttempts++;
      if (share.failedAttempts >= 5) {
        share.failedAttempts = 0;
        share.lockedUntil = Date.now() + 30_000;
        write(db);
        throw new ApiError(429, "RATE_LIMITED", "Too many requests", 30);
      }
      write(db);
      throw new ApiError(401, "WRONG_PASSWORD", "Incorrect password");
    }
    share.failedAttempts = 0;
    write(db);
    const accessToken = randomToken();
    const expires = Math.min(Date.now() + GRANT_MS, share.expiresAt!);
    accessTokens.set(accessToken, { shareToken, expires });
    return { accessToken, expiresAt: new Date(expires).toISOString() };
  },

  async downloadFile(shareToken, file, accessToken) {
    await wait(450);
    const db = read();
    const [, share] = findActive(db, shareToken);
    if (share.password && !grantFor(shareToken, accessToken)) throw new ApiError(401, "ACCESS_EXPIRED", "Receiver authorization required");
    const stored = share.files.find((f) => f.id === file.id);
    if (!stored) throw new ApiError(404, undefined, "File unavailable");
    share.used++;
    write(db);
    saveBlob(
      new Blob([`Mock download of ${stored.originalName} (${stored.sizeBytes} bytes).
The real file streams from the backend.
`], { type: "text/plain" }),
      `${stored.originalName}.mock.txt`,
    );
  },
};
