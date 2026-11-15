import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@inventory/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@inventory/business-rules': path.resolve(__dirname, 'packages/business-rules/src/index.ts'),
      '@inventory/database-local': path.resolve(__dirname, 'packages/database-local/src/index.ts'),
      '@inventory/database-server': path.resolve(__dirname, 'packages/database-server/src/index.ts'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
    pool: 'threads',
  },
});
