export type Vec3 = { x: number; y: number; z: number };
export interface MeshData {
  positions: number[];
  indices: number[];
  normals?: number[];
  /** триангулированная геометрия в локальных координатах, позиции в метрах */
}
export type PrimitiveKind = 'box' | 'sphere' | 'cylinder' | 'plane' | 'cone';
export type LightKind = 'point' | 'directional' | 'ambient';
export type Interpolation = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
export type TransformProperty = 'position' | 'rotation' | 'scale';

export interface MaterialProps {
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
  transparent: boolean;
}

export interface SceneObject {
  id: string;
  name: string;
  kind: PrimitiveKind | LightKind | 'mesh' | 'group';
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
  visible: boolean;
  material: MaterialProps;
  light?: { kind: LightKind; intensity: number; color: string };
  /** Геометрия, полученная импортом (GLB/GLTF/OBJ/STL). Хранится как plain-данные, чтобы проект оставался JSON. */
  meshData?: MeshData;
  parentId?: string;
  geometryParams?: Record<string, number>;
  /** Неразрушающие деформации вдоль локальной оси Y; twist в градусах. */
  deformation?: { twist: number; taper: number };
}

export interface Keyframe {
  id: string;
  objectId: string;
  time: number;
  property: TransformProperty;
  value: Vec3;
  interpolation: Interpolation;
}

export interface AnimationClip {
  id: string;
  name: string;
  duration: number;
  loop: boolean;
  keyframes: Keyframe[];
}

export interface CameraSettings {
  position: Vec3;
  target: Vec3;
  fov: number;
}

export interface Project {
  version: 1;
  name: string;
  objects: SceneObject[];
  animations: AnimationClip[];
  camera: CameraSettings;
  selectedId: string | null;
  updatedAt: string;
}

export const defaultMaterial = (): MaterialProps => ({
  color: '#4f8ff7', metalness: 0.1, roughness: 0.6, opacity: 1, transparent: false,
});
export const defaultProject = (name = 'Без названия'): Project => ({
  version: 1, name, objects: [], animations: [], selectedId: null,
  camera: { position: { x: 5, y: 4, z: 6 }, target: { x: 0, y: 0, z: 0 }, fov: 50 },
  updatedAt: new Date().toISOString(),
});
/** Демо-проект: куб с материалом и двухкадровой анимацией — для быстрого онбординга. */
export function demoProject(): Project {
  const cube: SceneObject = {
    id: 'demo_cube', name: 'Куб (демо)', kind: 'box',
    position: { x: -1.5, y: 0.5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
    visible: true, material: { color: '#f97316', metalness: 0.35, roughness: 0.3, opacity: 1, transparent: false },
  };
  const sphere: SceneObject = {
    id: 'demo_sphere', name: 'Сфера (демо)', kind: 'sphere',
    position: { x: 1.5, y: 0.6, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1.2, y: 1.2, z: 1.2 },
    visible: true, material: { color: '#3b82f6', metalness: 0.7, roughness: 0.15, opacity: 1, transparent: false },
  };
  return {
    version: 1, name: 'Демо-сцена', objects: [cube, sphere], selectedId: cube.id,
    camera: { position: { x: 5, y: 4, z: 7 }, target: { x: 0, y: 0.5, z: 0 }, fov: 50 },
    animations: [{
      id: 'demo_clip', name: 'Прыжок куба', duration: 2, loop: true,
      keyframes: [
        { id: 'demo_k1', objectId: cube.id, time: 0, property: 'position', value: { x: -1.5, y: 0.5, z: 0 }, interpolation: 'ease-in-out' },
        { id: 'demo_k2', objectId: cube.id, time: 1, property: 'position', value: { x: -1.5, y: 2.2, z: 0 }, interpolation: 'ease-in-out' },
        { id: 'demo_k3', objectId: cube.id, time: 2, property: 'position', value: { x: -1.5, y: 0.5, z: 0 }, interpolation: 'ease-in-out' },
        { id: 'demo_k4', objectId: sphere.id, time: 0, property: 'rotation', value: { x: 0, y: 0, z: 0 }, interpolation: 'linear' },
        { id: 'demo_k5', objectId: sphere.id, time: 2, property: 'rotation', value: { x: 0, y: Math.PI * 2, z: 0 }, interpolation: 'linear' },
      ],
    }],
    updatedAt: new Date().toISOString(),
  };
}
export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36)}`;
}
