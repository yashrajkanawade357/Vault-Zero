# Deploying Vault-Zero

The whole stack runs from `docker-compose.yml` at the repo root:

| Service | What it does |
| --- | --- |
| `web` | nginx serving the built frontend on port 80, proxying `/api` to the API |
| `api` | Express API. Runs `prisma migrate deploy` on start, then listens on 3000 (inside Docker only) |
| `worker` | Cleanup job that deletes expired and used-up shares and their files |
| `postgres` | PostgreSQL 16, data in the `pgdata` volume |

Uploaded files live in the `storage` volume, shared by `api` and `worker`.

## Run it on any machine with Docker

```sh
cp .env.example .env      # then set POSTGRES_PASSWORD and PUBLIC_URL
docker compose up -d --build
docker compose ps         # api should show "healthy"
```

Open `PUBLIC_URL` in the browser. Logs: `docker compose logs -f api worker`.

## AWS EC2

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

## HTTPS

Share links carry the secret token in the URL, so use HTTPS for anything real. Either:

- put CloudFront or an Application Load Balancer with an ACM certificate in front of the instance, or
- point a domain at the instance and run Caddy or certbot in front of port 80.

Set `PUBLIC_URL` to the `https://` address afterwards and run `docker compose up -d` again. If you add another proxy in front of nginx, raise `TRUST_PROXY` in `docker-compose.yml` to `2` so rate limits still see the real client IP.

## Still to do for the AWS plan

- Uploads and downloads go to the `storage` Docker volume. Moving them to S3 presigned PUT/GET URLs is the next backend step. The frontend already sends the signed headers when `uploadUrl` points at S3.
- Postgres runs in a container. RDS is the managed option if the course needs it: point `DATABASE_URL` at it and drop the `postgres` service.
