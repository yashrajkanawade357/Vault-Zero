import { ApiError, errorFromBody } from "./errors";
import { mockApi } from "./mockApi";
import type { UploadTarget, VaultApi } from "./types";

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
  getVault: (token) => request(`/vault/${encodeURIComponent(token)}`),
  unlock: (token, password) =>
    request(`/vault/${encodeURIComponent(token)}/unlock`, { method: "POST", body: JSON.stringify(password ? { password } : {}) }),
  download: (token, accessToken) =>
    request(`/vault/${encodeURIComponent(token)}/download`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } }),
};

export const api: VaultApi = USE_MOCKS ? mockApi : httpApi;

/** Starts each presigned download in turn; browsers block several started in the same tick. */
export function startDownloads(files: { originalName: string; downloadUrl: string }[]): Promise<void> {
  return files.reduce<Promise<void>>(
    (chain, file, index) =>
      chain.then(
        () =>
          new Promise((resolve) => {
            const link = document.createElement("a");
            link.href = file.downloadUrl;
            link.download = file.originalName;
            link.rel = "noopener";
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(resolve, index === files.length - 1 ? 0 : 600);
          }),
      ),
    Promise.resolve(),
  );
}
