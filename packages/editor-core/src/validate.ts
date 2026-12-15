import type { Project, SceneObject } from './types.js';
import { shapeFields, deformationFields, isPrimitiveKind, type ShapeField } from './geometry.js';

function validShapeRecord(value: unknown, fields: ShapeField[]): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return Object.entries(value).every(([key, v]) => {
    const field = fields.find(f => f.key === key);
    return typeof v === 'number' && Number.isFinite(v) && (!field ||
      (v >= field.min && v <= field.max && (field.step !== 1 || Number.isInteger(v))));
  });
}

export function validateProject(p: unknown): { ok: boolean; errors: string[]; project?: Project } {
  const errors: string[] = [];
  if (!p || typeof p !== 'object') return { ok: false, errors: ['Проект не является объектом'] };
  const proj = p as Record<string, unknown>;
  if (proj.version !== 1) errors.push('Неподдерживаемая версия проекта');
  if (!Array.isArray(proj.objects)) errors.push('Отсутствует список объектов');
  else {
    const ids = new Set<string>();
    for (const o of proj.objects as SceneObject[]) {
      if (!o.id || !o.name) errors.push('Объект без id/name');
      if (ids.has(o.id)) errors.push(`Дублирующийся id: ${o.id}`);
      ids.add(o.id);
      for (const v of [o.position, o.rotation, o.scale]) {
        if (!v || !Number.isFinite(v.x + v.y + v.z)) errors.push(`Некорректный transform у ${o.name}`);
      }
      if (o.geometryParams !== undefined && !validShapeRecord(o.geometryParams, isPrimitiveKind(o.kind) ? shapeFields[o.kind] : [])) {
        errors.push(`Некорректные параметры формы у ${o.name}`);
      }
      if (o.deformation !== undefined && !validShapeRecord(o.deformation, deformationFields)) {
        errors.push(`Некорректная деформация у ${o.name}`);
      }
      if (o.material) {
        if (o.material.metalness < 0 || o.material.metalness > 1) errors.push(`metalness вне [0,1] у ${o.name}`);
        if (o.material.roughness < 0 || o.material.roughness > 1) errors.push(`roughness вне [0,1] у ${o.name}`);
        if (o.material.opacity < 0 || o.material.opacity > 1) errors.push(`opacity вне [0,1] у ${o.name}`);
      }
    }
  }
  if (!Array.isArray(proj.animations)) errors.push('Отсутствует список анимаций');
  return errors.length ? { ok: false, errors } : { ok: true, errors: [], project: proj as unknown as Project };
}
export function validateFileName(name: string, allowed: string[]): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return allowed.includes(ext);
}
