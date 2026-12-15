import { useEffect, useState } from 'react';
import {
  canEditShape, clampShapeValue, deformationFields, isPrimitiveKind, normalizedDeformation,
  normalizedGeometryParams, shapeFields, useEditorStore, type SceneObject, type ShapeField,
} from '@mcp3d/editor-core';
import { Button, Modal } from '@mcp3d/ui';
import { t, type DictKey, type Lang } from '../i18n.js';

const labels: Record<string, DictKey> = {
  width: 'shapeWidth', height: 'shapeHeight', depth: 'shapeDepth', radius: 'shapeRadius',
  radiusTop: 'shapeRadiusTop', radiusBottom: 'shapeRadiusBottom', widthSegments: 'shapeWidthSegments',
  heightSegments: 'shapeHeightSegments', depthSegments: 'shapeDepthSegments', radialSegments: 'shapeRadialSegments',
  twist: 'shapeTwist', taper: 'shapeTaper',
};

/** Keep incomplete numbers editable. A committed field produces exactly one undo entry. */
function ShapeNumber({ field, value, lang, onCommit }: {
  field: ShapeField; value: number; lang: Lang; onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const next = draft.trim() === '' || !Number.isFinite(Number(draft)) ? value : clampShapeValue(field, Number(draft));
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };
  const label = t(lang, labels[field.key]);
  return (
    <label className="mcp-block">
      <span className="mcp-label">{label}</span>
      <input type="number" className="mcp-input w-full" aria-label={label}
        min={field.min} max={field.max} step={field.step} value={draft}
        onChange={e => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
          if (e.key === 'Escape') { e.stopPropagation(); setDraft(String(value)); }
        }} />
    </label>
  );
}

export default function ShapePanel({ obj, lang }: { obj: SceneObject; lang: Lang }) {
  const [confirmReset, setConfirmReset] = useState(false);
  if (!canEditShape(obj)) return null;
  const fields = !obj.meshData && isPrimitiveKind(obj.kind) ? shapeFields[obj.kind] : [];
  const params = isPrimitiveKind(obj.kind) ? normalizedGeometryParams(obj.kind, obj.geometryParams) : {};
  const deformation = normalizedDeformation(obj.deformation);
  const st = useEditorStore.getState();
  return (
    <section aria-label={t(lang, 'shape')}>
      <div className="mcp-divider" />
      <p className="mcp-label">{t(lang, 'shape')}</p>
      <p className="mcp-hint mb-2">{t(lang, obj.meshData ? 'importedShapeHint' : 'shapeHint')}</p>
      <div className="grid grid-cols-2 gap-x-2">
        {fields.map(field => <ShapeNumber key={field.key} field={field} value={params[field.key]} lang={lang}
          onCommit={v => st.setGeometryParams(obj.id, { [field.key]: v })} />)}
      </div>
      <details>
        <summary className="mcp-label cursor-pointer">{t(lang, 'deformation')}</summary>
        <p className="mcp-hint mb-2">{t(lang, 'deformationHint')}</p>
        {deformationFields.map(field => <ShapeNumber key={field.key} field={field}
          value={deformation[field.key as keyof typeof deformation]} lang={lang}
          onCommit={v => st.setDeformation(obj.id, { [field.key]: v })} />)}
      </details>
      <Button variant="ghost" className="w-full mt-2" disabled={!obj.geometryParams && !obj.deformation}
        onClick={() => setConfirmReset(true)}>{t(lang, 'resetShape')}</Button>
      <Modal open={confirmReset} title={t(lang, 'resetShapeTitle')} onClose={() => setConfirmReset(false)}
        footer={<>
          <Button onClick={() => setConfirmReset(false)}>{t(lang, 'cancel')}</Button>
          <Button variant="danger" onClick={() => { st.resetShape(obj.id); setConfirmReset(false); }}>{t(lang, 'resetShape')}</Button>
        </>}>
        <p>{t(lang, 'resetShapeHint')}</p>
      </Modal>
    </section>
  );
}
