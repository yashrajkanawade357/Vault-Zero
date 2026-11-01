# Deploying Vault-Zero

There are two ways to run Vault-Zero online:

- **Vercel + Supabase (free, no card).** Frontend and API on Vercel, database and files on Supabase. This is the main setup.
- **Docker on one server.** Everything on one machine with `docker compose`. See the second half of this page.

## Vercel + Supabase

How it fits together:

| Piece | Runs on |
| --- | --- |
| Frontend (`frontend/`) | Vercel project #1 |
| API (`backend/`) | Vercel project #2, as a serverless function |
| Database | Supabase Postgres |
| Uploaded files | Supabase Storage, private bucket `vault-files` (created automatically) |
| Cleanup of expired shares | Vercel Cron once a day, plus a background pass during normal traffic |

Files never pass through Vercel. The browser uploads straight to Supabase with a signed link, and downloads use a signed link that works for 60 seconds. That is why Vercel's 4.5 MB request limit doesn't matter. Supabase's free plan allows **50 MB per file**, and the app enforces that.

### 1. Collect the Supabase values

In your Supabase project:

1. Copy the **Project URL** (`https://<project-id>.supabase.co`, shown on the project home page; not the dashboard link). Then **Project Settings → API Keys → Secret keys → New secret key** and copy it (`sb_secret_…`). It's secret: never commit it or share it.
2. Click **Connect** at the top, open the **ORMs** tab, pick **Prisma**. Copy:
   - `DATABASE_URL`: the pooled one (port **6543**, ends with `?pgbouncer=true`). Add `&connection_limit=1` to the end.
   - `DIRECT_URL`: the session pooler one (port **5432** on the `pooler.supabase.com` host). Don't use the `db.<project>.supabase.co` direct host: Vercel can't reach it (IPv6 only).
   - Replace `[YOUR-PASSWORD]` in both with your database password.

### 2. Deploy the API

1. On vercel.com: **Add New → Project**, import `Vault-Zero`.
2. **Project Name**: `vault-zero-api`. **Root Directory**: `backend`. **Framework Preset**: Other. Leave the build settings alone; `backend/vercel.json` sets them.
3. **Environment Variables**:

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | pooled URL from step 1 |
   | `DIRECT_URL` | session pooler URL from step 1 |
   | `SUPABASE_URL` | Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | the `sb_secret_…` key |
   | `CRON_SECRET` | any long random string (at least 16 characters) |

4. **Deploy**. The build runs the database migrations. When it's done, open `https://vault-zero-api.vercel.app/api/v1/ready`: it should say `"status":"ok","database":"connected"`.

If Vercel gave the project a different address (the name was taken), copy it: you need it in the next step.

### 3. Deploy the frontend

1. If the API address isn't `https://vault-zero-api.vercel.app`, change it in `frontend/vercel.json` (the `/api/:path*` rewrite), commit and push.
2. **Add New → Project**, import `Vault-Zero` again.
3. **Project Name**: `vault-zero` (or anything). **Root Directory**: `frontend`. **Framework Preset**: Vite. No environment variables needed.
4. **Deploy** and open the address Vercel shows. Ours is `https://vault-zero-green.vercel.app` (the plain `vault-zero` name was taken).

The frontend sends every `/api` request to the API project, so the browser only ever talks to one address.

### Which branch deploys

Vercel deploys the repo's default branch (`main`) to production. Other branches get preview links. Merge into `main` to update the live site.

### Troubleshooting (things we hit)

| Symptom | Cause | Fix |
| --- | --- | --- |
| Build log: `Set DATABASE_URL and DIRECT_URL ... before deploying` | Environment variables missing or saved empty | Fill every variable with a value, then **Deployments → ⋯ → Redeploy**. Saving variables alone doesn't rebuild |
| Deployment shows **Blocked** | On the free Hobby plan Vercel only builds commits authored by the project owner | Merge the change through a PR as the owner, or **⋯ → Create Deployment** with the owner's latest commit |
| Frontend shows `500 FUNCTION_INVOCATION_FAILED` | Frontend project imported as Express (Root Directory `./` or `backend`) | **Settings → Build and Deployment**: Root Directory `frontend`, Framework Preset Vite, then redeploy |
| Value has a warning about whitespace or return characters | A line break was pasted at the end | Click at the end of the value and delete the trailing return |
| `DEPLOYMENT_NOT_FOUND` on the API address | No successful production build yet | Redeploy after fixing the build error |
| WhatsApp shows only the address, no card | WhatsApp cached an old preview | Check on opengraph.xyz; share the link with `?s=1` added, or wait a few hours |

### Limits on the free plans

- Supabase: 500 MB database, 1 GB file storage, 50 MB per file. A free project pauses after a week without traffic; open the dashboard to wake it.
- Vercel Hobby: cron jobs run once a day, so the app also runs cleanup in the background during normal requests. Expired or used-up vaults stop working immediately either way; cleanup only deletes the leftover files.
- Rate limits are counted per serverless instance, so they are looser than on a single server.

## Docker on one server

The whole stack runs from `docker-compose.yml` at the repo root:

| Service | What it does |
| --- | --- |
| `web` | nginx serving the built frontend on port 80, proxying `/api` to the API |
| `api` | Express API. Runs `prisma migrate deploy` on start, then listens on 3000 (inside Docker only) |
| `worker` | Cleanup job that deletes expired and used-up shares and their files |
| `postgres` | PostgreSQL 16, data in the `pgdata` volume |

Uploaded files live in the `storage` volume, shared by `api` and `worker`.

### Run it on any machine with Docker

```sh
cp .env.example .env      # then set POSTGRES_PASSWORD and PUBLIC_URL
docker compose up -d --build
docker compose ps         # api should show "healthy"
```

Open `PUBLIC_URL` in the browser. Logs: `docker compose logs -f api worker`.

### AWS EC2

1. Launch an Ubuntu 24.04 instance (t3.small or bigger) with 20 GB of disk.
2. Security group: allow inbound 22 (SSH, your IP only), 80 and 443. Don't open 3000 or 5432.
3. SSH in and install Docker:
   ```sh
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER && newgrp docker
   ```
4. Clone the repo, switch to the branch you're deploying, and create `.env`:
   ```sh
   git clone https://github.com/yashrajkanawade357/Vault-Zero.git && cd Vault-Zero
   cp .env.example .env
   nano .env   # POSTGRES_PASSWORD=<long random string>, PUBLIC_URL=http://<instance public IP>
   ```
5. `docker compose up -d --build`, then open `http://<instance public IP>`.

To update later: `git pull && docker compose up -d --build`. Data in the volumes survives rebuilds.

### HTTPS

Share links carry the secret token in the URL, so use HTTPS for anything real. Either:

- put CloudFront or an Application Load Balancer with an ACM certificate in front of the instance, or
- point a domain at the instance and run Caddy or certbot in front of port 80.

Set `PUBLIC_URL` to the `https://` address afterwards and run `docker compose up -d` again. If you add another proxy in front of nginx, raise `TRUST_PROXY` in `docker-compose.yml` to `2` so rate limits still see the real client IP.
