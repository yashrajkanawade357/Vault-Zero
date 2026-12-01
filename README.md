 <div align="center">

<img src="https://raw.githubusercontent.com/yashrajkanawade357/Vault-Zero/main/assets/vault-zero-hero.webp" width="100%" alt="Vault Zero — Secure File Sharing"/>

<br/>

# ◈ VAULT ZERO

### YOUR FILES. YOUR RULES. ZERO TRACE.

**A new dimension of secure, temporary file sharing.**

Share files. Control access. Let them disappear.

<br/>

[![LIVE DEMO](https://img.shields.io/badge/⚡_LIVE_DEMO-EXPLORE_VAULT_ZERO-A855F7?style=for-the-badge)](https://vault-zero-green.vercel.app/)
[![GITHUB](https://img.shields.io/badge/GITHUB-SOURCE_CODE-181717?style=for-the-badge&logo=github)](https://github.com/yashrajkanawade357/Vault-Zero)

<br/>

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

## ◈ THE IDEA

**Not every file needs to exist forever.**

Traditional file-sharing platforms often leave files accessible long after they've served their purpose.

Vault Zero reimagines file sharing through temporary, password-protected vaults that give users control over how long their files remain accessible and how many times they can be downloaded.

Create a vault. Upload your files. Set the rules. Share a unique link.

When the expiry time is reached or the download limit runs out, the vault becomes inaccessible.

**Your files. Your conditions. Your control.**

---

## ✦ CORE FEATURES

<table>
<tr>
<td width="50%">

### 🔐 Password Protection

Protect your vault with a password before granting access to recipients.

</td>
<td width="50%">

### ⏳ Automatic Expiry

Set a lifetime for your vault. Access ends when the configured expiry is reached.

</td>
</tr>
<tr>
<td width="50%">

### 📥 Download Limits

Control the number of downloads allowed for each vault.

</td>
<td width="50%">

### 🔗 Unique Sharing Links

Generate a dedicated link to share your vault with recipients.

</td>
</tr>
<tr>
<td width="50%">

### 📁 Multiple File Sharing

Upload and share multiple files through a single vault.

</td>
<td width="50%">

### 💥 Self-Destructing Access

Vaults become inaccessible when their configured limits are exhausted.

</td>
</tr>
<tr>
<td width="50%">

### ☁️ Cloud Storage

Supabase Storage integration with signed upload and download links.

</td>
<td width="50%">

### ⚙️ Background Cleanup

A backend cleanup worker handles expired vaults and their associated files.

</td>
</tr>
</table>

---

## ◈ HOW IT WORKS

```mermaid
flowchart TD
    A["📤 Upload Files"] --> B["🔐 Set Vault Password"]
    B --> C["⏳ Configure Expiry & Download Limit"]
    C --> D["🔗 Generate Unique Link"]
    D --> E["📨 Share With Recipient"]
    E --> F["🔓 Password Verification"]
    F --> G["📥 Download Files"]
    G --> H{"Limits Exhausted?"}
    H -->|No| G
    H -->|Yes| I["💥 Vault Becomes Inaccessible"]
    C --> J["⌛ Expiry Reached"]
    J --> I
```

### Three steps. Complete control.

1. **CREATE** — Upload your files and configure password protection, expiry and download limits.
2. **SHARE** — Generate a unique vault link and send it to your recipient.
3. **DISAPPEAR** — Once the configured limits are reached, the vault becomes inaccessible.

---

## ⚡ TECHNOLOGY STACK

### Frontend

| Technology | Purpose |
|---|---|
| React 19 | User interface |
| TypeScript | Type safety |
| Vite | Development and build tooling |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | Runtime environment |
| Express 5 | REST API |
| TypeScript | Backend development |
| Prisma ORM | Database management |
| PostgreSQL | Relational database |

### Infrastructure

| Technology | Purpose |
|---|---|
| Supabase | Cloud database and file storage |
| Vercel | Application deployment |
| Docker | Containerization |
| Docker Compose | Multi-service orchestration |

---

## 🏗️ SYSTEM ARCHITECTURE

```mermaid
flowchart TB
    U["👤 User"]
    FE["React + Vite Frontend"]
    API["Express 5 Backend API"]
    ORM["Prisma ORM"]
    DB[("PostgreSQL / Supabase")]
    STORAGE["Supabase Storage"]
    CLEAN["Background Cleanup Worker"]

    U --> FE
    FE --> API
    API --> ORM
    ORM --> DB
    API --> STORAGE
    CLEAN --> DB
    CLEAN --> STORAGE
```

Vault Zero follows a modular full-stack architecture that separates frontend, backend, database and file-storage responsibilities.

---

## 📂 PROJECT STRUCTURE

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
├── assets/
│   └── vault-zero-hero.webp
│
├── .env.example
├── docker-compose.yml
├── DEPLOY.md
└── README.md
```

---

## 🚀 GETTING STARTED

### Prerequisites

- Node.js 20+
- npm
- PostgreSQL

### 1. Clone the repository

```bash
git clone https://github.com/yashrajkanawade357/Vault-Zero.git

cd Vault-Zero
```

### 2. Run the frontend

```bash
cd frontend

npm install

npm run dev
```

Frontend runs at:

`http://localhost:5173`

The default development mode includes a built-in mock API.

### 3. Run the full-stack application

**Start PostgreSQL**

```bash
cd backend

docker compose up -d postgres
```

**Install backend dependencies**

```bash
npm install
```

**Configure environment variables**

```bash
cp .env.example .env
```

Configure the required database and storage credentials.

**Generate Prisma Client and apply migrations**

```bash
npm run db:generate

npx prisma migrate deploy
```

**Start the backend**

```bash
npm run dev
```

**Start the frontend in real API mode**

Open another terminal:

```bash
cd frontend

npm install

npm run dev:real
```

### 4. Docker deployment

From the repository root:

```bash
docker compose up -d --build
```

For complete deployment instructions, see [DEPLOY.md](DEPLOY.md).

---

## ☁️ DEPLOYMENT

Vault Zero supports two deployment approaches.

| Component | Cloud Deployment | Docker Deployment |
|---|---|---|
| Frontend | Vercel | Docker |
| Backend | Vercel | Docker |
| Database | Supabase PostgreSQL | PostgreSQL |
| File Storage | Supabase Storage | Local disk |

For environment configuration and deployment details, refer to [DEPLOY.md](DEPLOY.md).

---

## 🔒 SECURITY & FILE LIFECYCLE

Vault Zero is designed around controlled access and temporary file availability.

Key considerations:

- Password-protected vault access.
- Configurable download limits.
- Expiry-based access restrictions.
- Signed upload and download links with Supabase Storage.
- Background cleanup of expired vaults.
- Separate frontend, backend and storage responsibilities.

**Our principle:** File availability should be controlled by the creator, not left open indefinitely.

---

## 📊 PROJECT SPECIFICATIONS

| Specification | Configuration |
|---|---|
| Maximum file size | 50 MB per file |
| Maximum vault size | 100 MB per vault |
| Database | PostgreSQL |
| Storage | Supabase Storage |
| Password hashing | Argon2 |

---

## 👨‍💻 TEAM

### AWS — Team 2

Built collaboratively with a focus on secure file sharing, controlled access and automated file lifecycle management.

| Contributor | Responsibility |
|---|---|
| **Yashraj Kanawade** | Frontend Development |
| **Ayush** | Backend Development |

### Team Workflow

- Frontend and backend development are maintained in separate directories.
- Integration work is coordinated through the `integration` branch.
- Changes are submitted through pull requests.
- Shared branches are not force-pushed.

---

## 🎯 THE VISION

We believe file sharing should come with control.

Not every document needs permanent storage. Not every link needs unlimited access.

Vault Zero explores a simple but powerful idea:

**What if sharing a file didn't mean keeping it forever?**

Temporary by design. Controlled by default. Gone when it's done.

---

<div align="center">

# ◈ VAULT ZERO

### SHARE LESS. CONTROL MORE.

**YOUR FILES. YOUR RULES. ZERO TRACE.**

<br/>

[⚡ EXPLORE VAULT ZERO](https://vault-zero-green.vercel.app/)

[GitHub Repository](https://github.com/yashrajkanawade357/Vault-Zero)

<br/>

*Built with purpose. Designed for privacy.*

</div>
