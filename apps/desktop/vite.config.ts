import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import electron from 'vite-plugin-electron';
import renderer from 'vite-plugin-electron-renderer';
import path from 'path';

// Resolve workspace packages from their TypeScript source so Vite/Rollup
// can process them as ESM rather than consuming the CJS dist output.
const workspaceRoot = path.resolve(__dirname, '../..');

export default defineConfig({
  base: './',
  plugins: [
    react(),
    electron([
      {
        entry: 'electron/main.ts',
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              // Externalize Node-only packages that cannot be bundled for Electron main.
              external: [
                '@libsql/client',
                '@libsql/linux-x64-gnu',
                '@libsql/darwin-x64',
                '@libsql/win32-x64-msvc',
                'electron',
                'argon2',
                'drizzle-orm',
              ],
            },
          },
          resolve: {
            alias: {
              '@inventory/shared': path.resolve(workspaceRoot, 'packages/shared/src/index.ts'),
              '@inventory/business-rules': path.resolve(workspaceRoot, 'packages/business-rules/src/index.ts'),
              '@inventory/database-local': path.resolve(workspaceRoot, 'packages/database-local/src/index.ts'),
            },
          },
        },
      },
      {
        entry: 'electron/preload.ts',
        onstart(options) {
          options.reload();
        },
        vite: {
          build: {
            outDir: 'dist-electron',
            rollupOptions: {
              external: ['electron'],
            },
          },
        },
      },
    ]),
    renderer(),
  ],
  resolve: {
    // Resolve renderer workspace packages from TS source directly.
    // Vite compiles them as ESM, bypassing the CJS dist output.
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@inventory/shared': path.resolve(workspaceRoot, 'packages/shared/src/index.ts'),
    },
  },
  server: {
    port: 5173,
  },
});
