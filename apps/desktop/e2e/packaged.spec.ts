/**
 * Регрессия «чёрный экран в Electron».
 * Проверяем именно собранный интерфейс (dist/renderer/index.html), открытый через file://,
 * потому что в Electron приложение грузится так же, а не через dev-сервер.
 */
import { test, expect } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const htmlPath = path.resolve(__dirname, '../dist/renderer/index.html');

test('собранный интерфейс запускается через file:// и показывает редактор', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push(err.message));

  await page.goto(pathToFileURL(htmlPath).href);

  // На file:// localStorage может быть недоступен, поэтому онбординг пропускаем кликом.
  const skip = page.getByRole('button', { name: 'Пропустить' });
  if (await skip.isVisible().catch(() => false)) await skip.click();

  // Главное: интерфейс отрисован, а не пустое окно
  await expect(page.getByTestId('app')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Сцена пуста')).toBeVisible();

  // Панели редактора на месте
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect(page.getByTestId('timeline-track').or(page.getByText('нет клипа'))).toBeVisible();
  await expect(page.getByTestId('add-box')).toBeVisible();
  await expect(page.getByTestId('import')).toBeVisible();
  await expect(page.getByTestId('export')).toBeVisible();

  // Создание объекта работает и в собранной версии
  await page.getByTestId('add-box').click();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);

  // Фолбэк-сообщение не показано
  await expect(page.locator('#boot-error')).toBeHidden();

  // Никаких ошибок загрузки скриптов
  const scriptErrors = consoleErrors.filter(e => /Failed to load|import|module|CORS|net::ERR_FILE_NOT_FOUND/i.test(e));
  expect(scriptErrors, scriptErrors.join('\n')).toHaveLength(0);
});
