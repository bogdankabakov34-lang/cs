import { describe, it, expect } from 'vitest';
import {
  validateImportFile, validateExportFormat, buildThreeScene, buildThreeAnimation,
  exportSceneDetailed, importModelDetailed, collectWithDescendants, fileExtension,
} from '../src/index.js';
import type { AnimationClip, SceneObject } from '@mcp3d/editor-core';

const makeObject = (id: string, patch: Partial<SceneObject> = {}): SceneObject => ({
  id, name: `Object ${id}`, kind: 'box',
  position: { x: 1, y: 2, z: 3 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
  visible: true, material: { color: '#ff0000', metalness: 0, roughness: 1, opacity: 1, transparent: false },
  ...patch,
});

describe('validation', () => {
  it('принимает поддерживаемые форматы', () => {
    for (const ext of ['glb', 'gltf', 'obj', 'stl']) expect(validateImportFile(`model.${ext}`, 1024)).toBeNull();
  });
  it('отклоняет неизвестное расширение, пустой и огромный файл', () => {
    expect(validateImportFile('model.exe', 1024)).toMatch(/Неподдерживаемый/);
    expect(validateImportFile('model.glb', 0)).toMatch(/пустой/);
    expect(validateImportFile('model.glb', 500 * 1024 * 1024)).toMatch(/слишком большой/);
    expect(validateImportFile('model.GLB', 10)).toBeNull();
  });
  it('проверяет формат экспорта и расширение', () => {
    expect(validateExportFormat('glb')).toBe(true);
    expect(validateExportFormat('fbx')).toBe(false);
    expect(fileExtension('a.b.stl')).toBe('stl');
  });
});

describe('scene building', () => {
  it('создаёт узлы с трансформами и материалами', () => {
    const scene = buildThreeScene([makeObject('1')]);
    expect(scene.children).toHaveLength(1);
    expect(scene.children[0].position.x).toBe(1);
    expect(scene.children[0].name).toBe('Object 1');
  });
  it('поддерживает иерархию родитель → потомок', () => {
    const scene = buildThreeScene([makeObject('p'), makeObject('c', { parentId: 'p' })]);
    expect(scene.children).toHaveLength(1);
    expect(scene.children[0].children).toHaveLength(1);
  });
  it('создаёт источники света', () => {
    const scene = buildThreeScene([makeObject('l', { kind: 'group', light: { kind: 'point', intensity: 2, color: '#ffffff' } })]);
    expect((scene.children[0] as { isLight?: boolean }).isLight).toBe(true);
  });
  it('collectWithDescendants возвращает объект и детей', () => {
    const objects = [makeObject('p'), makeObject('c', { parentId: 'p' }), makeObject('x')];
    expect(collectWithDescendants(objects, 'p').map(o => o.id).sort()).toEqual(['c', 'p']);
  });
});

describe('animation tracks', () => {
  const clip: AnimationClip = {
    id: 'c', name: 'Clip', duration: 2, loop: true,
    keyframes: [
      { id: 'k1', objectId: '1', time: 0, property: 'position', value: { x: 0, y: 0, z: 0 }, interpolation: 'linear' },
      { id: 'k2', objectId: '1', time: 2, property: 'position', value: { x: 4, y: 0, z: 0 }, interpolation: 'linear' },
      { id: 'k3', objectId: '1', time: 0, property: 'rotation', value: { x: 0, y: 0, z: 0 }, interpolation: 'linear' },
      { id: 'k4', objectId: '1', time: 2, property: 'rotation', value: { x: 0, y: Math.PI, z: 0 }, interpolation: 'linear' },
    ],
  };
  it('конвертирует ключи в треки позиции и кватерниона', () => {
    const three = buildThreeAnimation(clip, [makeObject('1')]);
    expect(three).not.toBeNull();
    expect(three!.tracks.map(t => t.name).sort()).toEqual(['Object 1.position', 'Object 1.quaternion']);
    expect(three!.duration).toBe(2);
  });
  it('возвращает null для пустого клипа', () => {
    expect(buildThreeAnimation({ ...clip, keyframes: [] }, [])).toBeNull();
  });
});

describe('gltf export', () => {
  it('экспортирует GLB с анимацией и материалами', async () => {
    const objects = [makeObject('1')];
    const clip: AnimationClip = { id: 'c', name: 'Clip', duration: 1, loop: false, keyframes: [
      { id: 'k1', objectId: '1', time: 0, property: 'position', value: { x: 0, y: 0, z: 0 }, interpolation: 'linear' },
      { id: 'k2', objectId: '1', time: 1, property: 'position', value: { x: 2, y: 0, z: 0 }, interpolation: 'ease-out' },
    ]};
    const result = await exportSceneDetailed(objects, { format: 'glb', animations: [clip] });
    expect(result.data).toBeInstanceOf(ArrayBuffer);
    expect((result.data as ArrayBuffer).byteLength).toBeGreaterThan(200);
    expect(result.animationCount).toBe(1);
    expect(result.filename).toBe('scene.glb');
    const header = new TextDecoder().decode(new Uint8Array(result.data as ArrayBuffer, 0, 4));
    expect(header).toBe('glTF');
  });
  it('экспортирует glTF как JSON с анимацией', async () => {
    const objects = [makeObject('1')];
    const result = await exportSceneDetailed(objects, { format: 'gltf' });
    const json = JSON.parse(result.data as string) as { asset?: { version?: string } };
    expect(json.asset?.version).toBeTruthy();
    expect(result.mime).toBe('model/gltf+json');
  });
  it('экспортирует OBJ и STL без анимаций', async () => {
    const objects = [makeObject('1')];
    const obj = await exportSceneDetailed(objects, { format: 'obj' });
    expect(typeof obj.data).toBe('string');
    expect((obj.data as string).length).toBeGreaterThan(0);
    expect(obj.animationCount).toBe(0);
    const stl = await exportSceneDetailed(objects, { format: 'stl' });
    expect((stl.data as ArrayBuffer).byteLength).toBeGreaterThan(0);
  });
  it('экспорт выбранного объекта не включает остальные', async () => {
    const objects = [makeObject('1'), makeObject('2')];
    const result = await exportSceneDetailed(objects, { format: 'gltf', selectedId: '2' });
    const json = JSON.parse(result.data as string) as { nodes?: Array<{ name?: string }> };
    expect(json.nodes?.map(n => n.name)).toEqual(['Object 2']);
  });
  it('бросает понятную ошибку при пустой сцене', async () => {
    await expect(exportSceneDetailed([], { format: 'glb' })).rejects.toThrow(/Нечего экспортировать/);
  });
});

describe('import', () => {
  it('импортирует OBJ с настоящей геометрией', async () => {
    const objText = ['v 0 0 0', 'v 1 0 0', 'v 0 1 0', 'f 1 2 3'].join('\n');
    const result = await importModelDetailed('triangle.obj', objText);
    expect(result.objects).toHaveLength(1);
    expect(result.vertexCount).toBe(3);
    expect(result.objects[0].kind).toBe('mesh');
    expect(result.objects[0].meshData?.indices.length).toBe(3);
  });
  it('импортирует STL и нормализует масштаб', async () => {
    // бинарный STL: заголовок 80 байт + count + треугольник
    const buffer = new ArrayBuffer(84 + 50);
    const view = new DataView(buffer);
    view.setUint32(80, 1, true);
    const floats = [0, 0, 1, 0, 0, 0, 100, 0, 0, 0, 100, 0];
    floats.forEach((f, i) => view.setFloat32(84 + i * 4, f, true));
    const result = await importModelDetailed('big.stl', buffer);
    expect(result.vertexCount).toBe(3);
    expect(result.objects[0].scale.x).toBeLessThan(1);
  });
  it('не падает и сообщает об ошибке на мусорном STL', async () => {
    const garbage = new Uint8Array([1, 2, 3, 4]).buffer;
    await expect(importModelDetailed('broken.stl', garbage)).rejects.toThrow();
  });
});
