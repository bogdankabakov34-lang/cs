export interface McpConnectResult {
  ok: boolean;
  tools: Array<{ name: string; description?: string; inputSchema?: unknown }>;
  resources: Array<{ uri: string; name?: string }>;
  prompts: Array<{ name: string; description?: string }>;
  error?: string;
}
export interface McpCallResult { ok: boolean; result?: unknown; error?: string; denied?: boolean; }
export interface Mcp3dApi {
  isElectron: true;
  platform: string;
  openProject(): Promise<string | null>;
  saveProject(data: string, filename?: string): Promise<string | null>;
  importFile(): Promise<{ name: string; data: string } | null>;
  exportFile(dataBase64: string, filename: string): Promise<string | null>;
  secretSet(key: string, value: string): Promise<boolean>;
  secretGet(key: string): Promise<string | null>;
  autosaveSave(data: string): Promise<boolean>;
  autosaveLoad(): Promise<string | null>;
  mcpConnect(config: unknown): Promise<McpConnectResult>;
  mcpDisconnect(serverId: string): Promise<{ ok: boolean }>;
  mcpCallTool(req: { serverId: string; tool: string; args: Record<string, unknown>; confirmed: boolean }): Promise<McpCallResult>;
  mcpLog(): Promise<Array<{ time: string; serverId: string; kind: string; message: string }>>;
  onMenuAction?(handler: (action: 'open' | 'save') => void): () => void;
}
declare global {
  interface Window { mcp3d?: Mcp3dApi; }
}
