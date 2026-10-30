# Vault-Zero web

React 19 + Vite + TypeScript frontend for Vault-Zero: the landing page (`/`), the sender upload portal (`/send`) and the receiver vault (`/vault/:shareToken`).

Tailwind CSS v4, TanStack Query, React Router 7, Motion and Lucide icons.

The neo-brutalism look (black borders, hard shadows, pastel palette) and the Button, Input, ToggleSwitch, ProgressBar, Card, Dialog and Snackbar recipes are adapted from [Neo-Brutalism UI Library](https://github.com/marieooq/neo-brutalism-ui-library) by marieooq (MIT). The shared recipes live in `src/components/nb.ts` and the palette in `src/index.css`.

## Run it

```sh
npm install
npm run dev        # built-in mock API, no backend needed
npm run dev:real   # real backend on http://localhost:3000 via the Vite proxy
npm run build      # production build into dist/ (mocks off)
```

`VITE_USE_MOCKS=true` (set in `.env.development`) swaps the HTTP client for an in-browser mock in `src/lib/mockApi.ts`. Mock shares live in localStorage, so a share link opened in another tab still works. A "Mock API" badge shows in the header while mocks are on.

## Routes

| Path | Page |
| --- | --- |
| `/` | Landing page: hero with a live demo vault, how it works, rules, what is never kept |
| `/send` | Sender portal: pick files, set expiry, download limit and password, then get the link |
| `/vault/:token` | Receiver vault: password lock screen, countdown, file downloads |
| `*` | Gone page for expired or unknown links |

## API

The client in `src/lib/api.ts` calls relative `/api/v1` paths, matching `backend/`:

1. `POST /shares` with `expiryMinutes`, `maxDownloads`, optional `password` and `files[]`.
2. `PUT` each file to its `uploadUrl` with live progress. It sends `Authorization: Bearer uploadToken` for local-disk uploads, or, on Vercel, the signed `headers` for a direct upload to Supabase Storage.
3. `POST /shares/:id/complete` with the `managementToken` to get the `shareToken`.
4. The receiver opens `/vault/:shareToken`, which calls `GET /shares/:token`. A locked share answers only `{ passwordRequired: true }`.
5. `POST /shares/:token/unlock` with the password returns an `accessToken` valid for up to 15 minutes. The page then calls `GET /shares/:token` again with it to get the file list and `downloadsRemaining`.
6. `GET /shares/:token/files/:fileId/download` counts one download. With local storage it streams the file, which the page saves as a blob. On Vercel it returns a 60-second signed Supabase URL, which the page opens. Every file counts as one download.

Errors are read from `{ error: { status, code?, message } }`. `src/lib/errors.ts` switches on `code` first, then falls back to the HTTP status.

In production, nginx (`nginx.conf`, used by the `Dockerfile`) serves `dist/` and proxies `/api` to the API container, so the frontend and API share one origin.

## Layout

```
src/
  lib/            api client, mock API, types, limits, formatting, error messages
  components/     nb recipes, Button, Segmented, PasswordInput, ToggleSwitch, ProgressBar, Alert
  features/landing LandingPage: hero, how it works, rules, zero-trust promises, call to action
  features/upload Dropzone, FileList, UploadProgress, ShareLink, UploadPage
  features/vault  LockScreen, UnlockedView, CountdownRing, Gone, VaultPage
```
