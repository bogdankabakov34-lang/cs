import type { McpServerConfig } from './types.js';
import type { McpConnection } from './client.js';
import { createSdkConnection, type SdkClientLike, type TransportLike } from './sdk.js';

/** Локальные серверы: дочерний процесс через stdio. Только Node/Electron main. */
export async function connectStdio(config: McpServerConfig): Promise<McpConnection> {
  if (!config.command) throw new Error('Не указана команда запуска MCP-сервера');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
  const makeClient = async (): Promise<SdkClientLike> => new Client({ name: 'mcp3d', version: '0.1.0' }) as unknown as SdkClientLike;
  const factory = async (cfg: McpServerConfig): Promise<TransportLike> =>
    new StdioClientTransport({ command: cfg.command!, args: cfg.args ?? [], env: { ...((globalThis as { process?: { env?: Record<string, string> } }).process?.env ?? {}), ...(cfg.env ?? {}) }, stderr: 'pipe' }) as unknown as TransportLike;
  return createSdkConnection(config, factory, makeClient);
}
