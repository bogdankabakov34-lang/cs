// Драйвер: использует собранный бандл main-процесса так же, как Electron, но без окна.
// Обычный ESM (.mjs) — работает на Node 20 без экспериментальных флагов.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { McpManager } = require('../../dist/main/mcpManager.js');

const serverPath = process.argv[2];
const manager = new McpManager();
const config = {
  id: 'demo', name: 'Демо', transport: 'stdio', command: process.execPath,
  args: [serverPath], autoApproveTools: [], timeoutMs: 20000, enabled: true,
};

const connectResult = await manager.connect(config);
const denied = await manager.callTool({ serverId: 'demo', tool: 'create_cube', args: {}, confirmed: false });
const called = await manager.callTool({ serverId: 'demo', tool: 'create_cube', args: { size: 2 }, confirmed: true });
const errorCase = await manager.connect({ ...config, id: 'bad', command: '' });
await manager.disconnect('demo');

console.log(JSON.stringify({
  connected: connectResult.ok,
  tools: connectResult.tools.map(t => t.name),
  denied: denied.denied === true,
  called: called.ok === true,
  result: JSON.stringify(called.result ?? ''),
  errorCaseOk: errorCase.ok === false && !!errorCase.error,
  logs: manager.logs().map(l => l.kind),
}));
