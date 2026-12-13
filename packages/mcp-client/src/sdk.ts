import type { McpServerConfig, McpTool, McpResource, McpPrompt } from './types.js';
import type { McpConnection } from './client.js';

/**
 * Универсальная обёртка над официальным MCP SDK.
 * Транспорт создаётся снаружи: браузер/рендерер умеет SSE и HTTP, Node/main — ещё и stdio.
 * Поэтому модуль не импортирует node-зависимости и безопасен для бандла рендерера.
 */
export interface TransportLike {
  start(): Promise<void>;
  close(): Promise<void>;
}

export interface SdkClientLike {
  connect(transport: unknown): Promise<void>;
  listTools(): Promise<{ tools: Array<{ name: string; description?: string; inputSchema?: unknown }> }>;
  listResources(): Promise<{ resources: Array<{ uri: string; name?: string; mimeType?: string }> }>;
  listPrompts(): Promise<{ prompts: Array<{ name: string; description?: string }> }>;
  callTool(params: { name: string; arguments: Record<string, unknown> }): Promise<unknown>;
  close(): Promise<void>;
}

export type TransportFactory = (config: McpServerConfig) => Promise<TransportLike>;

export async function createSdkConnection(config: McpServerConfig, factory: TransportFactory, makeClient: () => Promise<SdkClientLike>): Promise<McpConnection> {
  const client = await makeClient();
  const transport = await factory(config);
  await client.connect(transport);
  return {
    config,
    async listTools(): Promise<McpTool[]> {
      const res = await client.listTools();
      return (res.tools ?? []).map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
    },
    async listResources(): Promise<McpResource[]> {
      try { const res = await client.listResources(); return res.resources ?? []; } catch { return []; }
    },
    async listPrompts(): Promise<McpPrompt[]> {
      try { const res = await client.listPrompts(); return res.prompts ?? []; } catch { return []; }
    },
    callTool: (name, args) => client.callTool({ name, arguments: args }),
    async close() { try { await client.close(); } catch { /* transport may already be closed */ } try { await transport.close(); } catch { /* ignore */ } },
  };
}
