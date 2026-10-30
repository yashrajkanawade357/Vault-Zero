# Ephemeral Vault API

Backend for Ephemeral Vault, a temporary file-sharing service. The backend supports share creation, streamed uploads to private local storage, activation, recipient metadata access with password unlock, quota-limited file downloads, and a dedicated cleanup worker.

## Technologies

Node.js, Express, TypeScript, PostgreSQL, Prisma, Zod, Argon2id, Helmet, CORS, express-rate-limit, Vitest, and Supertest.

## Requirements and setup

Use Node.js 20 or newer, npm, and Docker with Docker Compose for local PostgreSQL.

```powershell
npm install
Copy-Item .env.example .env
docker compose up -d postgres
npm run db:generate
npm run db:migrate
npm run dev
```

Configure `DATABASE_URL`, `FRONTEND_ORIGIN`, and `STORAGE_DIR` in `.env` if needed. `.env` and the private `.vault-storage/` directory are ignored by Git. Do not commit credentials or uploaded files. Run `npm run build` then `npm start` for a production build.

## API

All endpoints use `/api/v1`.

### Create a pending share

`POST /shares` accepts JSON with expiry in minutes (`10`, `60`, or `1440`), download limit (`1`, `3`, or `10`), one to ten file descriptions, and an optional password (1–128 characters). Each description has `originalName`, declared `sizeBytes`, and optional `mimeType`. Combined declared size cannot exceed 100 MiB.

```json
{
  "expiryMinutes": 60,
  "maxDownloads": 3,
  "password": "optional secret",
  "files": [{ "originalName": "report.pdf", "sizeBytes": 12345, "mimeType": "application/pdf" }]
}
```

The `201` response contains the share ID, one-time `managementToken`, and a one-time `uploadToken` and upload URL for each file. Keep these tokens in the client; only their SHA-256 hashes are stored. Passwords are stored as Argon2id hashes.

### Upload a file

`PUT /shares/:id/files/:fileId` accepts a raw `application/octet-stream` body. Send the file's upload token as `Authorization: Bearer <uploadToken>`. The endpoint streams to a temporary file, checks the actual byte count against the declared size, then atomically renames the file to its opaque storage key. Upload tokens cannot be replayed.

### Complete and activate

`POST /shares/:id/complete` requires `Authorization: Bearer <managementToken>`. It returns `409` until all files are stored. On successful activation the response includes the share token once and the expiry timestamp. Expiry starts at activation, and the management and upload token hashes are removed.

Share creation is limited to 10 requests per IP per 15 minutes, uploads and downloads to 120, and completion attempts to 20. These limits use the process-local memory store and reset when the server restarts.

### Recipient metadata and password unlock

`GET /shares/:token` accepts the raw 43-character share token in the URL. For an active unprotected share it returns the expiry, `downloadsRemaining`, and each file's `id`, name, size, and MIME type. The file `id` is what the download route takes. A protected share returns only `{ "passwordRequired": true }` until the recipient unlocks it. An authorized request must include `Authorization: Bearer <accessToken>`.

`POST /shares/:token/unlock` accepts `{ "password": "..." }`. A correct password returns a one-time receiver access token. Only its SHA-256 hash is stored. The grant is associated with that share and expires within 15 minutes, capped by the share's remaining lifetime. Unlock attempts are limited to 5 per IP per 15 minutes. Recipient responses use `Cache-Control: no-store`.

### File download

`GET /shares/:token/files/:fileId/download` streams one stored file as an attachment. Password-protected shares require the receiver bearer token. Range requests receive `416`; full-file transfers use `application/octet-stream`, `nosniff`, and `Cache-Control: no-store`.

A download slot is claimed after share and file checks pass and the private file stream opens, immediately before the server sends response headers. The database atomically increments `downloadsUsed` only when the share is still active, unexpired, and below quota; the last slot also changes status to `EXHAUSTED`. Validation failures and missing files consume no slot. Once headers are sent, an interrupted stream is terminated and its slot is not refunded because transfer initiation has occurred.

### Expiry and cleanup worker

Run the cleanup worker as a separate process alongside the API:

```powershell
npm run worker:cleanup
```

For production, build the project and run `npm run worker:cleanup:prod` as a separate service/process. It runs one cleanup cycle immediately at startup and then uses `CLEANUP_INTERVAL_MS` (default `300000`, five minutes). `PENDING_UPLOAD_TTL_MS` (default `3600000`) controls abandoned pending shares and stale storage artifacts; `CLEANUP_BATCH_SIZE` (default `50`) controls the maximum claimed shares per cycle.

The worker expires active shares, removes expired and exhausted shares, and reclaims abandoned pending uploads and interrupted deletions. Database row locks with `SKIP LOCKED` and expiring claim tokens prevent multiple workers from deleting the same share. Failed deletions stay in `DELETING` and are retried with exponential backoff. Each download holds a database lease while its stream is active; cleanup skips shares with unexpired download leases. Active uploads heartbeat their file record and are excluded from cleanup. Storage removal only accepts opaque storage keys and removes files under the configured private storage root.

Worker logs include cycle counts and error types, without credentials or storage paths. The process handles `SIGINT` and `SIGTERM` by stopping its timer and waiting for the active cycle to finish.

### Phase 1 endpoints

- `GET /api/v1/health` returns service status and an ISO timestamp without requiring PostgreSQL.
- `GET /api/v1/ready` checks PostgreSQL and returns HTTP 200 when reachable.

## Database migrations

For local development, run `docker compose up -d postgres`, then `npm run db:generate` and `npm run db:migrate`. The migrations preserve the earlier schema, add pending upload and activation fields, receiver access grants, download leases, and cleanup claims. Use `npx prisma migrate deploy` to apply committed migrations in deployment environments.

## Checks

```sh
npm run typecheck
npm test
npm run build
```
