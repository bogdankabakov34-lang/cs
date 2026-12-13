import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import type { SceneObject, AnimationClip, MeshData, LightKind, MaterialProps } from '@mcp3d/editor-core';
import { defaultMaterial, uid } from '@mcp3d/editor-core';

export type ExportFormat = 'glb' | 'gltf' | 'obj' | 'stl';
export const IMPORT_FORMATS = ['glb', 'gltf', 'obj', 'stl'] as const;
export const EXPORT_FORMATS = ['glb', 'gltf', 'obj', 'stl'] as const;
export const ANIMATED_FORMATS: readonly ExportFormat[] = ['glb', 'gltf'];
export const MAX_IMPORT_MB = 200;

export function fileExtension(name: string): string {
  return name.split('.').pop()?.toLowerCase() ?? '';
}
export function validateImportFile(name: string, sizeBytes: number, maxMB = MAX_IMPORT_MB): string | null {
  const ext = fileExtension(name);
  if (!(IMPORT_FORMATS as readonly string[]).includes(ext)) return `Неподдерживаемый формат: .${ext || '?'}. Разрешены: ${IMPORT_FORMATS.join(', ')}`;
  if (sizeBytes <= 0) return 'Файл пустой или повреждён';
  if (sizeBytes > maxMB * 1024 * 1024) return `Файл слишком большой (максимум ${maxMB} МБ)`;
  return null;
}
export function validateExportFormat(fmt: string): fmt is ExportFormat {
  return (EXPORT_FORMATS as readonly string[]).includes(fmt);
}

/** Простые источники света: только они поддерживаются в MVP. */
export function buildLight(kind: LightKind, intensity: number, color: string): THREE.Light {
  if (kind === 'ambient') return new THREE.AmbientLight(color, intensity);
  if (kind === 'directional') return new THREE.DirectionalLight(color, intensity);
  return new THREE.PointLight(color, intensity, 0, 2);
}

function meshFromData(data: MeshData, material: THREE.Material): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  if (data.normals?.length === data.positions.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
  if (data.indices.length) geo.setIndex(data.indices);
  if (!data.normals?.length) geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/** Собирает иерархию без циклических связей; возвращает добавленные корневые узлы. */
export function attachObjectsToScene(scene: THREE.Object3D, objects: SceneObject[]): void {
  const built = new Map<string, THREE.Object3D>();
  for (const o of objects) built.set(o.id, buildThreeObject(o));
  const present = new Set(objects.map(o => o.id));
  for (const o of objects) {
    const node = built.get(o.id)!;
    const parent = o.parentId && present.has(o.parentId) && o.parentId !== o.id ? built.get(o.parentId) : null;
    if (parent && !parent.getObjectById(node.id)) parent.add(node);
    else scene.add(node);
  }
}
export function buildThreeObject(obj: SceneObject): THREE.Object3D {
  let node: THREE.Object3D;
  if (obj.light) {
    node = buildLight(obj.light.kind, obj.light.intensity, obj.light.color);
  } else {
    const mat = new THREE.MeshStandardMaterial({
      color: obj.material.color, metalness: obj.material.metalness, roughness: obj.material.roughness,
      transparent: obj.material.transparent, opacity: obj.material.opacity, side: THREE.DoubleSide,
    });
    if (obj.meshData) node = meshFromData(obj.meshData, mat);
    else switch (obj.kind) {
      case 'box': node = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat); break;
      case 'sphere': node = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 16), mat); break;
      case 'cylinder': node = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 32), mat); break;
      case 'plane': node = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); break;
      case 'cone': node = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 32), mat); break;
      default: node = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    }
  }
  node.name = obj.name;
  node.position.set(obj.position.x, obj.position.y, obj.position.z);
  node.rotation.set(obj.rotation.x, obj.rotation.y, obj.rotation.z);
  node.scale.set(obj.scale.x, obj.scale.y, obj.scale.z);
  node.visible = obj.visible;
  node.userData.editorId = obj.id;
  return node;
}
export function buildThreeScene(objects: SceneObject[]): THREE.Scene {
  const scene = new THREE.Scene();
  scene.name = 'MCP3D Scene';
  attachObjectsToScene(scene, objects);
  return scene;
}
export function buildThreeAnimation(clip: AnimationClip, objects: SceneObject[]): THREE.AnimationClip | null {
  if (clip.keyframes.length === 0) return null;
  const byId = new Map(objects.map(o => [o.id, o.name]));
  const tracks: THREE.KeyframeTrack[] = [];
  const groups = new Map<string, typeof clip.keyframes>();
  for (const k of clip.keyframes) {
    const name = byId.get(k.objectId) ?? k.objectId;
    const key = `${name}::${k.property}`;
    const list = groups.get(key) ?? [];
    list.push(k);
    groups.set(key, list);
  }
  for (const [key, keys] of groups) {
    const sorted = [...keys].sort((a, b) => a.time - b.time);
    const times = sorted.map(k => k.time);
    const [nodeName, prop] = key.split('::');
    if (prop === 'rotation') {
      const quats = sorted.flatMap(k => {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(k.value.x, k.value.y, k.value.z));
        return [q.x, q.y, q.z, q.w];
      });
      tracks.push(new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, quats));
    } else {
      const values = sorted.flatMap(k => [k.value.x, k.value.y, k.value.z]);
      tracks.push(new THREE.VectorKeyframeTrack(`${nodeName}.${prop}`, times, values));
    }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

