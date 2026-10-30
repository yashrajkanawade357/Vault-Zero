import { ApiError, errorFromBody } from "./errors";
import { mockApi } from "./mockApi";
import { saveBlob } from "./saveBlob";
import type { UploadTarget, VaultApi, VaultFile, VaultSession, VaultView } from "./types";

const BASE = "/api/v1";

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(BASE + path, {
      ...init,
      headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Network error");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) throw errorFromBody(res.status, body, res.headers.get("retry-after"));
  return body as T;
}

function uploadWithProgress(file: File, target: UploadTarget, onProgress: (loaded: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new ApiError(0, "ABORTED", "Aborted"));
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", target.uploadUrl);
    const headers: Record<string, string> = { "Content-Type": "application/octet-stream", ...target.headers };
    if (target.uploadToken) headers.Authorization = `Bearer ${target.uploadToken}`;
    for (const [name, value] of Object.entries(headers)) {
      // Browsers set Content-Length themselves and refuse to let scripts set it.
      if (name.toLowerCase() !== "content-length") xhr.setRequestHeader(name, value);
    }
    xhr.upload.onprogress = (event) => onProgress(event.loaded);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(file.size);
        resolve();
        return;
      }
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // S3 answers with XML; the status code is enough.
      }
      reject(errorFromBody(xhr.status, body, xhr.getResponseHeader("retry-after")));
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK", "Network error"));
    xhr.onabort = () => reject(new ApiError(0, "ABORTED", "Aborted"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

const httpApi: VaultApi = {
  createShare: (input) => request("/shares", { method: "POST", body: JSON.stringify(input) }),
  uploadFile: uploadWithProgress,
  completeShare: (id, managementToken) =>
    request(`/shares/${id}/complete`, { method: "POST", headers: { Authorization: `Bearer ${managementToken}` } }),
  getVault: (token, accessToken) =>
    request(`/shares/${encodeURIComponent(token)}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {} }),
  unlock: (token, password) =>
    request(`/shares/${encodeURIComponent(token)}/unlock`, { method: "POST", body: JSON.stringify({ password }) }),
  async downloadFile(token, file, accessToken) {
    let res: Response;
    try {
      res = await fetch(`${BASE}/shares/${encodeURIComponent(token)}/files/${file.id}/download`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
    } catch {
      throw new ApiError(0, "NETWORK", "Network error");
    }
    if (!res.ok) throw errorFromBody(res.status, await res.json().catch(() => null), res.headers.get("retry-after"));
    // Object storage mode answers with a short-lived signed URL; local storage streams the file itself.
    if (res.headers.get("content-type")?.includes("application/json")) {
      const { url } = (await res.json()) as { url: string };
      openSignedDownload(url);
      return;
    }
    saveBlob(await res.blob(), file.originalName);
  },
};

export const api: VaultApi = USE_MOCKS ? mockApi : httpApi;

/** The signed URL already says "attachment", so following it saves the file without leaving the page. */
function openSignedDownload(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function toSession(view: Extract<VaultView, { passwordRequired: false }>, accessToken?: string): VaultSession {
  return { accessToken, expiresAt: view.expiresAt, downloadsRemaining: view.downloadsRemaining, files: view.files };
}

/** Unlocks a password-protected share, then reads its file list with the new grant. */
export async function openVault(token: string, password: string): Promise<VaultSession> {
  const grant = await api.unlock(token, password);
  const view = await api.getVault(token, grant.accessToken);
  if (view.passwordRequired) throw new ApiError(401, undefined, "Incorrect password");
  return toSession(view, grant.accessToken);
}

/** Downloads files one after another, pausing so browsers allow several saves. Stops at the first failure. */
export async function downloadFiles(
  token: string,
  files: Pick<VaultFile, "id" | "originalName">[],
  accessToken: string | undefined,
  onEach: (done: number) => void,
) {
  for (const [index, file] of files.entries()) {
    await api.downloadFile(token, file, accessToken);
    onEach(index + 1);
    if (index < files.length - 1) await new Promise((r) => setTimeout(r, 400));
  }
}
