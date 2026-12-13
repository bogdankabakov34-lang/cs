/**
 * Менеджер MCP-подключений в main-процессе.
 * Тяжёлый SDK грузится динамическим import() (пакет ESM, main собран в CJS; в упакованном
 * приложении esbuild разворачивает его в код, чтобы SDK не зависел от node_modules внутри asar).
 */
import type { McpConnection, McpServerConfig, McpTool, McpResource, McpPrompt } from '@mcp3d/mcp-client';

type McpModule = {
  connectStdio?: (c: McpServerConfig) => Promise<McpConnection>;
  connectRemote?: (c: McpServerConfig) => Promise<McpConnection>;
  decidePermission: (c: McpServerConfig, tool: string) => 'allow' | 'confirm' | 'deny';
  withTimeout: <T>(p: Promise<T>, ms: number, label?: string) => Promise<T>;
  validateServerConfig: (c: McpServerConfig) => string[];
};

interface Session { config: McpServerConfig; conn: McpConnection; }

export interface McpCallRequest { serverId: string; tool: string; args: Record<string, unknown>; confirmed: boolean; }

export class McpManager {
  private sessions = new Map<string, Session>();
  private modulePromise: Promise<McpModule> | null = null;
  private logLines: Array<{ time: string; serverId: string; kind: string; message: string }> = [];

  private log(serverId: string, kind: string, message: string): void {
    this.logLines = [...this.logLines.slice(-199), { time: new Date().toISOString(), serverId, kind, message }];
  }

  private load(): Promise<McpModule> {
    if (!this.modulePromise) {
      this.modulePromise = (async () => {
        const core = await import('@mcp3d/mcp-client');
        const stdio = await import('@mcp3d/mcp-client/stdio');
        return { ...(core as unknown as McpModule), connectStdio: stdio.connectStdio };
      })();
    }
    return this.modulePromise;
  }

  logs(): Array<{ time: string; serverId: string; kind: string; message: string }> { return this.logLines; }

  async connect(config: McpServerConfig): Promise<{ ok: boolean; tools: McpTool[]; resources: McpResource[]; prompts: McpPrompt[]; error?: string }> {
    try {
      const mod = await this.load();
      const errors = mod.validateServerConfig(config);
      if (errors.length) return { ok: false, tools: [], resources: [], prompts: [], error: errors.join('; ') };
      await this.disconnect(config.id);
      const conn = config.transport === 'stdio' ? await mod.connectStdio!(config) : await mod.connectRemote!(config);
      this.sessions.set(config.id, { config, conn });
      const [tools, resources, prompts] = await Promise.all([conn.listTools(), conn.listResources(), conn.listPrompts()]);
      this.log(config.id, 'connect', `Подключено: ${config.name} (${config.transport}), tools: ${tools.length}`);
      return { ok: true, tools, resources, prompts };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Не удалось подключиться';
      this.log(config.id, 'error', message);
      return { ok: false, tools: [], resources: [], prompts: [], error: message };
    }
  }

  async disconnect(serverId: string): Promise<{ ok: boolean }> {
    const s = this.sessions.get(serverId);
    if (!s) return { ok: true };
    this.sessions.delete(serverId);
    try { await s.conn.close(); } catch { /* ignore */ }
    this.log(serverId, 'disconnect', 'Отключено');
    return { ok: true };
  }

  async callTool(req: McpCallRequest): Promise<{ ok: boolean; result?: unknown; error?: string; denied?: boolean }> {
    const session = this.sessions.get(req.serverId);
    if (!session) return { ok: false, error: 'Сервер не подключён' };
    const mod = await this.load();
    const decision = mod.decidePermission(session.config, req.tool);
    if (decision === 'deny') { this.log(req.serverId, 'error', `Запрещено: ${req.tool}`); return { ok: false, denied: true, error: 'Инструмент запрещён настройками сервера' }; }
    if (decision === 'confirm' && !req.confirmed) { this.log(req.serverId, 'error', `Отклонено: ${req.tool}`); return { ok: false, denied: true, error: 'Требуется подтверждение пользователя' }; }
    try {
      this.log(req.serverId, 'call', `Вызов ${req.tool}`);
      const result = await mod.withTimeout(session.conn.callTool(req.tool, req.args), session.config.timeoutMs, `Tool ${req.tool}`);
      this.log(req.serverId, 'info', `${req.tool}: успешно`);
      return { ok: true, result };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Ошибка вызова инструмента';
      this.log(req.serverId, 'error', `${req.tool}: ${message}`);
      return { ok: false, error: message };
    }
  }
}
