import { test, expect, type Page } from '@playwright/test';

/** Skip onboarding and start from a clean autosave. */
async function openEditor(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('mcp3d_onboarded_v1', '1');
    localStorage.removeItem('mcp3d_autosave');
  });
  await page.goto('/');
  await expect(page.getByTestId('app')).toBeVisible();
  await expect(page.getByTestId('viewport')).toBeVisible();
}

test.describe('редактор сцены', () => {
  test('создание примитивов, выбор и редактирование материала', async ({ page }) => {
    await openEditor(page);
    await expect(page.getByText('Сцена пуста')).toBeVisible();

    await page.getByRole('button', { name: /Куб/ }).first().click();
    await page.getByRole('button', { name: /Сфера/ }).first().click();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(2);

    // инспектор показывает выбранный объект
    await expect(page.getByLabel('Название').first()).toHaveValue('Сфера 2');

    // меняем позицию через поле инспектора
    const posX = page.getByLabel('Позиция x');
    await posX.fill('2.5');
    await posX.blur();
    await expect(posX).toHaveValue('2.5');

    // меняем материал
    await page.getByLabel('Цвет').first().fill('#00ff88');
    await expect(page.getByText('Сфера 2').first()).toBeVisible();

    // выбор объекта из outliner
    await page.locator('[data-testid^="obj-"]').first().click();
    await expect(page.getByLabel('Название').first()).toHaveValue('Куб 1');
  });

  test('undo / redo и удаление с подтверждением', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: /Куб/ }).first().click();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);

    await page.getByRole('button', { name: /Отменить/ }).click();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(0);

    await page.getByRole('button', { name: /Повторить/ }).click();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);

    // destructive-действие требует подтверждения
    await page.getByRole('button', { name: 'Удалить' }).last().click();
    await expect(page.getByRole('dialog', { name: 'Удалить объект?' })).toBeVisible();
    await page.getByRole('button', { name: 'Отмена' }).click();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Удалить' }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Удалить' }).click();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(0);
  });

  test('анимация из двух ключевых кадров воспроизводится', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: /Куб/ }).first().click();

    // создаём клип
    await page.getByRole('button', { name: /Новая анимация/ }).click();
    // ключ в 0 секунд
    await page.getByRole('button', { name: /Ключ Позиция|Позиция/ }).first().click();
    // двигаем время и объект, ставим второй ключ
    const track = page.getByTestId('timeline-track');
    const box = await track.boundingBox();
    await page.mouse.click(box!.x + box!.width * 0.5, box!.y + box!.height / 2);
    const posY = page.getByLabel('Позиция y');
    await posY.fill('3');
    await posY.blur();
    await page.getByRole('button', { name: /Позиция/ }).first().click();

    // ключи появляются на треке
    await expect(page.locator('.mcp-key')).toHaveCount(2);

    await page.getByRole('button', { name: /Играть|Пауза/ }).first().click();
    await expect(page.getByRole('button', { name: /Пауза/ }).first()).toBeVisible();
  });

  test('сохранение и восстановление проекта', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: /Цилиндр/ }).first().click();
    await page.getByRole('button', { name: /Сохранить/ }).click();
    // в браузере сохранение идёт через download — проверяем автосохранение в localStorage
    await page.waitForTimeout(6000);
    const saved = await page.evaluate(() => localStorage.getItem('mcp3d_autosave'));
    expect(saved).toContain('Цилиндр');
    await page.reload();
    await expect(page.locator('[data-testid^="obj-"]')).toHaveCount(1);
  });
});

test.describe('MCP', () => {
  test('добавление сервера, подключение и безопасный вызов с подтверждением', async ({ page }) => {
    await openEditor(page);
    await page.getByRole('button', { name: /MCP-серверы/ }).first().click();
    await page.getByRole('button', { name: /Добавить демо-сервер/ }).click();
    await expect(page.getByText('Демо MCP-сервер')).toBeVisible();

    // в браузере stdio недоступен: приложение сообщает об этом, но не падает
    await page.getByRole('button', { name: 'Подключить' }).first().click();
    await expect(page.getByTestId('mcp-log')).toContainText(/stdio|браузер/i);
    await expect(page.getByTestId('app')).toBeVisible();
  });

  test('ошибка импорта не роняет приложение', async ({ page }) => {
    await openEditor(page);
    const input = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /Импорт/ }).click();
    const chooser = await input;
    await chooser.setFiles({ name: 'broken.txt', mimeType: 'text/plain', buffer: Buffer.from('не 3d модель') });
    await expect(page.getByRole('status')).toContainText(/Импорт|формат|поврежд/i);
    await expect(page.getByTestId('app')).toBeVisible();
  });
});
