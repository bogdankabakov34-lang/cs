import { describe, it, expect, beforeAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectStdio } from '../src/stdio.js';
import { safeCallTool } from '../src/client.js';
import type { McpServerConfig } from '../src/types.js';

const serverPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../examples/mcp-server/dist/index.js');

const config: McpServerConfig = {
  id: 'demo', name: 'demo', transport: 'stdio', command: process.execPath ?? 'node',
  args: [serverPath], autoApproveTools: [], timeoutMs: 15000, enabled: true,
};

describe('demo MCP server over stdio', () => {
  let tools: string[] = [];
  let conn: Awaited<ReturnType<typeof connectStdio>> | null = null;

  beforeAll(async () => {
    conn = await connectStdio(config);
    tools = (await conn.listTools()).map(t => t.name);
  }, 30000);

  it('публикует tools', () => {
    expect(tools).toContain('create_cube');
    expect(tools).toContain('list_scene_objects');
    expect(tools).toContain('export_glb');
  });

  it('не вызывает tool без подтверждения', async () => {
    const result = await safeCallTool(conn!, 'create_cube', { size: 2 }, async () => false);
    expect(result.denied).toBe(true);
    expect(result.ok).toBe(false);
  });

  it('вызывает tool после подтверждения и возвращает результат', async () => {
    const result = await safeCallTool(conn!, 'create_cube', { size: 2, color: '#ff0000' }, async () => true);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result.result)).toContain('Куб');
  });

  it('возвращает ошибку (а не падает) на неизвестном tool', async () => {
    const result = await safeCallTool(conn!, 'nope', {}, async () => true);
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });
});
