// @vitest-environment jsdom
/**
 * Дымовой тест собранного интерфейса: бандл должен реально выполниться и отрисовать
 * приложение, а не оставить пустой #root (симптом чёрного окна в Electron).
 */
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const rendererDir = path.resolve(__dirname, '../dist/renderer');
const appJs = path.join(rendererDir, 'assets/app.js');
const hasBuild = fs.existsSync(appJs);

describe.skipIf(!hasBuild)('собранный интерфейс', () => {
  beforeAll(() => {
    localStorage.setItem('mcp3d_onboarded_v1', '1');
    (window as unknown as { mcp3d: unknown }).mcp3d = {
      platform: 'win32',
      loadProject: async () => null,
      saveProject: async () => null,
      autosaveLoad: async () => null,
      autosaveSave: async () => null,
      importModel: async () => ({ canceled: true }),
      exportModel: async () => ({ canceled: true }),
      onAutosaved: () => () => {},
      onMenuAction: () => () => {},
    };
  });

  it('рендерит приложение в #root', async () => {
    const code = fs.readFileSync(appJs, 'utf-8');
    document.body.innerHTML = '<div id="root"></div>';
    // eslint-disable-next-line no-new-func
    new Function(code)();

    await new Promise(r => setTimeout(r, 300));

    const root = document.getElementById('root');
    expect(root, '#root отсутствует в документе').not.toBeNull();
    expect(root!.childElementCount, 'собранный бандл не отрисовал ни одного элемента').toBeGreaterThan(0);
    expect(root!.querySelector('[data-testid="app"]')).not.toBeNull();
  });
});
