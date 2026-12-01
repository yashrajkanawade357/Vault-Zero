 
<div align="center">

# ◈ VAULT ZERO

</div>

<div align="center">

### YOUR FILES. YOUR RULES. ZERO TRACE.

**Share files securely. Set the limits. Let them disappear.**

A privacy-focused, self-destructing file-sharing platform built for temporary and controlled file transfers.

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen?style=for-the-badge)](https://vault-zero-green.vercel.app/)
[![React](https://img.shields.io/badge/React-Frontend-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-Build_Tool-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Express](https://img.shields.io/badge/Express-Backend-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Storage-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

</div>

---

## ◈ Overview

**Vault Zero** is a secure, temporary file-sharing platform that gives users control over how their files are shared and accessed.

Unlike traditional file-sharing platforms, Vault Zero allows users to define access restrictions such as password protection, expiration time, and download limits. Once the configured conditions are met, the shared file is no longer available.

The platform is designed around one simple principle:

> **Your files should remain accessible only for as long as you decide.**

## ✨ Key Features

| Feature | Description |
|---|---|
| 🔐 Password Protection | Protect shared files with a password before granting access. |
| ⏳ Automatic Expiry | Set an expiration time after which the shared file becomes unavailable. |
| 📥 Download Limits | Restrict the number of times a file can be downloaded. |
| 🔗 Secure Sharing | Generate unique links to share files with intended recipients. |
| ☁️ Cloud Storage | Store uploaded files using Supabase Storage. |
| 🛡️ Controlled Access | Validate file access according to configured restrictions. |
| ⚡ Fast Interface | Simple and responsive user experience for uploading and downloading files. |

## 🛠️ Tech Stack

### Frontend

- **React** – Component-based user interface.
- **Vite** – Development server and build tool.
- **TypeScript** – Type-safe frontend development.
- **CSS** – Styling and responsive interface.

### Backend

- **Node.js** – JavaScript runtime.
- **Express.js** – Backend API and request handling.
- **Prisma ORM** – Database access and management.
- **PostgreSQL** – Relational database.

### Storage & Deployment

- **Supabase Storage** – Cloud file storage.
- **Vercel** – Frontend deployment.
- **Docker** – Containerization and deployment support.

---

## 🔄 How It Works

Vault Zero follows a simple upload, configure, share, and access workflow.

```mermaid
flowchart TD
    A([User Opens Vault Zero]) --> B[Upload File]
    B --> C[Configure Sharing Rules]
    C --> D[Set Password]
    C --> E[Set Expiration Time]
    C --> F[Set Download Limit]
    D --> G[Generate Unique Share Link]
    E --> G
    F --> G
    G --> H[Share Link With Recipient]
    H --> I[Recipient Opens Link]
    I --> J{Access Conditions Valid?}
    J -- No --> K[Access Denied]
    J -- Yes --> L[Verify Password]
    L --> M{Password Correct?}
    M -- No --> K
    M -- Yes --> N[Allow File Download]
    N --> O[Update Download Count]
    O --> P{Limit Reached or Expired?}
    P -- Yes --> Q[File Becomes Unavailable]
    P -- No --> I
```

## 🏗️ System Architecture

The application uses a frontend-backend architecture with a database and cloud storage layer.

```mermaid
flowchart TD
    A[User] --> B[React + Vite Frontend]
    B --> C[Express.js Backend API]
    C --> D[Prisma ORM]
    D --> E[(PostgreSQL Database)]
    C --> F[Supabase Storage]
    C --> G[Access Validation]
    G --> E
    G --> F
    G --> H[Download Response]
    H --> A
```

### Architecture Components

| Component | Responsibility |
|---|---|
| React Frontend | Handles user interaction, file uploads, and download interface. |
| Express Backend | Processes API requests and manages application logic. |
| Prisma ORM | Connects the backend with the PostgreSQL database. |
| PostgreSQL | Stores file metadata and sharing configuration. |
| Supabase Storage | Stores uploaded file objects. |
| Vercel | Hosts the deployed frontend. |

---

## 📂 Project Structure

```text
Vault-Zero/
│
├── client/                 # Frontend application
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── pages/          # Application pages
│   │   ├── assets/         # Static assets
│   │   └── ...
│   ├── public/
│   └── package.json
│
├── server/                 # Backend application
│   ├── src/
│   │   ├── routes/         # API routes
│   │   ├── controllers/    # Request handling
│   │   ├── middleware/     # Middleware
│   │   └── ...
│   ├── prisma/             # Database schema
│   └── package.json
│
├── docker-compose.yml
├── Dockerfile
└── README.md
```

*Note: Update the folder names above if your actual repository uses a different directory structure.*

---

## 🚀 Getting Started

Follow these steps to run Vault Zero locally.

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- PostgreSQL
- Git
- A Supabase project with Storage configured

### 1. Clone the Repository

```bash
git clone https://github.com/yashrajkanawade357/Vault-Zero.git
```

```bash
cd Vault-Zero
```

### 2. Install Dependencies

Install frontend and backend dependencies from their respective directories.

```bash
cd client
npm install
```

```bash
cd ../server
npm install
```

### 3. Configure Environment Variables

Create `.env` files in the required frontend and backend directories.

Example backend configuration:

```env
DATABASE_URL="your_postgresql_connection_string"

SUPABASE_URL="your_supabase_project_url"
SUPABASE_SERVICE_ROLE_KEY="your_supabase_service_role_key"

PORT=5000
```

Example frontend configuration:

```env
VITE_API_URL="http://localhost:5000"
```

**Important:** Replace the placeholder values with your actual credentials. Never commit secret keys or environment files to GitHub.

### 4. Set Up the Database

Run Prisma migrations from the backend directory:

```bash
npx prisma generate
npx prisma migrate dev
```

### 5. Start the Backend

```bash
npm run dev
```

### 6. Start the Frontend

Open another terminal:

```bash
cd client
npm run dev
```

Open the local URL displayed by Vite in your browser.

---

## 🔐 Security & Privacy

Vault Zero focuses on controlled access and temporary file sharing.

- Password-protected file access.
- Expiration-based file availability.
- Download-count restrictions.
- Backend-side validation of sharing conditions.
- Separation of file storage and application metadata.
- Environment-based configuration for sensitive credentials.

Security controls should be enforced by the backend rather than relying only on frontend validation.

---

## 🌐 Deployment

Vault Zero supports deployment using the following technologies:

| Service | Purpose |
|---|---|
| Vercel | Frontend hosting |
| Supabase | Cloud file storage |
| PostgreSQL | Application database |
| Docker | Containerized deployment |

### Live Application

<div align="center">

**[🚀 Open Vault Zero](https://vault-zero-green.vercel.app/)**

</div>

---

## 👥 Team

**AWS Team 2**

| Name | Responsibility |
|---|---|
| Yashraj Kanawade | Frontend Development |
| Ayush | Backend Development |

---

## 🎯 Project Vision

Vault Zero aims to make file sharing more private, controlled, and temporary.

Traditional file-sharing platforms often leave users with limited control over how long a file remains accessible. Vault Zero addresses this by introducing configurable access restrictions and temporary sharing.

**Upload it. Share it. Control it. Let it disappear.**

---

<div align="center">

### ◈ VAULT ZERO

**Your Files. Your Rules. Zero Trace.**

Built with privacy and control in mind.

</div>
