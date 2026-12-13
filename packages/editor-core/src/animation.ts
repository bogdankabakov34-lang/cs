import type { AnimationClip, Keyframe, Vec3, Interpolation } from './types.js';

export function applyEasing(t: number, mode: Interpolation): number {
  const x = Math.min(1, Math.max(0, t));
  switch (mode) {
    case 'linear': return x;
    case 'ease-in': return x * x;
    case 'ease-out': return 1 - (1 - x) * (1 - x);
    case 'ease-in-out': return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
}
export function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }
export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}
/** Сэмплирует значение свойства объекта в момент time. Возвращает null если ключей нет. */
export function sampleProperty(clip: AnimationClip, objectId: string, property: Keyframe['property'], time: number): Vec3 | null {
  const keys = clip.keyframes.filter(k => k.objectId === objectId && k.property === property).sort((a, b) => a.time - b.time);
  if (keys.length === 0) return null;
  if (time <= keys[0].time) return { ...keys[0].value };
  if (time >= keys[keys.length - 1].time) return { ...keys[keys.length - 1].value };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time || 1;
      const raw = (time - a.time) / span;
      return lerpVec3(a.value, b.value, applyEasing(raw, a.interpolation));
    }
  }
  return { ...keys[keys.length - 1].value };
}
export function sampleClip(clip: AnimationClip, time: number): Map<string, Partial<Record<Keyframe['property'], Vec3>>> {
  const out = new Map<string, Partial<Record<Keyframe['property'], Vec3>>>();
  const ids = [...new Set(clip.keyframes.map(k => k.objectId))];
  for (const id of ids) {
    const entry: Partial<Record<Keyframe['property'], Vec3>> = {};
    for (const prop of ['position', 'rotation', 'scale'] as const) {
      const v = sampleProperty(clip, id, prop, time);
      if (v) entry[prop] = v;
    }
    out.set(id, entry);
  }
  return out;
}
export function validateClip(clip: AnimationClip): string[] {
  const errs: string[] = [];
  if (clip.duration <= 0) errs.push('Длительность должна быть > 0');
  for (const k of clip.keyframes) {
    if (k.time < 0 || k.time > clip.duration) errs.push(`Ключ вне диапазона: ${k.time}`);
    if (!Number.isFinite(k.value.x + k.value.y + k.value.z)) errs.push('Некорректное значение ключа');
  }
  return errs;
}
