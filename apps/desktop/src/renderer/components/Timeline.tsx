import { useEffect, useRef, useState } from 'react';
import { useEditorStore, type Interpolation } from '@mcp3d/editor-core';
import { Badge, Button, EmptyState, IconButton, Panel, Select, NumberField } from '@mcp3d/ui';
import { t, type Lang } from '../i18n.js';

export default function Timeline({ lang, onToast }: { lang: Lang; onToast: (m: string) => void }) {
  const project = useEditorStore(s => s.project);
  const currentTime = useEditorStore(s => s.currentTime);
  const playing = useEditorStore(s => s.playing);
  const activeClipId = useEditorStore(s => s.activeClipId);
  const clip = project.animations.find(c => c.id === activeClipId) ?? project.animations[0] ?? null;
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const st = useEditorStore.getState();
  const duration = clip?.duration ?? 4;

  useEffect(() => {
    if (clip && activeClipId !== clip.id) st.setActiveClip(clip.id);
  }, [clip, activeClipId]);

  const scrub = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    st.setCurrentTime(ratio * duration);
  };

  const rows = clip
    ? [...new Set(clip.keyframes.map(k => `${k.objectId}::${k.property}`))].map(key => {
      const [objectId, property] = key.split('::');
      const obj = project.objects.find(o => o.id === objectId);
      return { key, objectId, property, name: obj?.name ?? '—', keys: clip.keyframes.filter(k => k.objectId === objectId && k.property === property) };
    })
    : [];

  const key = selectedKey ? clip?.keyframes.find(k => k.id === selectedKey) ?? null : null;

  return (
    <Panel title={t(lang, 'timeline')} actions={
      <>
        <Badge tone={playing ? 'ok' : 'neutral'}>{playing ? t(lang, 'play') : t(lang, 'pause')}</Badge>
        <span className="mcp-hint">{currentTime.toFixed(2)} / {duration.toFixed(2)} с</span>
      </>
    }>
      <div className="flex items-center gap-1 flex-wrap mb-2">
        <span data-testid="play"><Button variant={playing ? 'primary' : 'default'} disabled={!clip} onClick={() => st.setPlaying(!playing)} title="Space">
          {playing ? `⏸ ${t(lang, 'pause')}` : `▶ ${t(lang, 'play')}`}
        </Button></span>
        <Button onClick={() => { st.setPlaying(false); st.setCurrentTime(0); }} title="Стоп">⏹ {t(lang, 'stop')}</Button>
        <Button variant={clip?.loop ? 'primary' : 'default'} disabled={!clip} onClick={() => clip && st.setClipLoop(clip.id, !clip.loop)}>🔁 {t(lang, 'loop')}</Button>
        <Button variant={useEditorStore(s => s.recording) ? 'danger' : 'default'}
          onClick={() => st.setRecording(!useEditorStore.getState().recording)}
          title={t(lang, 'addKeyHint')}>⏺ {t(lang, 'record')}</Button>
        {clip && <div className="w-24" title={t(lang, 'duration')}><NumberField label="" value={duration} min={0.5} step={0.5} onChange={v => clip && st.setClipDuration(clip.id, Math.max(0.5, v))} /></div>}
      </div>

      {!clip ? (
        <EmptyState text={t(lang, 'noClip')} hint={t(lang, 'addKeyHint')} action={<Button variant="primary" onClick={() => st.createClip()}>＋ {t(lang, 'newClip')}</Button>} />
      ) : (
        <>
          <div className="mcp-timeline-row">
            <div className="w-[140px] text-[11px] opacity-60">
              {clip.name} · {clip.keyframes.length} ◆
            </div>
            <div ref={trackRef} className="mcp-timeline-track h-6" data-testid="timeline-track"
              onPointerDown={e => { scrub(e.clientX); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
              onPointerMove={e => { if (e.buttons === 1) scrub(e.clientX); }}>
              {[0, 0.25, 0.5, 0.75, 1].map(r => (
                <span key={r} className="absolute top-0 bottom-0 border-l border-[var(--border)] opacity-60" style={{ left: `${r * 100}%` }} />
              ))}
              <div className="mcp-timeline-clock" style={{ left: `${Math.min(100, (currentTime / duration) * 100)}%` }} />
            </div>
          </div>
          {rows.length === 0 && <p className="mcp-hint mt-2">◆ {t(lang, 'addKeyHint')} — {t(lang, 'positionShort')} / {t(lang, 'rotationShort')} / {t(lang, 'scaleShort')}</p>}
          {rows.map(row => (
            <div key={row.key} className="mcp-timeline-row">
              <div className="w-[140px] text-[11px] truncate opacity-80" title={`${row.name} · ${row.property}`}>{row.name} <span className="opacity-50">{row.property.slice(0, 3)}</span></div>
              <div className="mcp-timeline-track h-6">
                <div className="mcp-timeline-clock" style={{ left: `${Math.min(100, (currentTime / duration) * 100)}%` }} />
                {[...row.keys].sort((a, b) => a.time - b.time).map(k => (
                  <button key={k.id} data-testid="keyframe" className={`mcp-key ${selectedKey === k.id ? 'is-selected' : ''}`}
                    title={`${row.property} @ ${k.time.toFixed(2)}s — ${k.interpolation}`}
                    style={{ left: `${Math.min(100, (k.time / duration) * 100)}%` }}
                    onClick={e => { e.stopPropagation(); setSelectedKey(k.id); st.setCurrentTime(k.time); }}
                    onDoubleClick={e => { e.stopPropagation(); st.removeKeyframe(k.id); onToast('Ключ удалён'); }}
                    onKeyDown={e => { if (e.key === 'Enter') { setSelectedKey(k.id); st.setCurrentTime(k.time); } }} />
                ))}
              </div>
            </div>
          ))}
          {key && (
            <div className="flex items-center gap-2 mt-2">
              <span className="mcp-hint">◆ {key.time.toFixed(2)}s</span>
              <div className="w-40">
                <Select label={t(lang, 'interpolation')} value={key.interpolation} onChange={(v: Interpolation) => st.setKeyframeInterpolation(key.id, v)}
                  options={[
                    { value: 'linear', label: t(lang, 'linear') }, { value: 'ease-in', label: t(lang, 'easeIn') },
                    { value: 'ease-out', label: t(lang, 'easeOut') }, { value: 'ease-in-out', label: t(lang, 'easeInOut') },
                  ]} />
              </div>
              <IconButton title="Удалить ключ" onClick={() => { st.removeKeyframe(key.id); setSelectedKey(null); }}>🗑</IconButton>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
