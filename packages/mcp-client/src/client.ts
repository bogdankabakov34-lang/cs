import type { McpServerConfig, McpTool, McpResource, McpPrompt, McpLogEntry } from './types.js';
import { decidePermission } from './types.js';

export interface McpConnection {
  config: McpServerConfig;
  listTools(): Promise<McpTool[]>;
  listResources(): Promise<McpResource[]>;
  listPrompts(): Promise<McpPrompt[]>;
  callTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<unknown>;
  close(): Promise<void>;
}
export class McpLog {
  private entries: McpLogEntry[] = [];
  add(serverId: string, kind: McpLogEntry['kind'], message: string, detail?: string): McpLogEntry {
    const e: McpLogEntry = { id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, time: new Date().toISOString(), serverId, kind, message, detail };
    this.entries = [...this.entries.slice(-199), e];
    return e;
  }
  list(): McpLogEntry[] { return [...this.entries]; }
  clear(): void { this.entries = []; }
}
export async function withTimeout<T>(promise: Promise<T>, ms: number, label = 'MCP вызов'): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${label} превысил таймаут ${ms} мс`)), ms); });
  try { return await Promise.race([promise, timeout]); } finally { if (timer) clearTimeout(timer); }
}
/** Безопасный вызов: требует подтверждения, если не auto-approved. Никогда не исполняет код напрямую. */
export async function safeCallTool(
  conn: McpConnection, toolName: string, args: Record<string, unknown>,
  confirm: (toolName: string, args: Record<string, unknown>) => Promise<boolean>,
  signal?: AbortSignal,
): Promise<{ ok: boolean; result?: unknown; error?: string; denied?: boolean }> {
  const decision = decidePermission(conn.config, toolName);
  if (decision === 'deny') return { ok: false, error: 'Инструмент запрещён политикой сервера', denied: true };
  if (decision === 'confirm') {
    const allowed = await confirm(toolName, args);
    if (!allowed) return { ok: false, denied: true, error: 'Пользователь отклонил вызов' };
  }
  try {
    const result = await withTimeout(conn.callTool(toolName, args, signal), conn.config.timeoutMs, `Tool ${toolName}`);
    return { ok: true, result };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Неизвестная ошибка MCP' };
  }
}
