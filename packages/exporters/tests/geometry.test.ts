import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { defaultMaterial, type PrimitiveKind, type SceneObject } from '@mcp3d/editor-core';
import { buildObjectGeometry, buildThreeObject, exportSceneDetailed, importModelDetailed } from '../src/index.js';

const object = (patch: Partial<SceneObject> = {}): SceneObject => ({
  id: 'shape', name: 'Shape', kind: 'box', position: { x: 0, y: 0, z: 0 },
  rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
  visible: true, material: defaultMaterial(), ...patch,
});
const dimensions = (geo: THREE.BufferGeometry) => geo.boundingBox!.getSize(new THREE.Vector3());

describe('общая геометрия для вьюпорта и экспорта', () => {
  it('учитывает размеры куба и его сегменты', () => {
    const geo = buildObjectGeometry(object({ geometryParams: { width: 2, height: 3, depth: 4, heightSegments: 8 } }));
    expect(dimensions(geo).toArray()).toEqual([2, 3, 4]);
    expect(geo.getAttribute('position').count).toBeGreaterThan(24);
  });

  it.each([
    ['sphere', { radius: 2 }, [4, 4, 4]],
    ['cylinder', { radiusTop: 1, radiusBottom: 2, height: 3 }, [4, 3, 4]],
    ['cone', { radius: 2, height: 5 }, [4, 5, 4]],
    ['plane', { width: 3, height: 4 }, [3, 4, 0]],
  ] as [PrimitiveKind, Record<string, number>, number[]][])('строит %s по параметрам', (kind, geometryParams, expected) => {
    const geo = buildObjectGeometry(object({ kind, geometryParams }));
    dimensions(geo).toArray().forEach((n, i) => expect(n).toBeCloseTo(expected[i]));
    const positions = geo.getAttribute('position');
    expect(Array.from(positions.array).every(Number.isFinite)).toBe(true);
  });

  it('скручивает и сужает в локальной Y без изменения источника', () => {
    const source = object({ geometryParams: { heightSegments: 8 }, deformation: { twist: 90, taper: 1 } });
    const before = JSON.stringify(source);
    const geo = buildObjectGeometry(source);
    const base = buildObjectGeometry(object({ geometryParams: source.geometryParams }));
    expect(Array.from(geo.getAttribute('position').array)).not.toEqual(Array.from(base.getAttribute('position').array));
    expect(dimensions(geo).y).toBe(1);
    expect(dimensions(geo).x).toBeGreaterThan(2);
    expect(JSON.stringify(source)).toBe(before);
    expect(Array.from(geo.getAttribute('normal').array).every(Number.isFinite)).toBe(true);
    expect(geo.boundingSphere!.radius).toBeGreaterThan(0);
  });

  it('сужение меняет верх, но не основание', () => {
    const geo = buildObjectGeometry(object({ deformation: { twist: 0, taper: -0.5 } }));
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      expect(Math.abs(pos.getX(i))).toBeCloseTo(pos.getY(i) > 0 ? 0.25 : 0.5);
    }
  });

  it('деформирует импортированную сетку без мутации и накопления изменений', () => {
    const meshData = { positions: [-1, -1, 0, 1, -1, 0, 1, 1, 0], indices: [0, 1, 2] };
    const snapshot = JSON.stringify(meshData);
    const src = object({ kind: 'mesh', meshData, deformation: { twist: 90, taper: 1 } });
    const first = buildObjectGeometry(src);
    const second = buildObjectGeometry(src);
    expect(Array.from(first.getAttribute('position').array)).toEqual(Array.from(second.getAttribute('position').array));
    expect(JSON.stringify(meshData)).toBe(snapshot);
    // A flat mesh along Y must not divide by zero.
    const flat = buildObjectGeometry({ ...src, meshData: { positions: [0, 0, 0, 1, 0, 0, 0, 0, 1], indices: [0, 1, 2] } });
    expect(Array.from(flat.getAttribute('position').array).every(Number.isFinite)).toBe(true);
  });

  it('сохраняет прежнюю геометрию без параметров и ограничивает нагрузку', () => {
    expect(dimensions(buildObjectGeometry(object())).toArray()).toEqual([1, 1, 1]);
    const heavy = buildObjectGeometry(object({ geometryParams: { widthSegments: 1e9, heightSegments: 1e9, depthSegments: 1e9 } }));
    expect(heavy.getAttribute('position').count).toBeLessThan(33000);
  });

  it.each(['glb', 'obj', 'stl'] as const)('экспорт %s запекает ту же форму и материал, что в preview', async format => {
    const source = object({ geometryParams: { width: 3, height: 2, depth: 4, heightSegments: 8 }, deformation: { twist: 90, taper: 0.5 } });
    const preview = buildThreeObject(source) as THREE.Mesh;
    const expected = dimensions(preview.geometry);
    const result = await exportSceneDetailed([source], { format });
    const data = typeof result.data === 'string' ? result.data
      : ArrayBuffer.isView(result.data) ? result.data.buffer.slice(result.data.byteOffset, result.data.byteOffset + result.data.byteLength) as ArrayBuffer
      : result.data;
    const imported = await importModelDetailed(`shape.${format}`, data);
    // Compare source local geometry; importer keeps geometry and adds a display scale.
    const actual = buildThreeObject(imported.objects[0]) as THREE.Mesh;
    dimensions(actual.geometry).toArray().forEach((n, i) => expect(n).toBeCloseTo(expected.toArray()[i], 3));
    if (format === 'glb') expect(imported.objects[0].material.color).toBe(source.material.color);
  });
});
