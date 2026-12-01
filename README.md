<div align="center">
# ◈ VAULT ZERO
</div>

<div align="center">


### YOUR FILES. YOUR RULES. ZERO TRACE.

**Share files securely. Set the limits. Let them disappear.**

A privacy-focused, self-destructing file-sharing platform built for temporary and controlled file transfers.

[![Live Demo](https://img.shields.io/badge/⚡_LIVE_DEMO-Visit_Vault_Zero-8B5CF6?style=for-the-badge)](https://vault-zero-green.vercel.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Express-5-FFFFFF?style=for-the-badge&logo=express&logoColor=black)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Storage-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

</div>

---

## ◈ THE IDEA

Not every file needs to live forever.

Traditional file-sharing platforms leave files sitting around long after they've served their purpose. Vault Zero takes a different approach.

Create a temporary vault, upload your files, protect it with a password, and share a unique link.

Once the vault expires or reaches its download limit, it is no longer accessible.

**No permanent sharing links. No unnecessary file retention. Just controlled sharing.**

---

## ✦ WHAT MAKES VAULT ZERO DIFFERENT?

| Feature | What it does |
|---|---|
| 🔐 Password Protection | Restrict access to your shared vault |
| ⏳ Automatic Expiry | Set a lifetime for every vault |
| 📥 Download Limits | Control how many downloads are permitted |
| 🔗 Unique Sharing Links | Share files through a dedicated vault link |
| 🗂️ Multiple Files | Share multiple files within a vault |
| 💥 Self-Destructing Access | Vault access ends when its limits are reached |
| ☁️ Cloud Storage | Supabase Storage integration |
| ⚙️ Automatic Cleanup | Background cleanup for expired vaults |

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
    G --> H{"Vault Limit Reached?"}
    H -->|No| G
    H -->|Yes| I["💥 Vault Access Ends"]
    C --> J["⌛ Expiry Reached"]
    J --> I
```

**Three simple steps:**

1. **Create:** Upload files and configure your vault.
2. **Share:** Send the generated link and password to your recipient.
3. **Disappear:** The vault becomes inaccessible when its expiry or download limit is reached.

---

## ⚡ TECH STACK

### Frontend
- React 19
- TypeScript
- Vite
- Tailwind CSS 4
- React Router
- TanStack Query
- Motion

### Backend
- Node.js
- Express 5
- TypeScript
- Prisma ORM
- PostgreSQL
- Zod
- Helmet
- Argon2

### Infrastructure & Deployment
- Supabase Storage
- Supabase PostgreSQL
- Vercel
- Docker
- Docker Compose

---

## 🏗️ SYSTEM ARCHITECTURE

```mermaid
flowchart TB
    U["👤 User"]
    FE["React + Vite Frontend"]
    API["Express 5 API"]
    DB[("PostgreSQL")]
    ORM["Prisma ORM"]
    STORAGE["Supabase Storage"]
    WORKER["Cleanup Worker"]

    U --> FE
    FE --> API
    API --> ORM
    ORM --> DB
    API --> STORAGE
    WORKER --> DB
    WORKER --> STORAGE
```

Vault Zero separates its frontend, backend, database, and storage responsibilities to keep the application modular and maintainable.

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
├── docker-compose.yml
├── .env.example
├── DEPLOY.md
└── README.md
```

---

## 🚀 GETTING STARTED

### Prerequisites

- Node.js 20+
- npm
- PostgreSQL (for the full-stack setup)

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

The frontend runs at:

`http://localhost:5173`

The default development mode includes a mock API.

### 3. Run the full-stack application

Start PostgreSQL:

```bash
cd backend
docker compose up -d postgres
```

Install backend dependencies:

```bash
npm install
```

Configure environment variables:

```bash
cp .env.example .env
```

Generate Prisma Client and apply migrations:

```bash
npm run db:generate
npx prisma migrate deploy
```

Start the backend:

```bash
npm run dev
```

In another terminal, start the frontend:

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

## 🔒 SECURITY & FILE LIFECYCLE

Vault Zero is designed around controlled access and temporary file availability.

- Password-protected vault access.
- Argon2-based password hashing.
- Request security through Helmet.
- Rate limiting on the API.
- Expiry-based vault access restrictions.
- Download-count enforcement.
- Background cleanup of expired vaults.
- Signed upload and download links when using Supabase Storage.

**Design principle:** A shared file should remain available only for the period and usage limit defined by its creator.

---

## ☁️ DEPLOYMENT

Vault Zero supports two deployment approaches:

| Component | Cloud Deployment | Docker Deployment |
|---|---|---|
| Frontend | Vercel | Docker |
| Backend | Vercel | Docker |
| Database | Supabase PostgreSQL | PostgreSQL |
| File Storage | Supabase Storage | Local disk |

For environment configuration and deployment details, refer to [DEPLOY.md](DEPLOY.md).

---

## 👨‍💻 THE TEAM

**AWS Team 2 Project**

| Contributor | Responsibility |
|---|---|
| Yashraj Kanawade | Frontend Development |
| Ayush | Backend Development |

Built collaboratively with a focus on secure file sharing, controlled access, and automatic file lifecycle management.

---

## 🎯 PROJECT VISION

We believe file sharing should come with control.

Vault Zero explores a simple idea:

**What if sharing a file didn't mean storing it forever?**

Temporary by design. Controlled by default. Gone when it's done.

---

<div align="center">

### ◈ VAULT ZERO

**SHARE LESS. CONTROL MORE. LEAVE NO LINGERING ACCESS.**

[⚡ Try Vault Zero](https://vault-zero-green.vercel.app/) · [GitHub Repository](https://github.com/yashrajkanawade357/Vault-Zero)

*Built with purpose. Designed for privacy.*

</div>
