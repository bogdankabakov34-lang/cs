import { app, BrowserWindow, ipcMain, dialog, safeStorage, shell, Menu, type MenuItemConstructorOptions } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { IPC } from '../shared/ipc.js';
import { McpManager } from './mcpManager.js';
import { resolveDemoServer } from './demoServer.js';
import type { McpServerConfig } from '@mcp3d/mcp-client';

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

// На машинах без рабочего GPU (RDP, старые драйверы, виртуальные машины) Chromium отключает WebGL,
// и 3D-вьюпорт остался бы пустым. Программный рендеринг даёт рабочий редактор даже там.
// Переопределяется переменной MCP3D_SOFTWARE_RENDERING=0 для отладки на реальной видеокарте.
if (process.env.MCP3D_SOFTWARE_RENDERING !== '0') {
  app.commandLine.appendSwitch('enable-unsafe-swiftshader');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
}
const mainDir = __dirname;
let win: BrowserWindow | null = null;
const secrets = new Map<string, string>();
const mcp = new McpManager();
const autosavePath = (): string => path.join(app.getPath('userData'), 'autosave.json');

/** Меню на русском: дефолтное английское меню Electron путает новичков. */
function buildMenu(): void {
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'Файл',
      submenu: [
        { label: 'Открыть проект…', accelerator: 'CmdOrCtrl+O', click: () => win?.webContents.send(IPC.menuOpenProject) },
        { label: 'Сохранить', accelerator: 'CmdOrCtrl+S', click: () => win?.webContents.send(IPC.menuSaveProject) },
        { type: 'separator' },
        { label: 'Выход', role: 'quit' },
      ],
    },
    {
      label: 'Правка',
      submenu: [
        { label: 'Отменить', role: 'undo' },
        { label: 'Повторить', role: 'redo' },
        { type: 'separator' },
        { label: 'Вырезать', role: 'cut' },
        { label: 'Копировать', role: 'copy' },
        { label: 'Вставить', role: 'paste' },
        { label: 'Выделить всё', role: 'selectAll' },
      ],
    },
    {
      label: 'Вид',
      submenu: [
        { label: 'Обновить', role: 'reload' },
        { label: 'Увеличить', role: 'zoomIn' },
        { label: 'Уменьшить', role: 'zoomOut' },
        { label: 'Сбросить масштаб', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'Инструменты разработчика', role: 'toggleDevTools' },
        { label: 'Полный экран', role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Справка',
      submenu: [
        {
          label: 'Открыть папку журналов',
          click: () => { void shell.openPath(app.getPath('logs')); },
        },
        {
          label: 'О MCP3D',
          click: () => { void dialog.showMessageBox({ title: 'MCP3D', message: `MCP3D ${app.getVersion()}`, detail: '3D-редактор для новичков с поддержкой MCP-серверов.' }); },
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, show: false,
    backgroundColor: '#0b0b0f', title: 'MCP3D',
    webPreferences: { preload: path.join(mainDir, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once('ready-to-show', () => win?.show());
  win.webContents.on('did-fail-load', (_e, code, description, url) => {
    console.error(`[mcp3d] Не удалось загрузить интерфейс (${code}): ${description} — ${url}`);
  });
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error(`[mcp3d] Процесс интерфейса завершился: ${details.reason}`);
  });
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) console.error('[renderer]', message);
  });
  if (isDev) void win.loadURL(process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173');
  else void win.loadFile(path.join(mainDir, '..', 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) void shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}

function registerIpc(): void {
  ipcMain.handle(IPC.openProject, async () => {
    if (!win) return null;
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'MCP3D проект', extensions: ['json', 'mcp3d'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    try { return await fs.readFile(r.filePaths[0], 'utf-8'); }
    catch { throw new Error('Не удалось прочитать файл проекта'); }
  });
  ipcMain.handle(IPC.saveProject, async (_e, data: string, filename?: string) => {
    if (!win) return null;
    const r = await dialog.showSaveDialog(win, { defaultPath: filename ?? 'project.mcp3d.json', filters: [{ name: 'MCP3D проект', extensions: ['json'] }] });
    if (r.canceled || !r.filePath) return null;
    await fs.writeFile(r.filePath, data, 'utf-8');
    return r.filePath;
  });
  ipcMain.handle(IPC.importFile, async () => {
    if (!win) return null;
    const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: '3D-модели', extensions: ['glb', 'gltf', 'obj', 'stl'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    const buf = await fs.readFile(r.filePaths[0]);
    return { name: path.basename(r.filePaths[0]), data: buf.toString('base64') };
  });
  ipcMain.handle(IPC.exportFile, async (_e, dataBase64: string, filename: string) => {
    if (!win) return null;
    const ext = path.extname(filename).replace('.', '') || 'bin';
    const r = await dialog.showSaveDialog(win, { defaultPath: filename, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (r.canceled || !r.filePath) return null;
    await fs.writeFile(r.filePath, Buffer.from(dataBase64, 'base64'));
    return r.filePath;
  });
  ipcMain.handle(IPC.secretSet, async (_e, key: string, value: string) => {
    if (safeStorage.isEncryptionAvailable()) secrets.set(key, `enc:${safeStorage.encryptString(value).toString('base64')}`);
    else secrets.set(key, `plain:${value}`);
    return true;
  });
  ipcMain.handle(IPC.secretGet, async (_e, key: string) => {
    const v = secrets.get(key);
    if (!v) return null;
    try {
      if (v.startsWith('enc:')) return safeStorage.decryptString(Buffer.from(v.slice(4), 'base64'));
      return v.slice(6);
    } catch { return null; }
  });
  ipcMain.handle(IPC.autosaveSave, async (_e, data: string) => { await fs.writeFile(autosavePath(), data, 'utf-8'); return true; });
  ipcMain.handle(IPC.autosaveLoad, async () => { try { return await fs.readFile(autosavePath(), 'utf-8'); } catch { return null; } });

  ipcMain.handle(IPC.mcpConnect, async (_e, cfg: McpServerConfig) => {
    const resolved = resolveDemoServer(cfg, { resourcesPath: process.resourcesPath, execPath: process.execPath, cwd: process.cwd() });
    return mcp.connect(resolved);
  });
  ipcMain.handle(IPC.mcpDisconnect, async (_e, serverId: string) => mcp.disconnect(serverId));
  ipcMain.handle(IPC.mcpCallTool, async (_e, req: { serverId: string; tool: string; args: Record<string, unknown>; confirmed: boolean }) => mcp.callTool(req));
  ipcMain.handle(IPC.mcpLog, async () => mcp.logs());
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

// Ни одно необработанное исключение в main не должно оставлять пользователя с чёрным окном.
process.on('uncaughtException', (error) => {
  console.error('[mcp3d] Необработанная ошибка main-процесса:', error);
  dialog.showErrorBox('MCP3D', `Произошла ошибка: ${error.message}`);
});
process.on('unhandledRejection', (reason) => {
  console.error('[mcp3d] Необработанное отклонение промиса:', reason);
});

void app.whenReady().then(() => {
  registerIpc();
  buildMenu();
  createWindow();
}).catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('[mcp3d] Не удалось запустить приложение:', error);
  dialog.showErrorBox('MCP3D', `Не удалось запустить приложение: ${message}`);
});
