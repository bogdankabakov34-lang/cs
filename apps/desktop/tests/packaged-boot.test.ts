// @vitest-environment jsdom
/**
 * Дымовой тест собранного интерфейса: бандл должен реально выполниться и отрисовать
 * приложение, а не оставить пустой #root (симптом чёрного окна в Electron).
 *
 * Второй сценарий воспроизводит поведение file://: обращение к localStorage бросает
 * SecurityError. Раньше из-за этого приложение падало до первой отрисовки.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const appJs = path.resolve(__dirname, '../dist/renderer/assets/app.js');
const hasBuild = fs.existsSync(appJs);

function stubPreload(overrides: Record<string, unknown> = {}) {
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
    ...overrides,
  };
}

/** Выполняет собранный бандл так же, как это сделает браузер при загрузке скрипта. */
function bootBundle() {
  document.body.innerHTML = '<div id="root"></div>';
  // eslint-disable-next-line no-new-func
  new Function(fs.readFileSync(appJs, 'utf-8'))();
}

const root = () => document.getElementById('root')!;
const waitForRender = () => new Promise(r => setTimeout(r, 400));

describe.skipIf(!hasBuild)('собранный интерфейс', () => {
  it('рендерит приложение в #root', async () => {
    stubPreload();
    localStorage.clear();
    localStorage.setItem('mcp3d_onboarded_v1', '1');
    bootBundle();
    await waitForRender();

    expect(root().childElementCount, 'собранный бандл не отрисовал ни одного элемента').toBeGreaterThan(0);
    expect(root().querySelector('[data-testid="app"]')).not.toBeNull();
  });

  it('работает на file://, где localStorage недоступен (SecurityError)', async () => {
    stubPreload();
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); },
    });
    try {
      expect(() => window.localStorage).toThrow();
      bootBundle();
      await waitForRender();

      expect(root().querySelector('[data-testid="app"]')).not.toBeNull();
      // Данные в памяти: автосохранение не должно ломать интерфейс
      expect(root().querySelector('[data-testid="viewport"]')).not.toBeNull();
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original);
      else delete (window as unknown as { localStorage?: unknown }).localStorage;
    }
  });
});
