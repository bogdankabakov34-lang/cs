import { describe, it, expect } from 'vitest';
import { decidePermission, validateServerConfig } from '../src/types.js';
import { withTimeout, safeCallTool, McpLog } from '../src/client.js';
import type { McpServerConfig, McpConnection } from '../src/types.js';
import type { McpConnection as Conn } from '../src/client.js';

const cfg: McpServerConfig = { id: 's1', name: 'demo', transport: 'stdio', command: 'node', autoApproveTools: ['safe_tool'], timeoutMs: 1000, enabled: true };

describe('mcp-client', () => {
  it('permission: auto-approved', () => { expect(decidePermission(cfg, 'safe_tool')).toBe('allow'); });
  it('permission: confirm by default', () => { expect(decidePermission(cfg, 'danger')).toBe('confirm'); });
  it('validate config', () => {
    expect(validateServerConfig(cfg)).toEqual([]);
    expect(validateServerConfig({ ...cfg, transport: 'stdio', command: '' }).length).toBeGreaterThan(0);
    expect(validateServerConfig({ ...cfg, transport: 'sse', url: '' }).length).toBeGreaterThan(0);
  });
  it('withTimeout rejects', async () => { await expect(withTimeout(new Promise(() => {}), 20)).rejects.toThrow(/таймаут/); });
  it('safeCallTool denies when user rejects', async () => {
    const conn: Conn = { config: cfg, listTools: async () => [], listResources: async () => [], listPrompts: async () => [], callTool: async () => 'ok', close: async () => {} };
    const r = await safeCallTool(conn, 'danger', {}, async () => false);
    expect(r.denied).toBe(true);
  });
  it('safeCallTool allows auto-approved', async () => {
    const conn: Conn = { config: cfg, listTools: async () => [], listResources: async () => [], listPrompts: async () => [], callTool: async () => 'done', close: async () => {} };
    const r = await safeCallTool(conn, 'safe_tool', {}, async () => false);
    expect(r.ok).toBe(true); expect(r.result).toBe('done');
  });
  it('log capped', () => { const l = new McpLog(); for (let i = 0; i < 250; i++) l.add('s1', 'info', `m${i}`); expect(l.list().length).toBeLessThanOrEqual(200); });
});
