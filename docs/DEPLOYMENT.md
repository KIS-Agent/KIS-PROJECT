# Windows Desktop Deployment & Packaging Guide

## 1. Overview

The desktop client is packaged for Windows x64 using **Electron Builder** with an **NSIS installer**.

---

## 2. Packaging Configuration (`apps/desktop/package.json`)

```json
{
  "build": {
    "appId": "com.enterprise.inventorymanagement",
    "productName": "Enterprise Inventory Management",
    "directories": {
      "output": "release"
    },
    "files": [
      "dist/**/*",
      "dist-electron/**/*"
    ],
    "win": {
      "target": "nsis"
    },
    "nsis": {
      "oneClick": false,
      "allowToChangeInstallationDirectory": true,
      "createDesktopShortcut": true,
      "createStartMenuShortcut": true,
      "shortcutName": "Enterprise Inventory Management"
    }
  }
}
```

---

## 3. Building the Windows Installer

Run the build script:
```bash
pnpm --filter @inventory/desktop build:win
```

### Build Artifacts
Upon completion, the installer is generated inside `apps/desktop/release/`:
- `Enterprise Inventory Management Setup 1.0.0.exe` (NSIS Installer)

### User Data & Database Isolation
The local SQLite database and automatic rotating backups are stored outside the application installation archive at:
`%APPDATA%\Enterprise Inventory Management\`
- `inventory.db`: Active operational database.
- `backups/`: Automated hourly, pre-sync, and startup backup snapshots.

Updating the application via an updated installer replaces only the binary code (`dist/` and `dist-electron/`), leaving user operational data and database schemas completely intact.
