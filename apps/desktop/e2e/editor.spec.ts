import { test, expect, type Page } from '@playwright/test';

/** Пропускаем онбординг и начинаем с чистой сцены. */
async function openEditor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('mcp3d_onboarded_v1', '1');
    localStorage.removeItem('mcp3d_autosave');
    localStorage.removeItem('mcp3d_servers');
  });
  await page.goto('/');
  await expect(page.getByTestId('app')).toBeVisible();
  await expect(page.getByTestId('viewport')).toBeVisible();
  await expect(page.getByText('Сцена пуста')).toBeVisible();
}

test('1. создание примитивов, трансформация и материал', async ({ page }) => {
  await openEditor(page);

  await page.getByTestId('add-box').click();
  await page.getByTestId('add-sphere').click();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(2);
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue('Сфера 2');

  const posX = page.getByLabel('Позиция x');
  await posX.fill('2.5');
  await posX.blur();
  await expect(posX).toHaveValue('2.5');

  // undo/redo через кнопки панели
  await page.getByTestId('undo').getByRole('button').click();
  await page.getByTestId('redo').getByRole('button').click();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(2);

  // выбор объекта из outliner
  await page.locator('[data-testid^="obj-"]').first().click();
  await expect(page.getByLabel('Название', { exact: true })).toHaveValue('Куб 1');
  await expect(page.getByLabel('Металличность')).toBeVisible();
});

test('2. удаление требует подтверждения и отменяется', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('add-box').click();

  await page.getByTitle('Удалить').last().click();
  const dialog = page.getByRole('dialog', { name: 'Удалить объект?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);

  await page.getByTitle('Удалить').last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(0);
});

test('3. анимация из двух ключей, воспроизведение и диалог экспорта', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('add-box').click();
  await page.getByRole('button', { name: /Новая анимация/ }).click();

  await page.getByTestId('key-position').click();
  const track = page.getByTestId('timeline-track');
  const box = (await track.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);

  const posY = page.getByLabel('Позиция y');
  await posY.fill('3');
  await posY.blur();
  await page.getByTestId('key-position').click();

  await expect(page.getByTestId('keyframe')).toHaveCount(2);

  await page.getByTestId('play').getByRole('button').click();
  await expect(page.getByTestId('play').getByRole('button')).toContainText('Пауза');

  // экспорт: предупреждение о формате без анимаций
  await page.getByTestId('export').getByRole('button').click();
  const dialog = page.getByRole('dialog', { name: 'Экспорт сцены' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Анимации будут включены/)).toBeVisible();
  await dialog.getByLabel('Формат').selectOption('obj');
  await expect(dialog.getByText(/анимации не поддерживаются/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Отмена' }).click();
});

test('4. автосохранение восстанавливает черновик после перезагрузки', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('mcp3d_onboarded_v1', '1'));
  await page.goto('/');
  await expect(page.getByTestId('app')).toBeVisible();
  await page.getByTestId('add-cylinder').click();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);

  const saved = await page.evaluate(async () => {
    for (let i = 0; i < 40; i++) {
      const raw = localStorage.getItem('mcp3d_autosave');
      if (raw?.includes('Цилиндр')) return raw;
      await new Promise(r => setTimeout(r, 300));
    }
    return localStorage.getItem('mcp3d_autosave');
  });
  expect(saved).toContain('Цилиндр');

  await page.reload();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);
});

test('5. MCP: добавление демо-сервера, попытка подключения и журнал', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('tab-mcp').click();
  await page.getByRole('button', { name: 'Добавить демо-сервер' }).click();
  await expect(page.getByText('Демо MCP-сервер')).toBeVisible();

  await page.getByRole('button', { name: 'Подключить' }).first().click();
  // в браузере stdio недоступен: приложение объясняет это, но не падает
  await expect(page.getByTestId('mcp-log')).toContainText(/stdio|браузер/i);
  await expect(page.getByTestId('app')).toBeVisible();
});

test('6. ошибка импорта не роняет приложение', async ({ page }) => {
  await openEditor(page);
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByTestId('import').getByRole('button').click();
  const chooser = await chooserPromise;
  await chooser.setFiles({ name: 'broken.txt', mimeType: 'text/plain', buffer: Buffer.from('это не 3D-модель') });
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.getByRole('status')).toContainText(/формат|импорт/i);
  await expect(page.getByTestId('app')).toBeVisible();
  await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(0);
});

test('7. параметры формы, деформации, undo/redo и подтверждение сброса', async ({ page }) => {
  await openEditor(page);
  await page.getByTestId('add-box').click();
  const width = page.getByRole('spinbutton', { name: 'Ширина', exact: true });
  await width.fill('2.75');
  await width.press('Enter');
  await expect(width).toHaveValue('2.75');
  await page.getByTestId('undo').getByRole('button').click();
  await expect(width).toHaveValue('1');
  await page.getByTestId('redo').getByRole('button').click();
  await expect(width).toHaveValue('2.75');
  await page.getByRole('spinbutton', { name: 'Сегменты Y', exact: true }).fill('16');
  await page.getByText('Деформация по оси Y', { exact: true }).click();
  const twist = page.getByRole('spinbutton', { name: 'Скручивание, °', exact: true });
  await twist.fill('90');
  await twist.press('Enter');
  await expect(twist).toHaveValue('90');
  await page.getByRole('button', { name: 'Сбросить форму', exact: true }).click();
  let dialog = page.getByRole('dialog', { name: 'Сбросить форму?' });
  await dialog.getByRole('button', { name: 'Отмена', exact: true }).click();
  await expect(width).toHaveValue('2.75');
  await page.getByRole('button', { name: 'Сбросить форму', exact: true }).click();
  dialog = page.getByRole('dialog', { name: 'Сбросить форму?' });
  await dialog.getByRole('button', { name: 'Сбросить форму', exact: true }).click();
  await expect(width).toHaveValue('1');
  await expect(twist).toHaveValue('0');
  // The inspector belongs to the selected object, not the previous mesh.
  await page.getByTestId('add-sphere').click();
  await expect(page.getByRole('spinbutton', { name: 'Радиус', exact: true })).toHaveValue('0.5');
  await expect(width).toHaveCount(0);
});
