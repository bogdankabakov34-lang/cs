import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, EmptyState, IconButton, Modal, Panel, Select, TextField, Switch, Badge, Spinner } from '@mcp3d/ui';
import type { McpServerConfig, McpTool } from '@mcp3d/mcp-client';
import { connectRemote } from '@mcp3d/mcp-client';
import { t, type Lang } from '../i18n.js';
import { safeStorage } from '../storage.js';

const STORAGE_KEY = 'mcp3d_servers';
const DEMO_ID = 'demo-stdio';

export interface ServerEntry { config: McpServerConfig; connected: boolean; tools: McpTool[]; resources: Array<{ uri: string; name?: string }>; prompts: Array<{ name: string; description?: string }>; error?: string; }
interface LogLine { time: string; message: string; tone: 'info' | 'error' | 'ok'; }

export function demoServerConfig(): McpServerConfig {
  return {
    id: DEMO_ID, name: 'Демо MCP-сервер', transport: 'stdio', command: 'node',
    args: ['examples/mcp-server/dist/index.js'], autoApproveTools: [], timeoutMs: 30000, enabled: true,
  };
}

export function loadServers(): ServerEntry[] {
  try {
    const raw = safeStorage.get(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{ config: McpServerConfig; tokens?: Record<string, string> }>;
    return parsed.map(p => ({ config: p.config, connected: false, tools: [], resources: [], prompts: [] }));
  } catch { return []; }
}

/** Оценка риска инструмента по имени и описанию — показываем новичку до вызова. */
export function riskOf(tool: McpTool): 'low' | 'medium' | 'high' {
  const text = `${tool.name} ${tool.description ?? ''}`.toLowerCase();
  if (/(exec|shell|command|spawn|eval|delete|remove|write|filesystem|danger|удал|запис|команд)/.test(text)) return 'high';
  if (/(create|update|set|add|move|push|edit|созд|измен)/.test(text)) return 'medium';
  return 'low';
}
export function riskLabel(lang: Lang, risk: 'low' | 'medium' | 'high'): string {
  return t(lang, risk === 'high' ? 'riskHigh' : risk === 'medium' ? 'riskMedium' : 'riskLow');
}
function stringifyResult(result: unknown): string {
  if (result == null) return '';
  if (typeof result === 'string') return result;
  const r = result as { content?: Array<{ type: string; text?: string }> };
  if (Array.isArray(r.content)) return r.content.map(c => c.text ?? `[${c.type}]`).join('\n');
  try { return JSON.stringify(result, null, 2); } catch { return String(result); }
}

export default function McpPanel({ lang }: { lang: Lang }) {
  const [servers, setServers] = useState<ServerEntry[]>(() => loadServers());
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [editor, setEditor] = useState<{ config: McpServerConfig; isNew: boolean } | null>(null);
  const [call, setCall] = useState<{ server: ServerEntry; tool: McpTool; args: string; confirmed: boolean; running: boolean; result?: string; error?: string } | null>(null);
  const [openTab, setOpenTab] = useState<Record<string, 'tools' | 'resources' | 'prompts'>>({});
  const remoteRef = useRef<Map<string, Awaited<ReturnType<typeof connectRemote>>>>(new Map());
  const mounted = useRef(true);

  const log = useCallback((message: string, tone: LogLine['tone'] = 'info') => {
    setLogs(l => [...l.slice(-199), { time: new Date().toLocaleTimeString('ru-RU'), message, tone }]);
  }, []);

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; void Promise.all([...remoteRef.current.values()].map(c => c.close().catch(() => undefined))); }; }, []);

  useEffect(() => {
    const payload = servers.map(s => ({ config: s.config }));
    safeStorage.set(STORAGE_KEY, JSON.stringify(payload));
  }, [servers]);

  const patch = (id: string, p: Partial<ServerEntry>) => setServers(list => list.map(s => s.config.id === id ? { ...s, ...p } : s));

  const connect = async (entry: ServerEntry) => {
    setBusy(entry.config.id);
    patch(entry.config.id, { error: undefined });
    log(`Подключение: ${entry.config.name}`);
    try {
      if (window.mcp3d) {
        const res = await window.mcp3d.mcpConnect(entry.config);
        if (res.ok) {
          patch(entry.config.id, { connected: true, tools: res.tools, resources: res.resources, prompts: res.prompts });
          log(`Подключено: ${entry.config.name} · инструментов: ${res.tools.length}`, 'ok');
        } else {
          patch(entry.config.id, { connected: false, error: res.error ?? t(lang, 'serverStartFailed') });
          log(`${entry.config.name}: ${res.error ?? t(lang, 'serverStartFailed')}`, 'error');
        }
      } else {
        if (entry.config.transport === 'stdio') {
          patch(entry.config.id, { error: t(lang, 'mcpBrowserHint') });
          log(`${entry.config.name}: stdio недоступен в браузере`, 'error');
          return;
        }
        const conn = await connectRemote(entry.config);
        remoteRef.current.set(entry.config.id, conn);
        const [tools, resources, prompts] = await Promise.all([conn.listTools(), conn.listResources(), conn.listPrompts()]);
        if (!mounted.current) return;
        patch(entry.config.id, { connected: true, tools, resources, prompts });
        log(`Подключено: ${entry.config.name} · инструментов: ${tools.length}`, 'ok');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : t(lang, 'serverStartFailed');
      patch(entry.config.id, { connected: false, error: message });
      log(`${entry.config.name}: ${message}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async (entry: ServerEntry) => {
    try {
      if (window.mcp3d) await window.mcp3d.mcpDisconnect(entry.config.id);
      else { const conn = remoteRef.current.get(entry.config.id); if (conn) { await conn.close(); remoteRef.current.delete(entry.config.id); } }
      patch(entry.config.id, { connected: false, tools: [], resources: [], prompts: [] });
      log(`Отключено: ${entry.config.name}`);
    } catch { patch(entry.config.id, { connected: false }); }
  };

  const remove = (entry: ServerEntry) => {
    if (!window.confirm(`Удалить сервер «${entry.config.name}»?`)) return;
    void disconnect(entry);
    setServers(list => list.filter(s => s.config.id !== entry.config.id));
  };

  const runCall = async () => {
    if (!call) return;
    let parsed: Record<string, unknown>;
    try {
      const value = call.args.trim() ? JSON.parse(call.args) : {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('bad');
      parsed = value as Record<string, unknown>;
    } catch { setCall({ ...call, error: t(lang, 'argsInvalid') }); return; }
    setCall({ ...call, running: true, error: undefined });
    log(`Вызов ${call.tool.name} на ${call.server.config.name} (подтверждено)`, 'info');
    try {
      if (window.mcp3d) {
        const res = await window.mcp3d.mcpCallTool({ serverId: call.server.config.id, tool: call.tool.name, args: parsed, confirmed: true });
        if (res.ok) { setCall(c => c ? { ...c, running: false, result: stringifyResult(res.result) } : c); log(`${call.tool.name}: успешно`, 'ok'); }
        else { setCall(c => c ? { ...c, running: false, error: res.error ?? t(lang, 'callFailed') } : c); log(`${call.tool.name}: ${res.error}`, 'error'); }
      } else {
        const conn = remoteRef.current.get(call.server.config.id);
        if (!conn) throw new Error('Сервер не подключён');
        const result = await conn.callTool(call.tool.name, parsed);
        setCall(c => c ? { ...c, running: false, result: stringifyResult(result) } : c);
        log(`${call.tool.name}: успешно`, 'ok');
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : t(lang, 'callFailed');
      setCall(c => c ? { ...c, running: false, error: message } : c);
      log(`${call.tool.name}: ${message}`, 'error');
    }
  };

  const saveEditor = async () => {
    if (!editor) return;
    const cfg = editor.config;
    setServers(list => editor.isNew ? [...list, { config: cfg, connected: false, tools: [], resources: [], prompts: [] }]
      : list.map(s => s.config.id === cfg.id ? { ...s, config: cfg } : s));
    if (editor.isNew) log(`Добавлен сервер ${cfg.name}`);
    setEditor(null);
  };

  return (
    <Panel title={t(lang, 'mcpServers')} className="h-full" actions={<IconButton title={`${t(lang, 'clearLogs')} (журнал)`} onClick={() => setLogs([])}>🧹</IconButton>}>
      <p className="mcp-hint mb-2">{t(lang, 'mcpIntro')}</p>
      <div className="flex gap-1 mb-2 flex-wrap">
        <Button variant="primary" onClick={() => setEditor({ isNew: true, config: { ...demoServerConfig(), id: `srv_${Date.now()}`, name: 'Новый сервер', command: '', args: [] } })}>＋ {t(lang, 'addServer')}</Button>
        <Button onClick={() => { const cfg = demoServerConfig(); setServers(l => l.some(s => s.config.id === cfg.id) ? l : [...l, { config: cfg, connected: false, tools: [], resources: [], prompts: [] }]); log('Добавлен демо-сервер'); }}>⚡ {t(lang, 'addDemoServer')}</Button>
      </div>

      {servers.length === 0 && <EmptyState text={t(lang, 'noServers')} hint={t(lang, 'noServersHint')} />}

      {servers.map(entry => {
        const tab = openTab[entry.config.id] ?? 'tools';
        return (
          <div key={entry.config.id} className="mcp-card">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1 flex-wrap">
                  <strong className="text-[13px]">{entry.config.name}</strong>
                  <Badge>{entry.config.transport}</Badge>
                  <Badge tone={entry.connected ? 'ok' : 'neutral'}>{entry.connected ? t(lang, 'connected') : t(lang, 'disconnected')}</Badge>
                </div>
                <p className="mcp-hint truncate">{entry.config.command ?? entry.config.url}</p>
              </div>
              <div className="flex gap-1 shrink-0">
                {busy === entry.config.id ? <Spinner /> : entry.connected
                  ? <Button onClick={() => void disconnect(entry)}>{t(lang, 'disconnect')}</Button>
                  : <Button variant="primary" onClick={() => void connect(entry)}>{t(lang, 'connect')}</Button>}
                <IconButton title={t(lang, 'edit')} onClick={() => setEditor({ config: entry.config, isNew: false })}>✎</IconButton>
                <IconButton title={t(lang, 'delete')} onClick={() => remove(entry)}>🗑</IconButton>
              </div>
            </div>
            {entry.error && <p className="text-[11px] mt-2" style={{ color: 'var(--warn)' }}>⚠ {entry.error}</p>}
            {entry.config.transport === 'stdio' && !window.mcp3d && <p className="mcp-hint mt-1">{t(lang, 'mcpBrowserHint')}</p>}
            {entry.connected && (
              <>
                <div className="mcp-tabs mt-2">
                  {(['tools', 'resources', 'prompts'] as const).map(tb => (
                    <button key={tb} className={`mcp-tab ${tab === tb ? 'is-active' : ''}`} onClick={() => setOpenTab(o => ({ ...o, [entry.config.id]: tb }))}>
                      {t(lang, tb)} · {tb === 'tools' ? entry.tools.length : tb === 'resources' ? entry.resources.length : entry.prompts.length}
                    </button>
                  ))}
                </div>
                {tab === 'tools' && (entry.tools.length === 0 ? <p className="mcp-hint">—</p> : entry.tools.map(tool => (
                  <div key={tool.name} className="flex items-center justify-between gap-2 py-1">
                    <div className="min-w-0">
                      <div className="text-[12px] flex items-center gap-1">{tool.name}
                        <Badge tone={riskOf(tool) === 'high' ? 'danger' : riskOf(tool) === 'medium' ? 'warn' : 'ok'}>{riskOf(tool) === 'high' ? 'high' : riskOf(tool) === 'medium' ? 'med' : 'low'}</Badge>
                      </div>
                      {tool.description && <p className="mcp-hint truncate">{tool.description}</p>}
                    </div>
                    <Button className="mcp-btn-sm" onClick={() => setCall({ server: entry, tool, args: '{}', confirmed: entry.config.autoApproveTools.includes(tool.name) || entry.config.autoApproveTools.includes('*'), running: false })}>{t(lang, 'call')}</Button>
                  </div>
                )))}
                {tab === 'resources' && (entry.resources.length === 0 ? <p className="mcp-hint">—</p> : entry.resources.map(r => <p key={r.uri} className="mcp-hint truncate">{r.name ?? r.uri}</p>))}
                {tab === 'prompts' && (entry.prompts.length === 0 ? <p className="mcp-hint">—</p> : entry.prompts.map(p => <p key={p.name} className="mcp-hint truncate">{p.name}{p.description ? ` — ${p.description}` : ''}</p>))}
              </>
            )}
          </div>
        );
      })}

      <div className="mcp-divider" />
      <div className="flex items-center justify-between mb-1">
        <span className="mcp-label mb-0">{t(lang, 'logs')} ({logs.length})</span>
        <div className="flex gap-1">
          <Button className="mcp-btn-sm" onClick={() => setLogs([])}>🧹</Button>
          <Button className="mcp-btn-sm" onClick={() => { void navigator.clipboard?.writeText(logs.map(l => `[${l.time}] ${l.message}`).join('\n')); }}>⧉</Button>
        </div>
      </div>
      <div className="mcp-log" data-testid="mcp-log">
        {logs.length === 0 ? <span className="opacity-50">—</span> : logs.map((l, i) => (
          <div key={i} style={{ color: l.tone === 'error' ? 'var(--danger)' : l.tone === 'ok' ? 'var(--ok)' : undefined }}>
            [{l.time}] {l.message}
          </div>
        ))}
      </div>

      <Modal open={!!editor} title={editor?.isNew ? t(lang, 'addServer') : t(lang, 'edit')} onClose={() => setEditor(null)}
        footer={<><Button onClick={() => setEditor(null)}>{t(lang, 'cancel')}</Button><Button variant="primary" onClick={() => void saveEditor()}>{t(lang, 'apply')}</Button></>}>
        {editor && (
          <div className="space-y-1">
            <TextField label={t(lang, 'serverName')} value={editor.config.name} onChange={v => setEditor({ ...editor, config: { ...editor.config, name: v } })} />
            <Select label={t(lang, 'transport')} value={editor.config.transport}
              options={[{ value: 'stdio', label: 'stdio — локальный процесс' }, { value: 'sse', label: 'SSE — удалённый' }, { value: 'http', label: 'HTTP — удалённый' }]}
              onChange={v => setEditor({ ...editor, config: { ...editor.config, transport: v } })} />
            {editor.config.transport === 'stdio' ? (
              <>
                <TextField label={t(lang, 'command')} value={editor.config.command ?? ''} placeholder="node" onChange={v => setEditor({ ...editor, config: { ...editor.config, command: v } })} />
                <TextField label={t(lang, 'args')} value={(editor.config.args ?? []).join(' ')} placeholder="path/to/server.js" onChange={v => setEditor({ ...editor, config: { ...editor.config, args: v.split(/\s+/).filter(Boolean) } })} />
              </>
            ) : (
              <>
                <TextField label={t(lang, 'url')} value={editor.config.url ?? ''} placeholder="https://example.com/mcp" onChange={v => setEditor({ ...editor, config: { ...editor.config, url: v } })} />
                <TextField label={t(lang, 'token')} value={editor.config.headers?.Authorization ?? ''} placeholder="Bearer …" onChange={v => setEditor({ ...editor, config: { ...editor.config, headers: v ? { Authorization: v } : undefined } })} />
                <p className="mcp-hint">{t(lang, 'tokenHint')}</p>
              </>
            )}
            <TextField label={t(lang, 'timeoutMs')} value={String(editor.config.timeoutMs)} onChange={v => setEditor({ ...editor, config: { ...editor.config, timeoutMs: Number(v) || 30000 } })} />
            <TextField label={t(lang, 'autoApprove')} value={editor.config.autoApproveTools.join(', ')}
              onChange={v => setEditor({ ...editor, config: { ...editor.config, autoApproveTools: v.split(',').map(x => x.trim()).filter(Boolean) } })} />
            <p className="mcp-hint">{t(lang, 'autoApproveHint')}</p>
            <Switch label={t(lang, 'connected')} checked={editor.config.enabled} onChange={v => setEditor({ ...editor, config: { ...editor.config, enabled: v } })} />
          </div>
        )}
      </Modal>

      <Modal open={!!call} title={t(lang, 'confirmCallTitle')} onClose={() => setCall(null)}
        footer={<>
          <Button onClick={() => { log(`${call?.tool.name}: отменено`, 'info'); setCall(null); }}>{t(lang, 'cancel')}</Button>
          <Button variant="primary" disabled={!call || call.running} onClick={() => void runCall()}>{call?.running ? t(lang, 'working') : t(lang, 'call')}</Button>
        </>}>
        {call && (
          <div className="space-y-2">
            <p>{t(lang, 'confirmCallText', { tool: call.tool.name, server: call.server.config.name })}</p>
            <p className="mcp-hint">{t(lang, 'riskLabel')}: <strong>{riskLabel(lang, riskOf(call.tool))}</strong></p>
            <label className="mcp-block"><span className="mcp-label">{t(lang, 'arguments')}</span>
              <textarea className="mcp-input w-full font-mono" rows={4} value={call.args} onChange={e => setCall({ ...call, args: e.target.value })} aria-label={t(lang, 'arguments')} />
            </label>
            {call.error && <p style={{ color: 'var(--danger)' }} className="text-[12px]">⚠ {call.error}</p>}
            {call.result !== undefined && (
              <div>
                <p className="mcp-label">{t(lang, 'result')}</p>
                <pre className="mcp-code" data-testid="mcp-result">{call.result || '—'}</pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </Panel>
  );
}
