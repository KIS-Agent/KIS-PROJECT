# Windows Desktop & Cloud Backend Deployment Guide

## 1. Overview

The system uses an **offline-first Electron desktop client** backed by local SQLite (`%APPDATA%\Enterprise Inventory Management\inventory.db`) and a **central Fastify + PostgreSQL synchronization server** (`apps/api`).

---

## 2. Cloud Backend Deployment (`apps/api`)

Deploy `apps/api` to any Docker-capable cloud host (Render, Railway, Fly.io, AWS ECS, or a VPS) connected to your managed PostgreSQL database (Supabase, Neon, RDS, etc.).

### Option A: Deploy to Render (1-Click Blueprint)
1. Push this repository to GitHub/GitLab.
2. In Render, select **New → Blueprint** and point to `render.yaml` in the repo root.
3. Set `DATABASE_URL` in Render's environment variables (your PostgreSQL connection string).
4. Render builds `apps/api/Dockerfile`, runs PostgreSQL migrations automatically on startup, and exposes `https://<your-service>.onrender.com`.

### Option B: Docker
```bash
docker build -f apps/api/Dockerfile -t inventory-sync-api .
docker run -d -p 4000:4000 \
  -e NODE_ENV=production \
  -e DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/postgres" \
  -e DATABASE_SSL=true \
  -e JWT_SECRET="your-32-char-minimum-random-secret" \
  -e CORS_ORIGIN="*" \
  inventory-sync-api
```

### Verify Backend Health
```bash
curl https://<your-api-domain>/health
# Expected: {"status":"healthy","database":"connected","timestamp":"..."}
```

---

## 3. Building the Windows Installer & Portable `.exe`

To bake your production cloud API URL into the installer:
```powershell
$env:VITE_PRODUCTION_API_URL = "https://<your-api-domain>"
pnpm -r run build
pnpm --filter @inventory/desktop build:win
```

### Build Artifacts (`build-release/`)
- `build-release/Enterprise Inventory Management Setup 1.0.0.exe` — Standard Windows NSIS Installer (Desktop & Start Menu shortcuts, Add/Remove Programs uninstaller, preserves `%APPDATA%` data on upgrade/uninstall).
- `build-release/Enterprise-Inventory-Management-Portable-1.0.0.exe` — Standalone portable executable.

---

## 4. Multi-Device Setup (Laptop A, Laptop B, ...)

1. **Install on Laptop A**:
   - Run `Enterprise Inventory Management Setup 1.0.0.exe`.
   - Open the app. If `VITE_PRODUCTION_API_URL` was not baked in, click **Server Config** on the Login screen and enter `https://<your-api-domain>`.
   - Complete **First-Run Setup** (creates the Admin account on both Laptop A and the central PostgreSQL server).
   - Each installation automatically generates a unique persistent `deviceCode` (e.g. `PC-A1B2C3`) in `%APPDATA%\Enterprise Inventory Management\device-config.json`.
2. **Install on Laptop B**:
   - Transfer and run the same `.exe` installer on Laptop B.
   - Enter the same Cloud API URL (if not baked in) and sign in with the **same Admin or Staff account**.
   - Laptop B automatically registers its own unique `deviceCode`, receives a signed JWT (stored encrypted via Windows DPAPI `safeStorage`), and pulls all existing records from Laptop A.
3. **Revoking a Lost or Compromised Device**:
   - On any Admin laptop, go to **Settings → Authorized Devices & Access Control** and click **Revoke Access** next to the lost laptop. Its sync and login requests are immediately rejected (`403`).
