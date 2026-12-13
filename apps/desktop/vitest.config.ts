import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const repo = path.resolve(__dirname, '../..');

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@mcp3d/editor-core': path.join(repo, 'packages/editor-core/src/index.ts'),
      '@mcp3d/exporters': path.join(repo, 'packages/exporters/src/index.ts'),
      '@mcp3d/ui': path.join(repo, 'packages/ui/src/index.tsx'),
      '@mcp3d/mcp-client': path.join(repo, 'packages/mcp-client/src/index.ts'),
    },
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    environment: 'jsdom',
    environmentMatchGlobs: [['tests/**', 'node']],
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    css: false,
    testTimeout: 30_000,
  },
});
