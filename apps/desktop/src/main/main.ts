import { app, BrowserWindow, ipcMain, dialog, safeStorage, shell } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import { IPC } from '../shared/ipc.js';
import { McpManager } from './mcpManager.js';
import type { McpServerConfig } from '@mcp3d/mcp-client';

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;
const mainDir = __dirname;
let win: BrowserWindow | null = null;
const secrets = new Map<string, string>();
const mcp = new McpManager();
const autosavePath = (): string => path.join(app.getPath('userData'), 'autosave.json');

/**
 * Демо-сервер берётся из ресурсов приложения (extraResources), чтобы кнопка «Добавить демо-сервер»
 * работала без репозитория. Остальные stdio-серверы запускаются как указано пользователем.
 */
function resolveDemoServer(cfg: McpServerConfig): McpServerConfig {
  if (cfg.transport !== 'stdio' || path.basename(cfg.command ?? '') !== 'node') return cfg;
  const args = cfg.args ?? [];
  const demoArg = args.find(a => a.includes('examples/mcp-server'));
  if (!demoArg) return cfg;
  const bundled = path.join(process.resourcesPath, 'examples', 'mcp-server', 'index.js');
  const resolved = bundled && fsSync.existsSync(bundled)
    ? bundled
    : path.resolve(process.cwd(), demoArg);
  return { ...cfg, command: process.execPath, args: args.map(a => (a === demoArg ? resolved : a)) };
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1024, minHeight: 640, show: false,
    backgroundColor: '#0b0b0f', title: 'MCP3D',
    webPreferences: { preload: path.join(mainDir, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.once('ready-to-show', () => win?.show());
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
    const resolved = resolveDemoServer(cfg);
    return mcp.connect(resolved);
  });
  ipcMain.handle(IPC.mcpDisconnect, async (_e, serverId: string) => mcp.disconnect(serverId));
  ipcMain.handle(IPC.mcpCallTool, async (_e, req: { serverId: string; tool: string; args: Record<string, unknown>; confirmed: boolean }) => mcp.callTool(req));
  ipcMain.handle(IPC.mcpLog, async () => mcp.logs());
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

void app.whenReady().then(() => { registerIpc(); createWindow(); });
