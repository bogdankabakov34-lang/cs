import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const repo = path.resolve(__dirname, '../..');

export default defineConfig({
  plugins: [react()],
  root: 'src/renderer',
  // Исходники пакетов подключаются напрямую: dev-режим и сборка не требуют
  // предварительного `pnpm -r build` для внутренних пакетов.
  resolve: {
    alias: {
      '@mcp3d/editor-core': path.join(repo, 'packages/editor-core/src/index.ts'),
      '@mcp3d/exporters': path.join(repo, 'packages/exporters/src/index.ts'),
      '@mcp3d/ui': path.join(repo, 'packages/ui/src/index.tsx'),
      '@mcp3d/mcp-client': path.join(repo, 'packages/mcp-client/src/index.ts'),
    },
  },
  build: { outDir: '../../dist/renderer', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
  server: { host: '0.0.0.0', port: 5173, strictPort: true, fs: { allow: [repo] } },
  preview: { host: '0.0.0.0', port: 4173 },
});
