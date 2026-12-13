export const IPC = {
  openProject: 'project:open',
  saveProject: 'project:save',
  saveProjectAs: 'project:saveAs',
  importFile: 'file:import',
  exportFile: 'file:export',
  mcpConnect: 'mcp:connect',
  mcpDisconnect: 'mcp:disconnect',
  mcpListTools: 'mcp:listTools',
  mcpListResources: 'mcp:listResources',
  mcpListPrompts: 'mcp:listPrompts',
  mcpCallTool: 'mcp:callTool',
  mcpLog: 'mcp:log',
  secretSet: 'secret:set',
  secretGet: 'secret:get',
  autosaveLoad: 'autosave:load',
  autosaveSave: 'autosave:save',
} as const;
export interface McpServerPayload { id: string; name: string; transport: 'stdio' | 'sse' | 'http'; command?: string; args?: string[]; url?: string; env?: Record<string, string>; autoApproveTools: string[]; timeoutMs: number; enabled: boolean; }
