import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    // Тесты пакета используют исходники зависимых пакетов, а не собранный dist:
    // прогон работает на чистом клоне после `pnpm install`.
    alias: {
      '@mcp3d/editor-core': path.resolve(__dirname, '../editor-core/src/index.ts'),
    },
  },
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
});
