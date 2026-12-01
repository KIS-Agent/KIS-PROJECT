import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { safeStorage } from 'electron';

export interface DeviceConfig {
  deviceCode: string;
  deviceName: string;
  apiUrl: string;
  encryptedToken?: string;
  plainTokenFallback?: string;
}

export class DeviceConfigStore {
  private filePath: string;
  private config: DeviceConfig;

  constructor(userDataDir: string, defaultApiUrl: string, envDeviceCode?: string) {
    this.filePath = path.join(userDataDir, 'device-config.json');
    this.config = this.loadOrInit(defaultApiUrl, envDeviceCode);
  }

  private loadOrInit(defaultApiUrl: string, envDeviceCode?: string): DeviceConfig {
    let parsed: Partial<DeviceConfig> = {};
    if (fs.existsSync(this.filePath)) {
      try {
        parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
      } catch {
        parsed = {};
      }
    }

    const generatedCode = `PC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const config: DeviceConfig = {
      deviceCode: envDeviceCode || parsed.deviceCode || generatedCode,
      deviceName: parsed.deviceName || os.hostname() || 'Windows Workstation',
      apiUrl: parsed.apiUrl !== undefined ? parsed.apiUrl : defaultApiUrl,
      encryptedToken: parsed.encryptedToken,
      plainTokenFallback: parsed.plainTokenFallback,
    };

    this.save(config);
    return config;
  }

  private save(cfg: DeviceConfig = this.config): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(this.filePath, JSON.stringify(cfg, null, 2), 'utf-8');
  }

  getDeviceCode(): string {
    return this.config.deviceCode;
  }

  getDeviceName(): string {
    return this.config.deviceName;
  }

  getApiUrl(): string {
    return this.config.apiUrl;
  }

  setApiUrl(url: string): void {
    this.config.apiUrl = url.trim().replace(/\/+$/, '');
    this.save();
  }

  setToken(token: string | undefined): void {
    if (!token) {
      delete this.config.encryptedToken;
      delete this.config.plainTokenFallback;
      this.save();
      return;
    }

    if (safeStorage.isEncryptionAvailable()) {
      const buf = safeStorage.encryptString(token);
      this.config.encryptedToken = buf.toString('base64');
      delete this.config.plainTokenFallback;
    } else {
      this.config.plainTokenFallback = token;
    }
    this.save();
  }

  getToken(): string | undefined {
    if (this.config.encryptedToken && safeStorage.isEncryptionAvailable()) {
      try {
        const buf = Buffer.from(this.config.encryptedToken, 'base64');
        return safeStorage.decryptString(buf);
      } catch {
        return undefined;
      }
    }
    return this.config.plainTokenFallback;
  }
}
