import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

const repo = path.resolve(__dirname, '../..');

/**
 * Electron грузит интерфейс через file://, где Chromium блокирует <script type="module">
 * (CORS для ES-модулей). Поэтому сборка делает один классический IIFE-бандл: снимаем
 * type="module" и обязательно ставим defer — без него скрипт в <head> выполнится до
 * появления #root и React упадёт с «Root element not found».
 */
function classicScriptForFileProtocol(): Plugin {
  return {
    name: 'mcp3d-classic-script',
    apply: 'build',
    enforce: 'post',
    transformIndexHtml(html: string) {
      return html.replace(/<script([^>]*?)>/g, (tag, attrs: string) => {
        if (!/\ssrc=/.test(attrs)) return tag;
        const cleaned = attrs
          .replace(/\s+type="module"/g, '')
          .replace(/\s+crossorigin(?=[\s>]|$)/g, '');
        return `<script${cleaned}${/\sdefer(\s|$)/.test(cleaned) ? '' : ' defer'}>`;
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), classicScriptForFileProtocol()],
  root: 'src/renderer',
  base: './',
  resolve: {
    alias: {
      '@mcp3d/editor-core': path.join(repo, 'packages/editor-core/src/index.ts'),
      '@mcp3d/exporters': path.join(repo, 'packages/exporters/src/index.ts'),
      '@mcp3d/ui': path.join(repo, 'packages/ui/src/index.tsx'),
      '@mcp3d/mcp-client': path.join(repo, 'packages/mcp-client/src/index.ts'),
    },
  },
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    modulePreload: false,
    rollupOptions: {
      output: { format: 'iife', inlineDynamicImports: true, entryFileNames: 'assets/app.js', assetFileNames: 'assets/[name][extname]' },
    },
  },
  server: { host: '0.0.0.0', port: 5173, strictPort: true, fs: { allow: [repo] } },
  preview: { host: '0.0.0.0', port: 4173 },
});
