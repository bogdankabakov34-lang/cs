import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import McpPanel, { riskOf } from './McpPanel.js';
import type { Mcp3dApi } from '../electron.js';

const makeApi = (overrides: Partial<Mcp3dApi> = {}): Mcp3dApi => ({
  isElectron: true,
  platform: 'linux',
  openProject: vi.fn(), saveProject: vi.fn(), importFile: vi.fn(), exportFile: vi.fn(),
  secretSet: vi.fn(), secretGet: vi.fn(), autosaveSave: vi.fn(), autosaveLoad: vi.fn(),
  mcpConnect: vi.fn(async () => ({
    ok: true,
    tools: [
      { name: 'create_cube', description: 'Создать куб' },
      { name: 'export_glb', description: 'Экспорт GLB' },
    ],
    resources: [{ uri: 'file://scene', name: 'scene' }],
    prompts: [{ name: 'help', description: 'Подсказка' }],
  })),
  mcpDisconnect: vi.fn(async () => ({ ok: true })),
  mcpCallTool: vi.fn(async () => ({ ok: true, result: { content: [{ type: 'text', text: 'Куб создан: size=2' }] } })),
  mcpLog: vi.fn(async () => []),
  ...overrides,
});

describe('оценка риска инструмента', () => {
  it('определяет низкий, средний и высокий риск', () => {
    expect(riskOf({ name: 'list_scene_objects', description: 'Список объектов' })).toBe('low');
    expect(riskOf({ name: 'create_cube', description: 'Создать куб' })).toBe('medium');
    expect(riskOf({ name: 'run_shell', description: 'Выполнить команду' })).toBe('high');
  });
});

describe('MCP-панель в Electron', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { delete (window as { mcp3d?: unknown }).mcp3d; });

  it('подключается к демо-серверу и показывает tools/resources/prompts', async () => {
    const api = makeApi();
    (window as { mcp3d?: unknown }).mcp3d = api;
    const user = userEvent.setup();
    render(<McpPanel lang="ru" />);
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await user.click(screen.getByRole('button', { name: 'Подключить' }));

    await waitFor(() => expect(api.mcpConnect).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('create_cube')).toBeInTheDocument();
    expect(screen.getByText('export_glb')).toBeInTheDocument();
    expect(screen.getByText(/Подключено/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Ресурсы/ }));
    expect(screen.getByText('scene')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Промпты/ }));
    expect(screen.getByText(/help/)).toBeInTheDocument();
  });

  it('требует подтверждения перед вызовом инструмента', async () => {
    const api = makeApi();
    (window as { mcp3d?: unknown }).mcp3d = api;
    const user = userEvent.setup();
    render(<McpPanel lang="ru" />);
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await user.click(screen.getByRole('button', { name: 'Подключить' }));
    await screen.findByText('create_cube');

    await user.click(screen.getAllByRole('button', { name: 'Вызвать' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Подтвердить вызов инструмента' });
    expect(within(dialog).getByText(/create_cube/)).toBeInTheDocument();
    expect(within(dialog).getByText(/Средний/)).toBeInTheDocument();
    expect(api.mcpCallTool).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Вызвать' }));
    await waitFor(() => expect(api.mcpCallTool).toHaveBeenCalledWith(expect.objectContaining({ tool: 'create_cube', confirmed: true })));
    expect(await screen.findByTestId('mcp-result')).toHaveTextContent('Куб создан');
  });

  it('отмена в диалоге не вызывает инструмент', async () => {
    const api = makeApi();
    (window as { mcp3d?: unknown }).mcp3d = api;
    const user = userEvent.setup();
    render(<McpPanel lang="ru" />);
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await user.click(screen.getByRole('button', { name: 'Подключить' }));
    await screen.findByText('create_cube');
    await user.click(screen.getAllByRole('button', { name: 'Вызвать' })[0]);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(api.mcpCallTool).not.toHaveBeenCalled();
  });

  it('показывает ошибку подключения, не падая', async () => {
    const api = makeApi({ mcpConnect: vi.fn(async () => ({ ok: false, tools: [], resources: [], prompts: [], error: 'Команда не найдена' })) });
    (window as { mcp3d?: unknown }).mcp3d = api;
    const user = userEvent.setup();
    render(<McpPanel lang="ru" />);
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await user.click(screen.getByRole('button', { name: 'Подключить' }));
    await waitFor(() => expect(screen.getByTestId('mcp-log').textContent).toMatch(/Команда не найдена/));
    expect(screen.getAllByText(/Команда не найдена/).length).toBeGreaterThan(0);
  });

  it('сохраняет конфигурацию серверов в localStorage', async () => {
    const user = userEvent.setup();
    render(<McpPanel lang="ru" />);
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await waitFor(() => expect(localStorage.getItem('mcp3d_servers')).toContain('Демо MCP-сервер'));
  });

  it('не отправляет вызов при невалидном JSON аргументов', async () => {
    const api = makeApi();
    (window as { mcp3d?: unknown }).mcp3d = api;
    const user = userEvent.setup();
    render(<McpPanel lang="ru" />);
    await user.click(screen.getByRole('button', { name: /Добавить демо-сервер/ }));
    await user.click(screen.getByRole('button', { name: 'Подключить' }));
    await screen.findByText('create_cube');
    await user.click(screen.getAllByRole('button', { name: 'Вызвать' })[0]);
    const box = await screen.findByLabelText('Аргументы (JSON)');
    await user.clear(box);
    await user.type(box, '{{broken');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Вызвать' }));
    expect(await screen.findByText(/корректным JSON/)).toBeInTheDocument();
    expect(api.mcpCallTool).not.toHaveBeenCalled();
  });
});
