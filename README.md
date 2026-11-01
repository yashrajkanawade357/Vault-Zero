# Vault-Zero

![Vault-Zero: send files that burn after reading](frontend/public/og-image.png)

AWS Team 2 Project. Send files through a password-protected, self-destructing link. Every vault has an expiry time and a download limit, and nothing is kept after either runs out.

**Live site:** https://vault-zero-green.vercel.app
**API health:** https://vault-zero-api.vercel.app/api/v1/ready

## How it works

1. The sender picks up to 10 files (50 MB each, 100 MB total), an expiry (10 min, 1 hour or 24 hours), a download limit (1, 3 or 10) and an optional password.
2. Files upload straight from the browser to private storage, and the sender gets a share link.
3. The receiver opens the link, enters the password, and downloads. Every file downloaded counts as one download.
4. When the timer runs out or the last download is used, the link stops working and the files are deleted.

## Team

| Member | Role | Owns |
| --- | --- | --- |
| Yashraj | Frontend, UI/UX and animations | [`frontend/`](frontend) |
| Ayush | Backend and security | [`backend/`](backend) |
| Vaibhav | Deployment and database | Vercel projects, Supabase database and storage |

## Tech

| Part | Stack |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, TanStack Query, React Router 7, Motion. Neo-brutalism style adapted from [Neo-Brutalism UI Library](https://github.com/marieooq/neo-brutalism-ui-library) (MIT) |
| Backend | Node.js, Express 5, TypeScript, Prisma, Zod, Argon2id, Helmet, express-rate-limit, Vitest |
| Database | PostgreSQL on Supabase |
| File storage | Supabase Storage (private bucket, signed upload and download links) |
| Hosting | Vercel: one project for the frontend, one for the API, plus a daily cleanup cron |

## Run it locally

### Frontend only

```sh
cd frontend
npm install
npm run dev
```

Opens at http://localhost:5173 with a built-in mock API, so the whole flow works without the backend.

### Frontend and backend together

You need Node 20+ and a PostgreSQL database (`docker compose up -d postgres` inside `backend/` starts one).

```sh
# terminal 1: API on http://localhost:3000
cd backend
npm install
cp .env.example .env
npm run db:generate
npx prisma migrate deploy
npm run dev

# terminal 2: frontend on http://localhost:5173, /api proxied to the API
cd frontend
npm run dev:real
```

Locally, files are stored on disk (`STORAGE_DRIVER=local`). On Vercel they go to Supabase Storage.

### Tests

```sh
cd backend
npm test                                   # unit and route tests
RUN_DB_INTEGRATION_TESTS=1 npm test        # also runs the end-to-end test against your PostgreSQL
```

## Deploy

- **Vercel + Supabase (free):** frontend and API on Vercel, database and files on Supabase. Step by step in [DEPLOY.md](DEPLOY.md).
- **Docker:** `docker compose up -d --build` at the repo root runs the full stack on one server. Also in [DEPLOY.md](DEPLOY.md).

Pushes to `main` deploy to production automatically.

## Team workflow

- Yashraj works on `frontend`, Ayush on `backend`, Vaibhav on deployment and the database.
- Nothing is pushed straight to `main`. Open a pull request and have another team member review it first.
- Never force-push a shared branch.
- Never commit keys or passwords. Secrets live only in Vercel's Environment Variables and in local `.env` files, which Git ignores.

## Status

- Live on Vercel, connected to Supabase.
- Upload, share link, password unlock, per-file downloads with the download limit, and the gone page all work end to end.
- Link previews (WhatsApp, LinkedIn, X) show the share card above. Private `/vault/` links are kept out of search engines.

Deadline: 2 Nov 2026.
