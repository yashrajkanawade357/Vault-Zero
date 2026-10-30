# Vault-Zero

AWS Team 2 Project. Send files through a password-protected, self-destructing link. Every vault has an expiry time and a download limit, and nothing is kept after either runs out.

## Parts

| Folder | What | Owner | Branch |
| --- | --- | --- | --- |
| [`frontend/`](frontend) | Landing page, sender upload portal, receiver vault (React + Vite) | Yashraj | `frontend` |
| `backend/` | Express 5 + Prisma/Postgres API | Ayush | `backend` |

## Run the frontend

```sh
cd frontend
npm install
npm run dev
```

This opens at http://localhost:5173 with a built-in mock API, so the whole flow works without the backend. See [`frontend/README.md`](frontend/README.md) for routes, the mock API, and how to point it at the real backend with `npm run dev:real`.

## Team workflow

- Yashraj works only on `frontend`, Ayush only on `backend`.
- Nothing is pushed straight to `main`. Open a pull request and have the other person review it first.
- Never force-push a shared branch.

## Status

- Frontend: landing page, upload flow with live progress, share link, receiver lock screen, open vault and the gone page are done on the mock API.
- Backend: share creation, file upload and `complete` are on the `backend` branch. The receiver endpoints (`GET /vault/:token`, unlock, download), the S3 switch, cleanup job and deploy are still to do.

Deadline: 2 Nov 2026.
