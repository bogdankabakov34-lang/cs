import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditorStore, demoProject, validateProject, type Project, type PrimitiveKind, type LightKind } from '@mcp3d/editor-core';
import { exportSceneDetailed, importModelDetailed, ANIMATED_FORMATS, type ExportFormat } from '@mcp3d/exporters';
import { Badge, Button, EmptyState, IconButton, Modal, Panel, ProgressBar, Select, Switch, Toast } from '@mcp3d/ui';
import Viewport from './components/Viewport.js';
import Outliner from './components/Outliner.js';
import Inspector from './components/Inspector.js';
import Timeline from './components/Timeline.js';
import McpPanel from './components/McpPanel.js';
import Onboarding from './components/Onboarding.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { t, type Lang } from './i18n.js';

const AUTOSAVE_MS = 5000;
const ONBOARD_KEY = 'mcp3d_onboarded_v1';
const AUTOSAVE_KEY = 'mcp3d_autosave';

type ToastState = { message: string; tone: 'info' | 'error' | 'success' } | null;

function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
function fromBase64(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
function downloadFile(filename: string, data: ArrayBuffer | string, mime: string): void {
  const blob = new Blob([data as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const PRIMITIVES: Array<{ kind: PrimitiveKind; label: string; icon: string }> = [
  { kind: 'box', label: 'Куб', icon: '◼' },
  { kind: 'sphere', label: 'Сфера', icon: '●' },
  { kind: 'cylinder', label: 'Цилиндр', icon: '⬭' },
  { kind: 'cone', label: 'Конус', icon: '▲' },
  { kind: 'plane', label: 'Плоскость', icon: '▭' },
];
const LIGHTS: Array<{ kind: LightKind; label: string }> = [
  { kind: 'point', label: 'Точечный' },
  { kind: 'directional', label: 'Направленный' },
  { kind: 'ambient', label: 'Общий' },
];

export default function App(): JSX.Element {
  const project = useEditorStore(s => s.project);
  const gizmoMode = useEditorStore(s => s.gizmoMode);
  const historyLen = useEditorStore(s => s.history.length);
  const futureLen = useEditorStore(s => s.future.length);
  const [lang, setLang] = useState<Lang>('ru');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [toast, setToast] = useState<ToastState>(null);
  const [onboarding, setOnboarding] = useState(() => !localStorage.getItem(ONBOARD_KEY));
  const [rightTab, setRightTab] = useState<'inspector' | 'mcp'>('inspector');
  const [progress, setProgress] = useState<{ label: string; value: number } | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('glb');
  const [exportSelected, setExportSelected] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const autosaveTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const notify = useCallback((message: string, tone: 'info' | 'error' | 'success' = 'info') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // Восстановление черновика после перезапуска
  useEffect(() => {
    void (async () => {
      try {
        let raw = await window.mcp3d?.autosaveLoad();
        if (!raw) raw = localStorage.getItem(AUTOSAVE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as unknown;
        const state = parsed as { project?: unknown; at?: string };
        const candidate = state.project ?? parsed;
        const result = validateProject(candidate);
        if (result.ok && result.project && (result.project.objects.length > 0 || result.project.animations.length > 0)) {
          useEditorStore.getState().setProject(result.project);
          notify(t(lang, 'autosaved'), 'success');
        }
      } catch { /* повреждённый черновик просто игнорируем */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Автосохранение
  useEffect(() => {
    const save = () => {
      const state = useEditorStore.getState();
      const payload = JSON.stringify({ project: state.project, at: new Date().toISOString() });
      try { localStorage.setItem(AUTOSAVE_KEY, payload); } catch { /* quota */ }
      void window.mcp3d?.autosaveSave(payload);
    };
    autosaveTimer.current = setInterval(save, AUTOSAVE_MS);
    const unsub = useEditorStore.subscribe(() => setDirty(true));
    return () => { if (autosaveTimer.current) clearInterval(autosaveTimer.current); unsub(); };
  }, []);

  const handleDelete = useCallback((id: string, name: string) => setDeleteTarget({ id, name }), []);

  const confirmDelete = () => {
    if (!deleteTarget) return;
    useEditorStore.getState().removeObject(deleteTarget.id);
    notify(`Удалено: ${deleteTarget.name}`, 'info');
    setDeleteTarget(null);
  };

  const loadDemo = useCallback(() => {
    useEditorStore.getState().setProject(demoProject());
    useEditorStore.getState().setActiveClip('demo_clip');
    useEditorStore.getState().setCurrentTime(0);
    setDirty(false);
    notify('Демо-сцена загружена — нажмите «Играть» на таймлайне', 'success');
  }, [notify]);

  const saveProject = useCallback(async () => {
    try {
      const data = JSON.stringify(project, null, 2);
      if (window.mcp3d) {
        const path = await window.mcp3d.saveProject(data, `${project.name || 'project'}.mcp3d.json`);
        if (!path) return;
      } else {
        downloadFile(`${project.name || 'project'}.mcp3d.json`, data, 'application/json');
      }
      setDirty(false);
      notify(t(lang, 'saveDone'), 'success');
    } catch { notify(t(lang, 'saveError'), 'error'); }
  }, [project, lang, notify]);

  const openProject = useCallback(async () => {
    try {
      let text: string | null = null;
      if (window.mcp3d) text = await window.mcp3d.openProject();
      else text = await new Promise<string | null>(resolve => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = async () => { resolve(input.files?.[0] ? await input.files[0].text() : null); };
        input.click();
      });
      if (!text) return;
      const result = validateProject(JSON.parse(text));
      if (!result.ok || !result.project) { notify(`${t(lang, 'invalidProject')}: ${result.errors[0] ?? ''}`, 'error'); return; }
      useEditorStore.getState().setProject(result.project);
      setDirty(false);
      notify(t(lang, 'openBtn') + ': ' + result.project.name, 'success');
    } catch { notify(t(lang, 'openError'), 'error'); }
  }, [lang, notify]);

  const importFile = useCallback(async () => {
    try {
      setProgress({ label: t(lang, 'importing'), value: 0.05 });
      let name: string | null = null;
      let buffer: ArrayBuffer | null = null;
      if (window.mcp3d) {
        const res = await window.mcp3d.importFile();
        if (!res) { setProgress(null); return; }
        name = res.name;
        buffer = fromBase64(res.data);
      } else {
        const file = await new Promise<File | null>(resolve => {
          const input = document.createElement('input');
          input.type = 'file';
          input.accept = '.glb,.gltf,.obj,.stl';
          input.onchange = () => resolve(input.files?.[0] ?? null);
          input.click();
        });
        if (!file) { setProgress(null); return; }
        name = file.name;
        buffer = await file.arrayBuffer();
      }
      const result = await importModelDetailed(name, buffer, p => setProgress({ label: t(lang, 'importing'), value: 0.05 + p * 0.9 }));
      for (const obj of result.objects) useEditorStore.getState().addImportedObject(obj);
      notify(t(lang, 'importDone', { name, count: result.vertexCount.toLocaleString('ru-RU') }), 'success');
    } catch (e) {
      notify(`${t(lang, 'importError')}: ${e instanceof Error ? e.message : ''}`, 'error');
    } finally { setProgress(null); }
  }, [lang, notify]);

  const runExport = useCallback(async () => {
    setExportOpen(false);
    try {
      setProgress({ label: t(lang, 'exporting'), value: 0.3 });
      const result = await exportSceneDetailed(project.objects, {
        format: exportFormat,
        animations: project.animations,
        selectedId: exportSelected ? project.selectedId : null,
      });
      setProgress({ label: t(lang, 'exporting'), value: 0.9 });
      const filename = `${project.name || 'scene'}-${exportSelected && project.selectedId ? 'object' : 'scene'}.${exportFormat}`;
      if (window.mcp3d) {
        const b64 = typeof result.data === 'string' ? btoa(unescape(encodeURIComponent(result.data))) : toBase64(result.data);
        await window.mcp3d.exportFile(b64, filename);
      } else {
        downloadFile(filename, result.data, result.mime);
      }
      notify(t(lang, 'exportDone', { name: filename }), 'success');
    } catch (e) {
      notify(`${t(lang, 'exportError')}: ${e instanceof Error ? e.message : ''}`, 'error');
    } finally { setProgress(null); }
  }, [project, exportFormat, exportSelected, lang, notify]);

  const newProject = useCallback(() => {
    if (dirty && !window.confirm(t(lang, 'newProjectConfirm'))) return;
    useEditorStore.getState().setProject({ ...demoProject(), objects: [], animations: [], name: 'Новый проект', selectedId: null } as Project);
    useEditorStore.getState().setCurrentTime(0);
    setDirty(false);
    notify('Новый проект создан');
  }, [dirty, lang, notify]);

  // Действия нативного меню (Файл → Открыть/Сохранить)
  useEffect(() => {
    const unsubscribe = window.mcp3d?.onMenuAction?.(action => {
      if (action === 'open') void openProject();
      if (action === 'save') void saveProject();
    });
    return unsubscribe;
  }, [openProject, saveProject]);

  // Горячие клавиши
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
      const st = useEditorStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) st.redo(); else st.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); st.redo(); return; }
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); void saveProject(); return; }
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); void openProject(); return; }
      if (typing) return;
      if (e.code === 'Space') { e.preventDefault(); if (st.activeClipId || st.project.animations.length) st.setPlaying(!st.playing); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { if (st.project.selectedId) handleDelete(st.project.selectedId, st.project.objects.find(o => o.id === st.project.selectedId)?.name ?? ''); return; }
      if (e.key === 'w' || e.key === 'W' || e.key === '1') st.setGizmoMode('move');
      if (e.key === 'e' || e.key === 'E' || e.key === '2') st.setGizmoMode('rotate');
      if (e.key === 'r' || e.key === 'R' || e.key === '3') st.setGizmoMode('scale');
      if (e.key === 'f' || e.key === 'F') st.select(st.project.selectedId);
      if (e.key === '?') setShortcutsOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveProject, openProject, handleDelete]);

  const selectedName = useMemo(() => project.objects.find(o => o.id === project.selectedId)?.name ?? null, [project.objects, project.selectedId]);
  const formatOptions = useMemo(() => ([
    { value: 'glb' as ExportFormat, label: 'GLB — модель + материалы + анимации' },
    { value: 'gltf' as ExportFormat, label: 'glTF — JSON + материалы + анимации' },
    { value: 'obj' as ExportFormat, label: 'OBJ — геометрия без анимаций' },
    { value: 'stl' as ExportFormat, label: 'STL — печать, без анимаций' },
  ]), []);

  return (
    <ErrorBoundary lang={lang}>
      <div className="mcp-app" data-testid="app">
        <header className="mcp-toolbar">
          <div className="mcp-group">
            <strong style={{ fontSize: 13, letterSpacing: '.02em' }}>MCP3D</strong>
            <Badge>{t(lang, 'tagline')}</Badge>
          </div>
          <div className="mcp-group">
            <Button onClick={newProject} title="Новый проект">✚</Button>
            <Button onClick={() => void openProject()} title={t(lang, 'openBtn')}>📂 {t(lang, 'openBtn')}</Button>
            <span data-testid="save"><Button variant={dirty ? 'primary' : 'default'} onClick={() => void saveProject()} title={t(lang, 'saveHint')}>💾 {t(lang, 'saveBtn')}</Button></span>
            <input className="mcp-input" style={{ width: 150 }} value={project.name} aria-label="Название проекта"
              onChange={e => useEditorStore.getState().setProjectName(e.target.value)} />
          </div>
          <div className="mcp-group">
            <span className="mcp-label" style={{ margin: 0 }}>{t(lang, 'addPrimitive')}</span>
            {PRIMITIVES.map(p => (
              <span data-testid={`add-${p.kind}`} key={p.kind}>
                <Button title={`${t(lang, 'addPrimitiveHint')}: ${p.label}`} onClick={() => useEditorStore.getState().addPrimitive(p.kind)}>
                  {p.icon} {p.label}
                </Button>
              </span>
            ))}
            <select className="mcp-input" aria-label={t(lang, 'addLight')} value="" onChange={e => { if (e.target.value) useEditorStore.getState().addLight(e.target.value as LightKind); }}>
              <option value="">💡 {t(lang, 'addLight')}…</option>
              {LIGHTS.map(l => <option key={l.kind} value={l.kind}>{l.label}</option>)}
            </select>
          </div>
          <div className="mcp-group">
            <span data-testid="undo"><IconButton title={`${t(lang, 'undo')} (Ctrl+Z)`} disabled={historyLen === 0} onClick={() => useEditorStore.getState().undo()}>↶</IconButton></span>
            <span data-testid="redo"><IconButton title={`${t(lang, 'redo')} (Ctrl+Shift+Z)`} disabled={futureLen === 0} onClick={() => useEditorStore.getState().redo()}>↷</IconButton></span>
          </div>
          <div className="mcp-group">
            <span data-testid="import"><Button onClick={() => void importFile()} title={t(lang, 'importHint')}>⬇ {t(lang, 'importBtn')}</Button></span>
            <span data-testid="export"><Button onClick={() => setExportOpen(true)} title={t(lang, 'exportHint')}>⬆ {t(lang, 'exportBtn')}</Button></span>
          </div>
          <div className="mcp-group">
            <Button onClick={loadDemo} title="Демо-сцена с анимацией">🎬 {t(lang, 'loadDemo')}</Button>
          </div>
          <div className="mcp-group" style={{ marginLeft: 'auto' }}>
            <div className="flex gap-1">
              {(['move', 'rotate', 'scale'] as const).map((m, i) => (
                <IconButton key={m} active={gizmoMode === m} title={`${m} (${i + 1})`} onClick={() => useEditorStore.getState().setGizmoMode(m)}>
                  {m === 'move' ? '✥' : m === 'rotate' ? '⟳' : '⤢'}
                </IconButton>
              ))}
            </div>
            <span data-testid="open-mcp"><IconButton title={`${t(lang, 'mcp')} — панель`} active={rightTab === 'mcp'} onClick={() => setRightTab(r => r === 'mcp' ? 'inspector' : 'mcp')}>🔌</IconButton></span>
            <IconButton title={t(lang, 'shortcuts')} onClick={() => setShortcutsOpen(true)}>?</IconButton>
            <IconButton title={`${t(lang, 'theme')}: ${theme === 'dark' ? t(lang, 'dark') : t(lang, 'light')}`} onClick={() => setTheme(v => v === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? '☀️' : '🌙'}
            </IconButton>
            <select className="mcp-input" aria-label={t(lang, 'language')} value={lang} onChange={e => setLang(e.target.value as Lang)}>
              <option value="ru">RU</option><option value="en">EN</option>
            </select>
          </div>
        </header>

        <div className="flex-1 flex min-h-0">
          <aside style={{ width: 236, borderRight: '1px solid var(--border)', minHeight: 0 }}>
            <Outliner lang={lang} onConfirmDelete={handleDelete} onRename={(id, name) => useEditorStore.getState().renameObject(id, name)} />
          </aside>

          <main className="flex-1 flex flex-col min-w-0 min-h-0">
            <div className="flex-1 min-h-0" style={{ background: 'var(--bg)' }}>
              <Viewport lang={lang} />
            </div>
            <div style={{ height: 190, borderTop: '1px solid var(--border)' }}>
              <Timeline lang={lang} onToast={m => notify(m)} />
            </div>
          </main>

          <aside style={{ width: 300, borderLeft: '1px solid var(--border)', minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div className="mcp-tabs" style={{ padding: '0 8px', margin: 0, background: 'var(--panel)' }}>
              <button data-testid="tab-inspector" className={`mcp-tab ${rightTab === 'inspector' ? 'is-active' : ''}`} onClick={() => setRightTab('inspector')}>{t(lang, 'inspector')}</button>
              <button data-testid="tab-mcp" className={`mcp-tab ${rightTab === 'mcp' ? 'is-active' : ''}`} onClick={() => setRightTab('mcp')}>{t(lang, 'mcp')}</button>
            </div>
            <div className="flex-1 min-h-0">
              {rightTab === 'inspector'
                ? <Inspector lang={lang} onDelete={handleDelete} />
                : <McpPanel lang={lang} />}
            </div>
          </aside>
        </div>

        <footer className="mcp-toolbar" style={{ borderTop: '1px solid var(--border)', borderBottom: 'none', fontSize: 11, color: 'var(--muted)' }}>
          <span>{selectedName ? `Выбрано: ${selectedName}` : 'Ничего не выбрано'}</span>
          <span>·</span>
          <span>{project.objects.length} объектов · {project.animations.reduce((n, c) => n + c.keyframes.length, 0)} ключей</span>
          <span style={{ marginLeft: 'auto' }}>{dirty ? '● ' + t(lang, 'unsaved') : '✓ ' + t(lang, 'saved')}</span>
          <span>·</span>
          <span>{t(lang, 'autosaveHint', { s: AUTOSAVE_MS / 1000 })}</span>
        </footer>

        <Modal open={exportOpen} title={t(lang, 'exportTitle')} onClose={() => setExportOpen(false)}
          footer={<><Button onClick={() => setExportOpen(false)}>{t(lang, 'cancel')}</Button><Button variant="primary" onClick={() => void runExport()}>{t(lang, 'export')}</Button></>}>
          <div className="space-y-2">
            <Select label={t(lang, 'exportFormat')} value={exportFormat} options={formatOptions} onChange={setExportFormat} />
            <Switch label={t(lang, 'selectedOnly')} checked={exportSelected} onChange={setExportSelected} />
            <p className="mcp-hint" style={{ color: ANIMATED_FORMATS.includes(exportFormat) ? 'var(--ok)' : 'var(--warn)' }}>
              {ANIMATED_FORMATS.includes(exportFormat) ? `✓ ${t(lang, 'animationsIncluded')}` : `⚠ ${t(lang, 'noAnimationsForFormat')}`}
            </p>
            {exportSelected && !project.selectedId && <p className="mcp-hint" style={{ color: 'var(--warn)' }}>Объект не выбран — будет экспортирована вся сцена.</p>}
          </div>
        </Modal>

        <Modal open={!!deleteTarget} title={t(lang, 'confirmDeleteTitle')} onClose={() => setDeleteTarget(null)}
          footer={<><Button onClick={() => setDeleteTarget(null)}>{t(lang, 'cancel')}</Button><Button variant="danger" onClick={confirmDelete}>{t(lang, 'confirm')}</Button></>}>
          <p>{t(lang, 'confirmDeleteText', { name: deleteTarget?.name ?? '' })}</p>
        </Modal>

        <Modal open={shortcutsOpen} title={t(lang, 'shortcuts')} onClose={() => setShortcutsOpen(false)}>
          <ul className="space-y-1 text-[12px]">
            {[
              ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / Redo'],
              ['Ctrl+S / Ctrl+O', 'Save / Open'],
              ['W E R (или 1 2 3)', 'Move / Rotate / Scale'],
              ['Space', 'Play / Pause'],
              ['Delete', 'Удалить объект'],
              ['Двойной клик по имени', 'Переименовать'],
              ['Двойной клик по ключу', 'Удалить ключ'],
            ].map(([k, v]) => (
              <li key={k} className="flex justify-between gap-3"><span className="mcp-kbd">{k}</span><span style={{ color: 'var(--muted)' }}>{v}</span></li>
            ))}
          </ul>
        </Modal>

        {progress && (
          <div className="mcp-overlay" role="presentation">
            <div className="mcp-modal" style={{ width: 'min(380px, 90vw)' }}>
              <div className="mcp-modal-body">
                <p className="mb-2 text-[13px]">{progress.label}</p>
                <ProgressBar value={progress.value} />
              </div>
            </div>
          </div>
        )}

        {onboarding && <Onboarding lang={lang} onDone={() => { localStorage.setItem(ONBOARD_KEY, '1'); setOnboarding(false); }} />}
        <Toast message={toast?.message ?? null} tone={toast?.tone} />
      </div>
    </ErrorBoundary>
  );
}
