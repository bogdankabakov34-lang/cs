import path from 'node:path';
import fsSync from 'node:fs';
import type { McpServerConfig } from '@mcp3d/mcp-client';

export interface DemoServerEnv { resourcesPath?: string; execPath: string; cwd: string; }

/**
 * Демо-сервер берётся из ресурсов приложения (extraResources), чтобы кнопка «Добавить демо-сервер»
 * работала без установленного Node.js и без репозитория. Остальные stdio-серверы запускаются
 * ровно так, как указал пользователь.
 */
export function resolveDemoServer(cfg: McpServerConfig, opts: DemoServerEnv): McpServerConfig {
  if (cfg.transport !== 'stdio') return cfg;
  const args = cfg.args ?? [];
  const demoArg = args.find(a => a.replace(/\\/g, '/').includes('examples/mcp-server'));
  if (!demoArg) return cfg;

  const bundled = opts.resourcesPath ? path.join(opts.resourcesPath, 'examples', 'mcp-server', 'dist', 'index.js') : null;
  const candidate = bundled && fsSync.existsSync(bundled) ? bundled : path.resolve(opts.cwd, demoArg);
  if (!fsSync.existsSync(candidate)) return cfg;

  return {
    ...cfg,
    command: opts.execPath,
    args: args.map(a => (a === demoArg ? candidate : a)),
    // Electron умеет работать как Node: без флага дочерний процесс запустил бы второе окно приложения.
    env: { ...(cfg.env ?? {}), ELECTRON_RUN_AS_NODE: '1' },
  };
}
