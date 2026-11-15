# Local Database Backup & Disaster Recovery Guide

## 1. Overview

The desktop application includes an automated and on-demand database backup subsystem (`BackupManager`) implemented in `apps/desktop/electron/backup-manager.ts`.

---

## 2. Automated Snapshot Strategy

1. **Startup Snapshot**: Whenever the desktop application launches, a clean timestamped copy of `inventory.db` is archived in `%APPDATA%/Enterprise Inventory Management/backups/`.
2. **Pre-Sync Snapshot**: Before initiating a large sync batch with the central PostgreSQL server, an automatic snapshot is saved.
3. **Rolling Rotation Policy**: Backups older than 14 days or exceeding 30 snapshots are automatically pruned to prevent disk space exhaustion.

---

## 3. Manual Export and Encrypted Backup

Administrators can trigger a manual backup export from the **Settings & Backup** screen:
- Destination: Any user-selected directory (USB flash drive, secondary hard drive, network share).
- Format: SQLite raw file or compressed `.bak` archive.
- Optional Encryption: Encrypted with AES-256 using the administrator's encryption key.

---

## 4. Disaster Recovery & Database Restoration

In the event of hardware failure or operating system corruption:
1. Reinstall the desktop application on the new Windows PC.
2. Open **Settings & Backup** -> **Restore Backup**.
3. Select the `.db` snapshot file.
4. The application executes `VACUUM` and `PRAGMA integrity_check` before replacing the active database.
5. On restart, the sync engine re-queries the central PostgreSQL server starting from the restored cursor, automatically catching up on any transactions created by other registered terminals.
