# Vault-Zero

AWS Team 2 Project, hosted on Vercel and Supabase. Send files through a password-protected, self-destructing link. Every vault has an expiry time and a download limit, and nothing is kept after either runs out.

## Parts

| Folder | What | Owner |
| --- | --- | --- |
| [`frontend/`](frontend) | Landing page, sender upload portal, receiver vault (React + Vite) | Yashraj |
| [`backend/`](backend) | Express 5 + Prisma/Postgres API and cleanup worker | Ayush |

## Run the frontend only

```sh
cd frontend
npm install
npm run dev
```

This opens at http://localhost:5173 with a built-in mock API, so the whole flow works without the backend.

## Run frontend and backend together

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

## Deploy

- **Vercel + Supabase (free):** frontend and API on Vercel, database and files on Supabase. Step by step in [DEPLOY.md](DEPLOY.md).
- **Docker:** `docker compose up -d --build` at the repo root runs the full stack on one server. Also in [DEPLOY.md](DEPLOY.md).

## Team workflow

- Yashraj works on `frontend`, Ayush on `backend`. Integration work goes on `integration`.
- Nothing is pushed straight to `main`. Open a pull request and have the other person review it first.
- Never force-push a shared branch.

## Status

- Upload, share link, password unlock, per-file downloads with the download limit, and the gone page all work end to end against the real backend.
- Files are stored on Supabase Storage when deployed on Vercel (signed upload and download links), or on disk when run with Docker.
- Files can be up to 50 MB each, 100 MB per vault (Supabase free plan limit).

Deadline: 2 Nov 2026.
