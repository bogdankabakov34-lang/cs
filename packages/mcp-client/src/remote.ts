import type { McpServerConfig } from './types.js';
import type { McpConnection } from './client.js';
import { createSdkConnection, type SdkClientLike, type TransportLike } from './sdk.js';

/** Удалённые серверы: SSE (legacy) и Streamable HTTP. Работает и в браузере, и в Electron. */
export async function connectRemote(config: McpServerConfig): Promise<McpConnection> {
  if (!config.url) throw new Error('Не указан URL MCP-сервера');
  const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
  const { SSEClientTransport } = await import('@modelcontextprotocol/sdk/client/sse.js');
  const { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const makeClient = async (): Promise<SdkClientLike> => new Client({ name: 'mcp3d', version: '0.1.0' }) as unknown as SdkClientLike;
  const params = { requestInit: config.headers ? { headers: config.headers } : undefined };
  const factory = async (cfg: McpServerConfig): Promise<TransportLike> => {
    const url = new URL(cfg.url!);
    return (cfg.transport === 'sse'
      ? new SSEClientTransport(url, params)
      : new StreamableHTTPClientTransport(url, params)) as unknown as TransportLike;
  };
  return createSdkConnection(config, factory, makeClient);
}
