import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveDemoServer } from '../src/main/demoServer.js';
import type { McpServerConfig } from '@mcp3d/mcp-client';

const base: McpServerConfig = {
  id: 'demo', name: 'Демо', transport: 'stdio', command: 'node',
  args: ['examples/mcp-server/dist/index.js'], autoApproveTools: [], timeoutMs: 1000, enabled: true,
};

describe('resolveDemoServer', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp3d-'));
  const bundledDir = path.join(tmp, 'resources', 'examples', 'mcp-server', 'dist');
  fs.mkdirSync(bundledDir, { recursive: true });
  fs.writeFileSync(path.join(bundledDir, 'index.js'), '// demo');

  it('подставляет упакованный сервер и запускает его через Electron в режиме Node', () => {
    const resolved = resolveDemoServer(base, { resourcesPath: path.join(tmp, 'resources'), execPath: '/opt/MCP3D.exe', cwd: '/' });
    expect(resolved.command).toBe('/opt/MCP3D.exe');
    expect(resolved.args?.[0]).toBe(path.join(bundledDir, 'index.js'));
    expect(resolved.env?.ELECTRON_RUN_AS_NODE).toBe('1');
  });

  it('в dev-режиме использует путь относительно рабочей директории', () => {
    const devRoot = path.join(tmp, 'repo');
    const devFile = path.join(devRoot, 'examples', 'mcp-server', 'dist', 'index.js');
    fs.mkdirSync(path.dirname(devFile), { recursive: true });
    fs.writeFileSync(devFile, '// demo');
    const resolved = resolveDemoServer(base, { execPath: process.execPath, cwd: devRoot });
    expect(resolved.args?.[0]).toBe(devFile);
    expect(resolved.env?.ELECTRON_RUN_AS_NODE).toBe('1');
  });

  it('не трогает пользовательские и удалённые серверы', () => {
    const custom: McpServerConfig = { ...base, args: ['my-server.js'] };
    expect(resolveDemoServer(custom, { execPath: 'x', cwd: '/' })).toEqual(custom);
    const remote: McpServerConfig = { ...base, transport: 'http', url: 'https://example.com/mcp' };
    expect(resolveDemoServer(remote, { execPath: 'x', cwd: '/' })).toEqual(remote);
  });

  it('возвращает конфигурацию как есть, если файла нет', () => {
    const missing = resolveDemoServer(base, { resourcesPath: '/nope', execPath: 'x', cwd: '/nope' });
    expect(missing).toEqual(base);
  });
});
