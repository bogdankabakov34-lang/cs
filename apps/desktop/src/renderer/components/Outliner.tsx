import { useMemo, useState } from 'react';
import { useEditorStore, type SceneObject } from '@mcp3d/editor-core';
import { EmptyState, IconButton, Panel } from '@mcp3d/ui';
import { t, type Lang } from '../i18n.js';

interface Node { obj: SceneObject; depth: number; }

function flatten(objects: SceneObject[]): Node[] {
  const byParent = new Map<string | undefined, SceneObject[]>();
  for (const o of objects) {
    const key = o.parentId && objects.some(p => p.id === o.parentId) ? o.parentId : undefined;
    byParent.set(key, [...(byParent.get(key) ?? []), o]);
  }
  const result: Node[] = [];
  const visit = (parentId: string | undefined, depth: number, guard: Set<string>) => {
    for (const o of byParent.get(parentId) ?? []) {
      if (guard.has(o.id)) continue;
      guard.add(o.id);
      result.push({ obj: o, depth });
      visit(o.id, depth + 1, guard);
    }
  };
  visit(undefined, 0, new Set());
  return result;
}

const icons: Record<string, string> = { box: '◼', sphere: '●', cylinder: '⬭', plane: '▭', cone: '▲', mesh: '◈', group: '✦' };

export default function Outliner({ lang, onConfirmDelete, onRename }: {
  lang: Lang;
  onConfirmDelete: (id: string, name: string) => void;
  onRename: (id: string, name: string) => void;
}) {
  const project = useEditorStore(s => s.project);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const nodes = useMemo(() => {
    const all = flatten(project.objects);
    const filtered = query.trim()
      ? all.filter(n => n.obj.name.toLowerCase().includes(query.trim().toLowerCase()))
      : all;
    if (query.trim()) return filtered;
    return filtered.filter(n => {
      let p = n.obj.parentId;
      while (p) {
        if (collapsed[p]) return false;
        p = project.objects.find(o => o.id === p)?.parentId;
      }
      return true;
    });
  }, [project.objects, query, collapsed]);

  const st = useEditorStore.getState();
  const hasChildren = (id: string) => project.objects.some(o => o.parentId === id);

  return (
    <Panel title={`${t(lang, 'outliner')} · ${project.objects.length}`}>
      <input className="mcp-input w-full mb-2" placeholder={t(lang, 'search')} value={query} onChange={e => setQuery(e.target.value)} aria-label={t(lang, 'search')} />
      {project.objects.length === 0 ? (
        <EmptyState text={t(lang, 'emptyScene')} hint={t(lang, 'emptySceneHint')} />
      ) : nodes.length === 0 ? (
        <EmptyState text={t(lang, 'nothingFound')} />
      ) : nodes.map(({ obj, depth }) => (
        <div key={obj.id}
          className={`mcp-list-item ${project.selectedId === obj.id ? 'is-selected' : ''}`}
          style={{ paddingLeft: 6 + depth * 12 }}
          onClick={() => st.select(obj.id)}
          onDoubleClick={() => { setEditing(obj.id); setDraft(obj.name); }}
          data-testid={`obj-${obj.id}`}
          role="treeitem" aria-selected={project.selectedId === obj.id}>
          {hasChildren(obj.id) ? (
            <button className="mcp-icon-btn" style={{ width: 16, height: 16, fontSize: 9 }}
              onClick={e => { e.stopPropagation(); setCollapsed(c => ({ ...c, [obj.id]: !c[obj.id] })); }}
              aria-label={collapsed[obj.id] ? 'Развернуть' : 'Свернуть'}>{collapsed[obj.id] ? '▸' : '▾'}</button>
          ) : <span style={{ width: 16 }} />}
          <span className="opacity-60" style={{ fontSize: 11 }}>{obj.light ? '💡' : icons[obj.kind] ?? '◻'}</span>
          {editing === obj.id ? (
            <input autoFocus value={draft} className="mcp-input flex-1" style={{ padding: '1px 4px', fontSize: 12 }}
              onChange={e => setDraft(e.target.value)}
              onBlur={() => { onRename(obj.id, draft.trim() || obj.name); setEditing(null); }}
              onKeyDown={e => {
                if (e.key === 'Enter') { onRename(obj.id, draft.trim() || obj.name); setEditing(null); }
                if (e.key === 'Escape') setEditing(null);
              }} />
          ) : (
            <span className="flex-1 truncate">{obj.name}</span>
          )}
          <IconButton title={obj.visible ? t(lang, 'hide') : t(lang, 'show')} onClick={() => st.setVisible(obj.id, !obj.visible)}>{obj.visible ? '👁' : '🚫'}</IconButton>
          <IconButton title={t(lang, 'duplicate')} onClick={() => st.duplicateObject(obj.id)}>⧉</IconButton>
          <IconButton title={t(lang, 'delete')} onClick={() => onConfirmDelete(obj.id, obj.name)}>🗑</IconButton>
        </div>
      ))}
    </Panel>
  );
}
