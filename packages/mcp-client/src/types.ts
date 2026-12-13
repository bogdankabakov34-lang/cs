export type McpTransportKind = 'stdio' | 'sse' | 'http';
export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransportKind;
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  autoApproveTools: string[];
  timeoutMs: number;
  enabled: boolean;
}
export interface McpTool { name: string; description?: string; inputSchema?: unknown; }
export interface McpResource { uri: string; name?: string; mimeType?: string; }
export interface McpPrompt { name: string; description?: string; }
export interface McpLogEntry { id: string; time: string; serverId: string; kind: 'connect' | 'disconnect' | 'call' | 'error' | 'info'; message: string; detail?: string; }
export type PermissionDecision = 'allow' | 'confirm' | 'deny';
export function decidePermission(config: McpServerConfig, toolName: string): PermissionDecision {
  if (config.autoApproveTools.includes(toolName)) return 'allow';
  if (config.autoApproveTools.includes('*')) return 'allow';
  return 'confirm';
}
export function validateServerConfig(c: McpServerConfig): string[] {
  const errs: string[] = [];
  if (!c.name.trim()) errs.push('Название сервера обязательно');
  if (c.transport === 'stdio' && !c.command?.trim()) errs.push('Для stdio нужна команда');
  if ((c.transport === 'sse' || c.transport === 'http') && !c.url?.trim()) errs.push('Для SSE/HTTP нужен URL');
  if (c.timeoutMs <= 0) errs.push('Таймаут должен быть > 0');
  return errs;
}
