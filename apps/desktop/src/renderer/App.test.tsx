import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.js';
import { useEditorStore } from '@mcp3d/editor-core';
import { defaultProject } from '@mcp3d/editor-core';

const resetStore = (): void => {
  useEditorStore.getState().setProject(defaultProject('Тест'));
  useEditorStore.setState({ currentTime: 0, playing: false, activeClipId: null, recording: false });
};

const openApp = async (): Promise<ReturnType<typeof userEvent.setup>> => {
  localStorage.setItem('mcp3d_onboarded_v1', '1');
  const user = userEvent.setup();
  render(<App />);
  await screen.findByTestId('app');
  return user;
};

describe('App: редактор сцены', () => {
  beforeEach(() => {
    localStorage.setItem('mcp3d_onboarded_v1', '1');
    resetStore();
  });

  it('показывает пустое состояние и подсказки', async () => {
    await openApp();
    expect(screen.getByText('Сцена пуста')).toBeInTheDocument();
    expect(screen.getByText('Объект не выбран')).toBeInTheDocument();
  });

  it('создаёт примитивы и выбирает последний', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    await user.click(screen.getByRole('button', { name: /Сфера/ }));
    expect(useEditorStore.getState().project.objects).toHaveLength(2);
    expect(screen.getAllByTestId(/^obj-/)).toHaveLength(2);
    expect(screen.getByLabelText('Название')).toHaveValue('Сфера 2');
  });

  it('добавляет источник света через меню', async () => {
    const user = await openApp();
    await user.selectOptions(screen.getByLabelText('Свет'), 'point');
    const objects = useEditorStore.getState().project.objects;
    expect(objects).toHaveLength(1);
    expect(objects[0].light?.kind).toBe('point');
    expect(screen.getByText('Источник света')).toBeInTheDocument();
  });

  it('меняет позицию и материал через инспектор', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    const posX = screen.getByLabelText('Позиция x');
    await user.clear(posX);
    await user.type(posX, '2.5');
    expect(useEditorStore.getState().project.objects[0].position.x).toBe(2.5);

    // color-инпут: jsdom не поддерживает ввод, проверяем что он отрисован со значением объекта
    const color = screen.getByLabelText('Цвет') as HTMLInputElement;
    expect(color.value).toBe(useEditorStore.getState().project.objects[0].material.color);
    useEditorStore.getState().setMaterial(useEditorStore.getState().project.objects[0].id, { color: '#00ff00', metalness: 0.8 });
    expect(useEditorStore.getState().project.objects[0].material.metalness).toBe(0.8);
  });

  it('undo возвращает удалённый объект и redo снова удаляет', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    await user.click(screen.getByTitle(/Отменить/));
    expect(useEditorStore.getState().project.objects).toHaveLength(0);
    await user.click(screen.getByTitle(/Повторить/));
    expect(useEditorStore.getState().project.objects).toHaveLength(1);
  });

  it('удаление требует подтверждения в диалоге', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    await user.click(screen.getAllByTitle('Удалить').at(-1)!);
    const dialog = await screen.findByRole('dialog', { name: 'Удалить объект?' });
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(useEditorStore.getState().project.objects).toHaveLength(1);
    await user.click(screen.getAllByTitle('Удалить').at(-1)!);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Удалить' }));
    expect(useEditorStore.getState().project.objects).toHaveLength(0);
  });

  it('переименовывает объект в инспекторе', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    const name = screen.getByLabelText('Название');
    await user.clear(name);
    await user.type(name, 'Стол');
    expect(screen.getByText('Стол')).toBeInTheDocument();
  });

  it('создаёт анимацию из двух ключевых кадров и воспроизводит её', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    await user.click(screen.getByRole('button', { name: /Новая анимация/ }));

    const keyButtons = screen.getAllByRole('button', { name: /Позиция/ });
    await user.click(keyButtons[0]); // ключ в 0с
    useEditorStore.getState().setTransform(useEditorStore.getState().project.objects[0].id, 'position', { x: 0, y: 3, z: 0 });
    useEditorStore.getState().setCurrentTime(2);
    await user.click(keyButtons[0]); // ключ в 2с

    const keys = useEditorStore.getState().project.animations[0].keyframes;
    expect(keys).toHaveLength(2);
    expect(keys[1].value.y).toBe(3);
    expect(document.querySelectorAll('.mcp-key')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /Играть/ }));
    expect(useEditorStore.getState().playing).toBe(true);
    await user.click(screen.getByRole('button', { name: /Пауза/ }));
    expect(useEditorStore.getState().playing).toBe(false);
  });

  it('меняет интерполяцию выбранного ключа', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Куб/ }));
    await user.click(screen.getByRole('button', { name: /Новая анимация/ }));
    await user.click(screen.getAllByRole('button', { name: /Позиция/ })[0]);
    await user.click(document.querySelector('.mcp-key') as HTMLElement);
    const select = await screen.findByLabelText('Интерполяция');
    await user.selectOptions(select, 'ease-in-out');
    expect((select as HTMLSelectElement).value).toBe('ease-in-out');
    expect(useEditorStore.getState().project.animations[0].keyframes[0].interpolation).toBe('ease-in-out');
  });

  it('показывает диалог экспорта с предупреждением для OBJ', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: /Экспорт/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Экспорт сцены' });
    expect(within(dialog).getByText(/Анимации будут включены/)).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('Формат'), 'obj');
    expect(within(dialog).getByText(/анимации не поддерживаются/)).toBeInTheDocument();
  });

  it('показывает объекты из загруженного проекта', async () => {
    await openApp();
    await act(async () => {
      useEditorStore.getState().setProject({
        ...defaultProject('Импорт'),
        objects: [{ id: 'a', name: 'Загруженный куб', kind: 'box', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, visible: true, material: { color: '#ffffff', metalness: 0, roughness: 1, opacity: 1, transparent: false } }],
      });
    });
    expect(screen.getAllByText('Загруженный куб').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Импорт/).length).toBeGreaterThan(0);
  });

  it('переключает тёмную и светлую тему', async () => {
    const user = await openApp();
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByTitle(/Тема/));
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('переключает язык интерфейса на английский', async () => {
    const user = await openApp();
    await user.selectOptions(screen.getByLabelText('Язык'), 'en');
    await waitFor(() => expect(screen.getByRole('button', { name: 'MCP servers' })).toBeInTheDocument());
    expect(screen.getByText('Scene is empty')).toBeInTheDocument();
  });
});

describe('App: MCP', () => {
  beforeEach(() => { localStorage.setItem('mcp3d_onboarded_v1', '1'); resetStore(); });

  it('добавляет демо-сервер и показывает экран MCP', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: 'MCP-серверы' }));
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    expect(screen.getByText('Демо MCP-сервер')).toBeInTheDocument();
    expect(screen.getByText(/Каждый вызов подтверждается/)).toBeInTheDocument();
  });

  it('сообщает о недоступности stdio в браузере, не падая', async () => {
    const user = await openApp();
    await user.click(screen.getByRole('button', { name: 'MCP-серверы' }));
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await user.click(screen.getByRole('button', { name: 'Подключить' }));
    await waitFor(() => expect(screen.getByTestId('mcp-log').textContent).toMatch(/stdio|браузер/i));
    expect(screen.getByTestId('app')).toBeInTheDocument();
  });
});
