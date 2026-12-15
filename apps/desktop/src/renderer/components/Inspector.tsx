import { useEditorStore, type TransformProperty } from '@mcp3d/editor-core';
import { Badge, Button, EmptyState, Panel, Select, Slider, Switch, Vec3Fields } from '@mcp3d/ui';
import ShapePanel from './ShapePanel.js';
import { t, type Lang } from '../i18n.js';

export default function Inspector({ lang, onDelete }: { lang: Lang; onDelete: (id: string, name: string) => void }) {
  const project = useEditorStore(s => s.project);
  const selectedId = project.selectedId;
  const obj = project.objects.find(o => o.id === selectedId) ?? null;
  const clip = project.animations.find(c => c.keyframes.some(k => k.objectId === selectedId)) ?? null;
  const st = useEditorStore.getState();
  const parentOptions = [{ value: '', label: t(lang, 'noParent') }, ...project.objects.filter(o => o.id !== selectedId).map(o => ({ value: o.id, label: o.name }))];

  if (!obj) return <Panel title={t(lang, 'inspector')}><EmptyState text={t(lang, 'nothingSelected')} hint={t(lang, 'nothingSelectedHint')} /></Panel>;

  const addKey = (property: TransformProperty) => {
    const state = useEditorStore.getState();
    if (!state.activeClipId && state.project.animations[0]) state.setActiveClip(state.project.animations[0].id);
    if (!useEditorStore.getState().activeClipId) state.createClip();
    st.addKeyframe(obj.id, property);
  };

  return (
    <Panel title={t(lang, 'inspector')}>
      <div className="mcp-block">
        <span className="mcp-label">{t(lang, 'name')}</span>
        <div className="flex gap-1 items-center">
          <input className="mcp-input flex-1" value={obj.name} onChange={e => st.renameObject(obj.id, e.target.value)} aria-label={t(lang, 'name')} />
          <Badge>{obj.light ? obj.light.kind : obj.kind}</Badge>
        </div>
      </div>

      <Select label={t(lang, 'parent')} value={obj.parentId ?? ''} options={parentOptions} onChange={v => st.setParent(obj.id, v || null)} />

      <div className="mcp-divider" />
      <p className="mcp-label">{t(lang, 'transform')}</p>
      <Vec3Fields label={t(lang, 'position')} value={obj.position} onChange={v => st.setTransform(obj.id, 'position', v)} />
      <Vec3Fields label={t(lang, 'rotation')} value={obj.rotation} onChange={v => st.setTransform(obj.id, 'rotation', v)} step={0.05} />
      <Vec3Fields label={t(lang, 'scale')} value={obj.scale} onChange={v => st.setTransform(obj.id, 'scale', v)} step={0.05} />
      <div className="flex gap-1 mb-2">
        {(['position', 'rotation', 'scale'] as TransformProperty[]).map(p => (
          <span key={p} data-testid={`key-${p}`} className="flex-1 flex">
            <Button variant="ghost" className="mcp-btn-sm flex-1" title={t(lang, 'addKeyHint')} onClick={() => addKey(p)}>
              ◆ {t(lang, p === 'position' ? 'positionShort' : p === 'rotation' ? 'rotationShort' : 'scaleShort')}
            </Button>
          </span>
        ))}
      </div>

      <ShapePanel key={obj.id} obj={obj} lang={lang} />

      <div className="mcp-divider" />
      {obj.light ? (
        <>
          <p className="mcp-label">{t(lang, 'light')}</p>
          <Slider label={t(lang, 'intensity')} value={obj.light.intensity} min={0} max={5} step={0.05} onChange={v => st.setLightProps(obj.id, { intensity: v })} />
          <label className="mcp-field-row"><span className="mcp-label">{t(lang, 'color')}</span>
            <input type="color" value={obj.light.color} onChange={e => st.setLightProps(obj.id, { color: e.target.value })} aria-label={t(lang, 'color')} />
          </label>
        </>
      ) : (
        <>
          <p className="mcp-label">{t(lang, 'material')}</p>
          <label className="mcp-field-row"><span className="mcp-label">{t(lang, 'color')}</span>
            <input type="color" value={obj.material.color} onChange={e => st.setMaterial(obj.id, { color: e.target.value })} aria-label={t(lang, 'color')} />
            <span className="mcp-value">{obj.material.color}</span>
          </label>
          <Slider label={t(lang, 'metalness')} value={obj.material.metalness} min={0} max={1} onChange={v => st.setMaterial(obj.id, { metalness: v })} />
          <Slider label={t(lang, 'roughness')} value={obj.material.roughness} min={0} max={1} onChange={v => st.setMaterial(obj.id, { roughness: v })} />
          <Slider label={t(lang, 'opacity')} value={obj.material.opacity} min={0} max={1} onChange={v => st.setMaterial(obj.id, { opacity: v, transparent: v < 1 })} />
        </>
      )}

      <div className="mcp-divider" />
      <Switch label={t(lang, 'visible')} checked={obj.visible} onChange={v => st.setVisible(obj.id, v)} />

      {clip && (
        <p className="mcp-hint mt-2">🎞 {t(lang, 'animatedIn')} «{clip.name}» · {clip.keyframes.filter(k => k.objectId === obj.id).length} {t(lang, 'keys')}</p>
      )}

      <div className="mcp-divider" />
      <div className="flex gap-1">
        <Button variant="ghost" className="flex-1" onClick={() => st.duplicateObject(obj.id)}>⧉ {t(lang, 'duplicate')}</Button>
        <Button variant="danger" className="flex-1" onClick={() => onDelete(obj.id, obj.name)}>🗑 {t(lang, 'delete')}</Button>
      </div>
    </Panel>
  );
}
