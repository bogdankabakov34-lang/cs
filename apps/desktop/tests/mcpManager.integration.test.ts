/**
 * Проверка главного процесса «как в проде»: собранный esbuild-бандл main-процесса
 * грузит ESM MCP SDK нативным import() и общается с настоящим stdio-сервером.
 * Запускается после `pnpm build:main` (см. scripts.test).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const desktopRoot = path.resolve(here, '..');
const repoRoot = path.resolve(desktopRoot, '../..');
const serverPath = path.join(repoRoot, 'examples/mcp-server/dist/index.js');
const driver = path.join(desktopRoot, 'e2e/drivers/mcpManager.ts');
const bundle = path.join(desktopRoot, 'dist/main/mcpManager.js');

interface Report {
  connected: boolean; tools: string[]; denied: boolean; called: boolean;
  result: string; errorCaseOk: boolean; logs: string[];
}

describe('MCP-менеджер main-процесса (собранный бандл)', () => {
  let report: Report;
  beforeAll(() => {
    if (!fs.existsSync(bundle)) {
      throw new Error('Сначала соберите main-процесс: pnpm --filter @mcp3d/desktop build:main');
    }
    const output = execFileSync(process.execPath, ['--experimental-strip-types', driver, serverPath], {
      cwd: desktopRoot, encoding: 'utf-8', timeout: 60_000,
    });
    report = JSON.parse(output.trim().split('\n').at(-1)!) as Report;
  }, 90_000);

  it('подключается к демо stdio-серверу и получает tools', () => {
    expect(report.connected).toBe(true);
    expect(report.tools).toEqual(expect.arrayContaining(['create_cube', 'list_scene_objects', 'export_glb']));
  });

  it('отказывает в вызове без подтверждения', () => {
    expect(report.denied).toBe(true);
  });

  it('выполняет вызов после подтверждения', () => {
    expect(report.called).toBe(true);
    expect(report.result).toMatch(/Куб создан/);
  });

  it('возвращает ошибку на неверной конфигурации вместо падения', () => {
    expect(report.errorCaseOk).toBe(true);
  });

  it('ведёт журнал connect/call/disconnect', () => {
    expect(report.logs).toContain('connect');
    expect(report.logs).toContain('call');
    expect(report.logs).toContain('disconnect');
  });
});
