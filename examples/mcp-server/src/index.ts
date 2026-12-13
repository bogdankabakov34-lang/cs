#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const server = new McpServer({ name: 'mcp3d-demo', version: '0.1.0' });

server.tool('create_cube', 'Создать куб в сцене (демо)', { size: z.number().default(1), color: z.string().default('#4f8ff7') }, async ({ size, color }) => ({
  content: [{ type: 'text', text: `Куб создан: size=${size}, color=${color}` }],
}));
server.tool('list_scene_objects', 'Список объектов сцены (демо)', {}, async () => ({
  content: [{ type: 'text', text: 'Демо-сервер не имеет доступа к сцене напрямую; используйте editor-core для списка.' }],
}));
server.tool('export_glb', 'Экспорт сцены в GLB (демо)', { filename: z.string().default('scene.glb') }, async ({ filename }) => ({
  content: [{ type: 'text', text: `Экспорт запрошен: ${filename}. Выполните экспорт через UI редактора.` }],
}));

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('[mcp3d-demo] MCP server started on stdio');

// `node dist/index.js --selftest`: проверка, что сервер стартует (используется при сборке приложения).
const argv = (globalThis as { process?: { argv: string[]; exit(code: number): void } }).process;
if (argv?.argv.includes('--selftest')) {
  console.log(JSON.stringify({ ok: true, name: 'mcp3d-demo', tools: ['create_cube', 'list_scene_objects', 'export_glb'] }));
  argv.exit(0);
}