export function collectWithDescendants(objects: SceneObject[], rootId: string): SceneObject[] {
  const children = new Map<string, string[]>();
  for (const o of objects) { if (o.parentId) children.set(o.parentId, [...(children.get(o.parentId) ?? []), o.id]); }
  const result: SceneObject[] = [];
  const byId = new Map(objects.map(o => [o.id, o]));
  const walk = (id: string): void => {
    const o = byId.get(id);
    if (!o) return;
    result.push(o);
    for (const c of children.get(id) ?? []) walk(c);
  };
  walk(rootId);
  return result.length ? result : objects.filter(o => o.id === rootId);
}
export interface ExportOptions { format: ExportFormat; animations?: AnimationClip[]; selectedId?: string | null; }
export interface ExportResult { data: ArrayBuffer | string; mime: string; filename: string; animationCount: number; }

export async function exportSceneDetailed(objects: SceneObject[], options: ExportOptions): Promise<ExportResult> {
  const { format, animations = [], selectedId } = options;
  const used = selectedId ? collectWithDescendants(objects, selectedId) : objects;
  if (used.length === 0) throw new Error('Нечего экспортировать: добавьте объект в сцену');
  const scene = buildThreeScene(used);
  const idSet = new Set(used.map(o => o.id));
  const clips = ANIMATED_FORMATS.includes(format)
    ? animations.map(c => buildThreeAnimation({ ...c, keyframes: c.keyframes.filter(k => idSet.has(k.objectId)) }, used))
        .filter((c): c is THREE.AnimationClip => !!c && c.tracks.length > 0)
    : [];
  const name = selectedId ? (used[0].name || 'object') : 'scene';
  if (format === 'glb' || format === 'gltf') {
    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(scene, { binary: format === 'glb', animations: clips, trs: true });
    if (format === 'gltf') {
      return { data: JSON.stringify(result, null, 2), mime: 'model/gltf+json', filename: `${name}.gltf`, animationCount: clips.length };
    }
    return { data: result as ArrayBuffer, mime: 'model/gltf-binary', filename: `${name}.glb`, animationCount: clips.length };
  }
  if (format === 'obj') return { data: new OBJExporter().parse(scene), mime: 'text/plain', filename: `${name}.obj`, animationCount: 0 };
  const stl = new STLExporter().parse(scene, { binary: true });
  return { data: stl as unknown as ArrayBuffer, mime: 'model/stl', filename: `${name}.stl`, animationCount: 0 };
}

