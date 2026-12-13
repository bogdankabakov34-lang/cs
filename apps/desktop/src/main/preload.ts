import { contextBridge, ipcRenderer } from 'electron';
import { IPC } from '../shared/ipc.js';

const api = {
  isElectron: true as const,
  platform: process.platform,
  openProject: (): Promise<string | null> => ipcRenderer.invoke(IPC.openProject),
  saveProject: (data: string, filename?: string): Promise<string | null> => ipcRenderer.invoke(IPC.saveProject, data, filename),
  importFile: (): Promise<{ name: string; data: string } | null> => ipcRenderer.invoke(IPC.importFile),
  exportFile: (dataBase64: string, filename: string): Promise<string | null> => ipcRenderer.invoke(IPC.exportFile, dataBase64, filename),
  secretSet: (key: string, value: string): Promise<boolean> => ipcRenderer.invoke(IPC.secretSet, key, value),
  secretGet: (key: string): Promise<string | null> => ipcRenderer.invoke(IPC.secretGet, key),
  autosaveSave: (data: string): Promise<boolean> => ipcRenderer.invoke(IPC.autosaveSave, data),
  autosaveLoad: (): Promise<string | null> => ipcRenderer.invoke(IPC.autosaveLoad),
  mcpConnect: (cfg: unknown): Promise<unknown> => ipcRenderer.invoke(IPC.mcpConnect, cfg),
  mcpDisconnect: (serverId: string): Promise<unknown> => ipcRenderer.invoke(IPC.mcpDisconnect, serverId),
  mcpCallTool: (req: unknown): Promise<unknown> => ipcRenderer.invoke(IPC.mcpCallTool, req),
  mcpLog: (): Promise<unknown> => ipcRenderer.invoke(IPC.mcpLog),
  onMenuAction: (handler: (action: 'open' | 'save') => void): (() => void) => {
    const listener = (_e: unknown, action: 'open' | 'save') => handler(action);
    ipcRenderer.on(IPC.menuOpenProject, () => listener(null, 'open'));
    ipcRenderer.on(IPC.menuSaveProject, () => listener(null, 'save'));
    return () => {
      ipcRenderer.removeAllListeners(IPC.menuOpenProject);
      ipcRenderer.removeAllListeners(IPC.menuSaveProject);
    };
  },
};
contextBridge.exposeInMainWorld('mcp3d', api);
export type Mcp3dApi = typeof api;
