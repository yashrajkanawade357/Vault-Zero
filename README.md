 <div align="center">

  <h1>◈ VAULT ZERO</h1>

  <h3>YOUR FILES. YOUR RULES. ZERO TRACE.</h3>

  <p><b>Secure file sharing · Temporary access · Automatic cleanup</b></p>

  <a href="https://vault-zero-green.vercel.app/">
    <img alt="Launch Live Demo" src="https://img.shields.io/badge/LAUNCH_LIVE_DEMO-8B45E9?style=for-the-badge&logo=vercel&logoColor=white">
  </a>
  <a href="https://github.com/yashrajkanawade357/Vault-Zero">
    <img alt="GitHub Repository" src="https://img.shields.io/badge/VIEW_SOURCE_CODE-181717?style=for-the-badge&logo=github&logoColor=white">
  </a>

  <br/><br/>

  ![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
  ![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)
  ![Vite](https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white)
  ![Express](https://img.shields.io/badge/Express-5-FFFFFF?style=flat-square&logo=express&logoColor=black)
  ![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat-square&logo=prisma&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-Storage-3FCF8E?style=flat-square&logo=supabase&logoColor=white)

  <br/>

  `SECURE BY DESIGN` · `TEMPORARY BY NATURE` · `GONE WHEN DONE`

</div>

---

<table>
  <tr>
    <td align="center" width="25%"><h2>50 MB</h2>Maximum file size</td>
    <td align="center" width="25%"><h2>100 MB</h2>Maximum vault size</td>
    <td align="center" width="25%"><h2>2</h2>Access restrictions</td>
    <td align="center" width="25%"><h2>2</h2>Deployment options</td>
  </tr>
</table>

## Experience

**File sharing should have an expiration date.**

Vault Zero is a temporary, password-protected file-sharing platform that lets users send files through unique links with configurable expiration times and download limits.

Instead of leaving files accessible indefinitely, Vault Zero gives creators control over how long a share remains available and how many downloads it permits.

Create a vault. Upload your files. Set the restrictions. Share the link.

When the expiry time arrives or the download limit is exhausted, the vault becomes inaccessible.

**Share what matters. Keep control of what you share.**

[Explore Vault Zero →](https://vault-zero-green.vercel.app/)

## Three steps to zero lingering access

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>01 / Create</h3>
      Upload files and configure password protection, expiration and download limits.
    </td>
    <td width="33%" valign="top">
      <h3>02 / Share</h3>
      Generate a unique sharing link and send it to your intended recipient.
    </td>
    <td width="33%" valign="top">
      <h3>03 / Disappear</h3>
      Once a configured limit is reached, the vault becomes inaccessible and cleanup handles the remaining files.
    </td>
  </tr>
</table>

## Core capabilities

| Capability | Description |
|---|---|
| 🔐 Password-protected access | Recipients must unlock the vault before accessing files |
| ⏳ Expiration control | Configure how long a vault remains available |
| 📥 Download limits | Restrict the number of downloads |
| 🔗 Unique sharing links | Share files through dedicated vault links |
| 📁 Multiple file uploads | Group multiple files in one vault |
| 💥 Self-destructing access | Expired or exhausted vaults become inaccessible |
| ☁️ Cloud file storage | Supabase Storage with signed upload and download URLs |
| ⚙️ Automatic cleanup | Background processing removes expired shares and associated files |

## How it works

### A controlled file lifecycle

```mermaid
flowchart TD
    A["📤 Select & Upload Files"] --> B["🔐 Configure Password"]
    B --> C["⏳ Set Expiry Time"]
    C --> D["📥 Set Download Limit"]
    D --> E["🔗 Generate Unique Link"]
    E --> F["📨 Share With Recipient"]
    F --> G["🔓 Recipient Unlocks Vault"]
    G --> H["📁 Download Files"]
    H --> I{"Limit or Expiry Reached?"}
    I -->|No| H
    I -->|Yes| J["🚫 Vault Becomes Inaccessible"]
    J --> K["🧹 Background File Cleanup"]
```

### Access is controlled by two independent restrictions

| Restriction | Behaviour |
|---|---|
| Expiration time | The vault becomes inaccessible after its configured expiry |
| Download limit | The vault becomes inaccessible after its allowed downloads are exhausted |

The access restriction takes effect independently of the background cleanup process. Cleanup removes leftover files; it is not what enforces access expiration.

## Architecture

### Two deployment models. One file-sharing experience.

Vault Zero separates the user interface, API, database, file storage and cleanup responsibilities.

```mermaid
flowchart TB
    USER["👤 Sender / Recipient"]
    FE["React + Vite Frontend"]
    API["Express 5 API"]
    DB[("PostgreSQL / Supabase")]
    STORAGE["Supabase Private Storage"]
    CLEAN["Vercel Cron / Cleanup Worker"]

    USER --> FE
    FE --> API
    API --> DB
    FE -->|"Signed Upload URL"| STORAGE
    FE -->|"Signed Download URL"| STORAGE
    API -->|"Create / Validate Vault"| DB
    CLEAN --> DB
    CLEAN --> STORAGE
```

### Cloud deployment flow

- Frontend hosted on Vercel.
- Express API deployed as a Vercel serverless application.
- PostgreSQL database hosted on Supabase.
- Files stored in a private Supabase Storage bucket.
- Signed URLs allow direct browser-to-storage uploads and downloads.
- Vercel Cron and background processing handle expired-share cleanup.

### Docker deployment flow

The complete application can also run on one server using Docker Compose.

| Service | Responsibility |
|---|---|
| Web | Nginx serving the frontend and proxying API requests |
| API | Express backend and database operations |
| Worker | Cleanup of expired and used-up shares |
| PostgreSQL | Relational database |
| Storage | Persistent file storage volume |

## Engineering

### Frontend

The frontend is responsible for the user experience across the landing page, sender upload portal and recipient vault.

- React
- Vite
- TypeScript
- Mock API development mode
- Real API integration mode

### Backend

The backend handles vault creation, access validation, file metadata and cleanup.

- Node.js
- Express 5
- TypeScript
- Prisma ORM
- PostgreSQL
- Background cleanup worker

### Infrastructure

- Vercel
- Supabase PostgreSQL
- Supabase Storage
- Docker
- Docker Compose
- Nginx

### File lifecycle and storage

On cloud deployment, files are uploaded directly from the browser to private Supabase Storage using signed URLs. Downloads also use short-lived signed URLs.

The application enforces a maximum of 50 MB per file and 100 MB per vault.

On Docker deployment, files are stored on a persistent local storage volume shared by the API and cleanup worker.

## Project structure

```text
Vault-Zero/
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.ts
│
├── backend/
│   ├── src/
│   ├── prisma/
│   ├── package.json
│   └── .env.example
│
├── .env.example
├── docker-compose.yml
├── DEPLOY.md
└── README.md
```

### Team ownership

| Area | Owner | Responsibility |
|---|---|---|
| `frontend/` | Yashraj | Landing page, sender upload portal and receiver vault |
| `backend/` | Ayush | Express API, Prisma/PostgreSQL integration and cleanup worker |

## Run locally

**Requirements:** Node.js 20+, npm and PostgreSQL.

### 1. Clone the repository

```bash
git clone https://github.com/yashrajkanawade357/Vault-Zero.git

cd Vault-Zero
```

### 2. Run the frontend independently

```bash
cd frontend

npm install

npm run dev
```

Open:

`http://localhost:5173`

The frontend includes a built-in mock API, so the complete frontend flow can be explored without starting the backend.

### 3. Run the full-stack application

First, start PostgreSQL:

```bash
cd backend

docker compose up -d postgres
```

Install dependencies and configure the backend:

```bash
npm install

cp .env.example .env
```

Configure the required database and storage environment variables.

Generate Prisma Client and apply migrations:

```bash
npm run db:generate

npx prisma migrate deploy
```

Start the backend:

```bash
npm run dev
```

The API runs at:

`http://localhost:3000`

In another terminal, start the frontend in real API mode:

```bash
cd frontend

npm install

npm run dev:real
```

### 4. Run with Docker

From the repository root:

```bash
docker compose up -d --build
```

For the full cloud and Docker deployment guide, see [DEPLOY.md](DEPLOY.md).

## Deployment

Vault Zero supports two deployment approaches.

| Component | Vercel + Supabase | Docker |
|---|---|---|
| Frontend | Vercel | Nginx |
| Backend | Vercel serverless API | Express container |
| Database | Supabase PostgreSQL | PostgreSQL 16 |
| File storage | Supabase Storage | Persistent volume |
| Cleanup | Vercel Cron + background pass | Dedicated worker |

### Important deployment details

- Supabase Storage uses a private bucket named `vault-files`.
- Signed download links are valid for 60 seconds.
- The cloud setup enforces the 50 MB per-file limit.
- Expired shares become inaccessible even before physical file cleanup.
- HTTPS is recommended because sharing links contain secret access tokens.

For environment variables, Supabase configuration, Vercel setup and Docker deployment, see the [Deployment Guide](DEPLOY.md).

## Project status

| Feature | Status |
|---|---|
| File upload | Implemented |
| Unique sharing links | Implemented |
| Password unlock | Implemented |
| Per-file downloads | Implemented |
| Download limit enforcement | Implemented |
| Expiration enforcement | Implemented |
| Gone / expired page | Implemented |
| Supabase Storage integration | Implemented |
| Docker deployment | Supported |
| Background cleanup | Implemented |

The upload, share, unlock, download-limit and expired-vault flows work end to end against the real backend.

## Team

### AWS — Team 2

Built collaboratively with a focus on secure file sharing, controlled access and automated file lifecycle management.

| Contributor | Responsibility |
|---|---|
| **Yashraj Kanawade** | Frontend Development |
| **Ayush** | Backend Development |

### Team workflow

- Frontend and backend development are maintained separately.
- Integration work is coordinated through the `integration` branch.
- Changes are reviewed through pull requests.
- Shared branches are not force-pushed.
- Production deployments follow the repository's default branch.

---

<div align="center">

  <h2>◈ VAULT ZERO</h2>

  <h3>SHARE LESS. CONTROL MORE.</h3>

  <p><b>YOUR FILES. YOUR RULES. ZERO TRACE.</b></p>

  <br/>

  <a href="https://vault-zero-green.vercel.app/">
    <img alt="Step Inside Vault Zero" src="https://img.shields.io/badge/STEP_INSIDE_VAULT_ZERO-8B45E9?style=for-the-badge&logo=vercel&logoColor=white">
  </a>

  <br/><br/>

  <a href="https://github.com/yashrajkanawade357/Vault-Zero">GitHub Repository</a>

  <br/><br/>

  <i>Temporary by design. Controlled by default. Gone when it's done.</i>

</div>