export async function exportScene(objects: SceneObject[], format: ExportFormat, animations: AnimationClip[] = [], selectedId?: string | null): Promise<ArrayBuffer | string> {
  return (await exportSceneDetailed(objects, { format, animations, selectedId })).data;
}

function geometryToMeshData(objects: THREE.Object3D[]): { data: MeshData; material: MaterialProps } | null {
  const merged: MeshData = { positions: [], indices: [], normals: [] };
  let material: MaterialProps | null = null;
  let hasNormals = true;
  for (const root of objects) {
    root.updateWorldMatrix(true, true);
    root.traverse(child => {
      const mesh = child as THREE.Mesh;
      const geo = mesh.geometry as THREE.BufferGeometry | undefined;
      if (!geo || !mesh.isMesh) return;
      const pos = geo.getAttribute('position');
      if (!pos) return;
      const normal = geo.getAttribute('normal');
      const matrix = new THREE.Matrix4().copy(mesh.matrixWorld);
      const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
      const offset = merged.positions.length / 3;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(matrix);
        merged.positions.push(v.x, v.y, v.z);
        if (normal) {
          v.fromBufferAttribute(normal as THREE.BufferAttribute, i).applyMatrix3(normalMatrix).normalize();
          merged.normals!.push(v.x, v.y, v.z);
        } else hasNormals = false;
      }
      if (geo.index) {
        for (let i = 0; i < geo.index.count; i++) merged.indices.push((geo.index.getX(i) + offset));
      } else {
        for (let i = 0; i < pos.count; i++) merged.indices.push(i + offset);
      }
      const m = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (!material && m && 'color' in m) {
        material = {
          color: `#${m.color.getHexString()}`,
          metalness: typeof m.metalness === 'number' ? m.metalness : 0.1,
          roughness: typeof m.roughness === 'number' ? m.roughness : 0.6,
          opacity: typeof m.opacity === 'number' ? m.opacity : 1,
          transparent: !!m.transparent,
        };
      }
    });
  }
  if (merged.positions.length === 0) return null;
  if (!hasNormals) delete merged.normals;
  return { data: merged, material: material ?? defaultMaterial() };
}

export interface ImportResult { objects: SceneObject[]; format: string; vertexCount: number; }
/** Импорт модели: результат — один объект SceneObject с объединённой геометрией (MVP не строит иерархию). */
export async function importModelDetailed(name: string, data: ArrayBuffer | string, onProgress?: (p: number) => void): Promise<ImportResult> {
  const ext = fileExtension(name);
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  const err = validateImportFile(name, bytes.byteLength);
  if (err) throw new Error(err);
  onProgress?.(0.1);
  let roots: THREE.Object3D[] = [];
  if (ext === 'glb' || ext === 'gltf') {
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(buffer, '');
    roots = [gltf.scene];
  } else if (ext === 'obj') {
    roots = [new OBJLoader().parse(new TextDecoder().decode(bytes))];
  } else {
    const geo = new STLLoader().parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    roots = [new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#4f8ff7' }))];
  }
  onProgress?.(0.7);
  const converted = geometryToMeshData(roots);
  if (!converted) throw new Error('В файле не найдено полигональной геометрии');
  const mesh = converted.data;
  // нормализуем масштаб, чтобы модель была видна в сцене по умолчанию
  let maxAbs = 0;
  for (const v of mesh.positions) maxAbs = Math.max(maxAbs, Math.abs(v));
  let scale = 1;
  if (maxAbs > 10 || (maxAbs < 0.3 && maxAbs > 0)) scale = 2 / maxAbs;
  const safeName = name.replace(/\.[^.]+$/, '');
  const obj: SceneObject = {
    id: uid('mesh'), name: safeName, kind: 'mesh',
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { x: scale, y: scale, z: scale },
    visible: true, material: converted.material, meshData: mesh,
  };
  onProgress?.(1);
  return { objects: [obj], format: ext, vertexCount: mesh.positions.length / 3 };
}

export async function importModel(name: string, data: ArrayBuffer | string): Promise<SceneObject> {
  return (await importModelDetailed(name, data)).objects[0];
}
