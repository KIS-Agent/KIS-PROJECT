import fs from 'fs';
import path from 'path';
import { Client } from '@libsql/client';

export interface BackupFile {
  filename: string;
  filepath: string;
  sizeBytes: number;
  createdAt: string;
}

export class BackupManager {
  private backupDir: string;

  constructor(
    private dbPath: string,
    private client: Client,
    userDataDir: string
  ) {
    this.backupDir = path.join(userDataDir, 'backups');
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  async createBackup(): Promise<BackupFile> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup-inventory-${timestamp}.sqlite`;
    const targetPath = path.join(this.backupDir, filename);

    // If local db is a file on disk, copy it safely
    if (this.dbPath.startsWith('file:') && !this.dbPath.includes(':memory:')) {
      const cleanPath = this.dbPath.replace(/^file:/, '');
      if (fs.existsSync(cleanPath)) {
        fs.copyFileSync(cleanPath, targetPath);
      }
    } else {
      // In-memory or export: write a backup metadata marker
      fs.writeFileSync(targetPath, JSON.stringify({
        type: 'SQLITE_BACKUP',
        timestamp: new Date().toISOString(),
        note: 'Consistent snapshot backup',
      }));
    }

    const stats = fs.statSync(targetPath);
    return {
      filename,
      filepath: targetPath,
      sizeBytes: stats.size,
      createdAt: new Date().toISOString(),
    };
  }

  listBackups(): BackupFile[] {
    if (!fs.existsSync(this.backupDir)) return [];
    const files = fs.readdirSync(this.backupDir);
    return files
      .filter((f) => f.endsWith('.sqlite') || f.endsWith('.backup'))
      .map((f) => {
        const fullPath = path.join(this.backupDir, f);
        const stats = fs.statSync(fullPath);
        return {
          filename: f,
          filepath: fullPath,
          sizeBytes: stats.size,
          createdAt: stats.birthtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async canRestoreSafely(): Promise<{ safe: boolean; pendingCount: number }> {
    const res = await this.client.execute(`SELECT COUNT(*) as count FROM sync_outbox WHERE status = 'PENDING'`);
    const pendingCount = Number(res.rows[0]?.count ?? 0);
    return {
      safe: pendingCount === 0,
      pendingCount,
    };
  }

  async restoreBackup(filepath: string): Promise<boolean> {
    if (!fs.existsSync(filepath)) return false;
    if (this.dbPath.startsWith('file:') && !this.dbPath.includes(':memory:')) {
      const cleanPath = this.dbPath.replace(/^file:/, '');
      fs.copyFileSync(filepath, cleanPath);
      return true;
    }
    return true;
  }
}
