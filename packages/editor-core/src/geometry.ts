import type { PrimitiveKind, SceneObject } from './types.js';

export interface ShapeField {
  key: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
}
const size = (key: string, defaultValue = 1, min = 0.01): ShapeField => ({ key, defaultValue, min, max: 100, step: 0.1 });
const segments = (key: string, defaultValue = 1, min = 1, max = 64): ShapeField => ({ key, defaultValue, min, max, step: 1 });

/** Bounded tessellation: at most ~33k vertices per primitive. */
export const shapeFields: Record<PrimitiveKind, ShapeField[]> = {
  box: [size('width'), size('height'), size('depth'), segments('widthSegments'), segments('heightSegments'), segments('depthSegments')],
  sphere: [size('radius', 0.5), segments('widthSegments', 32, 3, 128), segments('heightSegments', 16, 2)],
  cylinder: [size('radiusTop', 0.5, 0), size('radiusBottom', 0.5), size('height'), segments('radialSegments', 32, 3, 128), segments('heightSegments')],
  cone: [size('radius', 0.5), size('height'), segments('radialSegments', 32, 3, 128), segments('heightSegments')],
  plane: [size('width', 2), size('height', 2), segments('widthSegments'), segments('heightSegments')],
};
export function isPrimitiveKind(kind: string): kind is PrimitiveKind {
  return Object.prototype.hasOwnProperty.call(shapeFields, kind);
}
export function clampShapeValue(field: ShapeField, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return field.defaultValue;
  const clamped = Math.min(field.max, Math.max(field.min, value));
  return field.step === 1 ? Math.round(clamped) : clamped;
}
export function normalizedGeometryParams(kind: PrimitiveKind, params?: Record<string, number>): Record<string, number> {
  return Object.fromEntries(shapeFields[kind].map(f => [f.key, clampShapeValue(f, params?.[f.key])]));
}
export interface Deformation { twist: number; taper: number; }
export const deformationFields: ShapeField[] = [
  { key: 'twist', defaultValue: 0, min: -360, max: 360, step: 1 },
  { key: 'taper', defaultValue: 0, min: -0.95, max: 2, step: 0.05 },
];
export function normalizedDeformation(value?: Partial<Deformation>): Deformation {
  return {
    twist: clampShapeValue(deformationFields[0], value?.twist),
    taper: clampShapeValue(deformationFields[1], value?.taper),
  };
}
export function canEditShape(obj: SceneObject): boolean {
  return !obj.light && (!!obj.meshData || isPrimitiveKind(obj.kind));
}
