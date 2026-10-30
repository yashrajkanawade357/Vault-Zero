export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;

/** The backend sends `{ error: { status, code?, message } }`. */
export function errorFromBody(status: number, body: unknown, retryAfterHeader: string | null): ApiError {
  const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
  const retry = Number(retryAfterHeader);
  return new ApiError(status, err?.code, err?.message ?? `Request failed (${status})`, Number.isFinite(retry) && retry > 0 ? retry : undefined);
}

export function isGone(error: unknown): boolean {
  return isApiError(error) && (error.code === "VAULT_GONE" || error.status === 404 || error.status === 410);
}

/** Switch on `code` first, then HTTP status until the backend sends codes everywhere. */
export function messageFor(error: unknown): string {
  if (!isApiError(error)) return "Something went wrong. Try again.";
  switch (error.code) {
    case "ABORTED":
      return "Upload cancelled. Nothing was shared.";
    case "NETWORK":
      return "Can't reach the server. Check your connection and try again.";
    case "VAULT_GONE":
      return "This link has expired or doesn't exist.";
    case "WRONG_PASSWORD":
      return "That password isn't right.";
    case "RATE_LIMITED":
      return tooMany(error.retryAfter);
    case "UPLOAD_MISMATCH":
      return "A file didn't arrive complete. Try the upload again.";
  }
  switch (error.status) {
    case 400:
      return error.message;
    case 401:
      return "That password isn't right.";
    case 404:
    case 410:
      return "This link has expired or doesn't exist.";
    case 409:
      return "The upload got out of step with the server. Start it again.";
    case 413:
      return "A file is bigger than it said it was. Remove it and add it again.";
    case 415:
      return "The server rejected the file format of the upload request.";
    case 422:
      return "A file didn't arrive complete. Try the upload again.";
    case 429:
      return tooMany(error.retryAfter);
    default:
      return "The server had a problem. Try again in a moment.";
  }
}

function tooMany(retryAfter?: number): string {
  return retryAfter ? `Too many attempts. Try again in ${retryAfter}s.` : "Too many attempts. Wait a little and try again.";
}
