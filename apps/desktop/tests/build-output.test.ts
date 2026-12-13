/**
 * Регрессия на «чёрное окно»: в Electron приложение открывается через file://,
 * поэтому пути к скриптам и стилям в собранном index.html обязаны быть относительными.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rendererDir = path.join(root, 'dist/renderer');
const htmlPath = path.join(rendererDir, 'index.html');
const mainBundle = path.join(root, 'dist/main/main.js');

const built = fs.existsSync(htmlPath) && fs.existsSync(mainBundle);

describe.skipIf(!built)('собранное приложение', () => {
  const html = built ? fs.readFileSync(htmlPath, 'utf-8') : '';

  it('index.html ссылается на ассеты относительными путями', () => {
    // Абсолютные пути (/assets/...) на file:// указывают в корень диска — это и давало чёрное окно.
    expect(html).not.toMatch(/(src|href)="\/[^/]/);
    expect(html).toMatch(/src="\.\/assets\//);
  });

  it('сборка не использует ES-модули и динамические импорты (их блокирует file://)', () => {
    // Chromium блокирует <script type="module"> через file:// из-за CORS.
    expect(html).not.toMatch(/<script[^>]+type="module"/);
    // Без defer классический скрипт в <head> выполнится до появления #root
    expect(html).toMatch(/<script[^>]+defer[^>]*>/);
    const appJs = path.join(rendererDir, 'assets/app.js');
    expect(fs.existsSync(appJs)).toBe(true);
    const bundle = fs.readFileSync(appJs, 'utf-8');
    expect(bundle).not.toMatch(/\bimport\s*\(/);
    expect(bundle).toContain('createRoot');
  });

  it('все ассеты из index.html существуют на диске', () => {
    const refs = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map(m => m[1]);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(fs.existsSync(path.join(rendererDir, ref)), `нет файла ${ref}`).toBe(true);
    }
  });

  it('main-процесс ищет renderer по пути ../renderer/index.html', () => {
    const bundle = fs.readFileSync(mainBundle, 'utf-8');
    expect(bundle).toContain('"renderer", "index.html"');
  });
});
