import { beforeEach, describe, expect, it } from 'vitest';
import {
  useEditorStore, defaultProject, normalizedGeometryParams, normalizedDeformation,
  shapeFields, validateProject, type PrimitiveKind,
} from '../src/index.js';

const st = () => useEditorStore.getState();
const obj = () => st().project.objects[0];
beforeEach(() => st().setProject(defaultProject()));

describe('параметрическое редактирование', () => {
  it('сохраняет прежние размеры старых примитивов без параметров', () => {
    expect(normalizedGeometryParams('box')).toMatchObject({ width: 1, height: 1, depth: 1 });
    expect(normalizedGeometryParams('sphere')).toMatchObject({ radius: 0.5, widthSegments: 32, heightSegments: 16 });
    expect(normalizedGeometryParams('plane')).toMatchObject({ width: 2, height: 2 });
    expect(normalizedDeformation()).toEqual({ twist: 0, taper: 0 });
  });

  it('поддерживает частичные правки, undo/redo и независимость масштаба', () => {
    const { id } = st().addPrimitive('box');
    st().setTransform(id, 'scale', { x: 2, y: 3, z: 4 });
    st().setGeometryParams(id, { width: 3 });
    st().setGeometryParams(id, { height: 5 });
    expect(obj().geometryParams).toMatchObject({ width: 3, height: 5, depth: 1 });
    expect(obj().scale).toEqual({ x: 2, y: 3, z: 4 });
    st().undo();
    expect(obj().geometryParams?.height).toBe(1);
    st().redo();
    expect(obj().geometryParams?.height).toBe(5);
  });

  it('ограничивает отрицательные размеры, огромные сегменты, NaN и Infinity', () => {
    const { id } = st().addPrimitive('sphere');
    st().setGeometryParams(id, { radius: -10, widthSegments: 1e12, heightSegments: 4.7, unknown: 9 });
    expect(obj().geometryParams).toEqual({ radius: 0.01, widthSegments: 128, heightSegments: 5 });
    st().setGeometryParams(id, { radius: NaN, heightSegments: Infinity });
    expect(obj().geometryParams).toEqual({ radius: 0.5, widthSegments: 128, heightSegments: 16 });
    st().setDeformation(id, { twist: 900, taper: -5 });
    expect(obj().deformation).toEqual({ twist: 360, taper: -0.95 });
  });

  it('не засоряет историю пустыми правками и не меняет свет', () => {
    const cube = st().addPrimitive('box');
    const light = st().addLight('point');
    const count = st().history.length;
    st().setGeometryParams(cube.id, { width: 1, unknown: 42 });
    st().setGeometryParams('missing', { width: 2 });
    st().setGeometryParams(light.id, { width: 2 });
    st().setDeformation(light.id, { twist: 90 });
    st().setDeformation(cube.id, { twist: 0 });
    expect(st().history).toHaveLength(count);
  });

  it('сбрасывает форму одним шагом, сохраняя материал и transform', () => {
    const { id } = st().addPrimitive('cylinder');
    st().setGeometryParams(id, { radiusTop: 0, height: 3, heightSegments: 16 });
    st().setDeformation(id, { twist: 90, taper: 0.5 });
    const before = JSON.parse(JSON.stringify(obj()));
    st().resetShape(id);
    expect(obj().geometryParams).toBeUndefined();
    expect(obj().deformation).toBeUndefined();
    expect(obj().material).toEqual(before.material);
    expect(obj().position).toEqual(before.position);
    st().undo();
    expect(obj()).toEqual(before);
  });

  it('сохраняет параметры в JSON и при дублировании без общих ссылок', () => {
    const { id } = st().addPrimitive('cone');
    st().setGeometryParams(id, { height: 4 });
    st().setDeformation(id, { taper: 1 });
    const saved = JSON.parse(JSON.stringify(st().project));
    expect(validateProject(saved).ok).toBe(true);
    st().setProject(saved);
    st().duplicateObject(id);
    const copy = st().project.objects[1];
    expect(copy.geometryParams).toEqual(obj().geometryParams);
    expect(copy.deformation).toEqual(obj().deformation);
    st().setGeometryParams(copy.id, { height: 8 });
    expect(obj().geometryParams?.height).toBe(4);
  });

  it('отклоняет повреждённые параметры загружаемого проекта', () => {
    st().addPrimitive('box');
    for (const geometryParams of [null, [], { width: -1 }, { widthSegments: 1e12 }, { heightSegments: 2.2 }, { width: '3' }]) {
      const p = { ...st().project, objects: [{ ...obj(), geometryParams }] };
      expect(validateProject(p).ok).toBe(false);
    }
    expect(validateProject({ ...st().project, objects: [{ ...obj(), deformation: { twist: Infinity } }] }).ok).toBe(false);
    expect(validateProject(st().project).ok).toBe(true);
  });

  it('даёт ограниченную детализацию для каждой фигуры', () => {
    for (const kind of Object.keys(shapeFields) as PrimitiveKind[]) {
      const params = normalizedGeometryParams(kind, Object.fromEntries(shapeFields[kind].map(f => [f.key, 1e12])));
      for (const field of shapeFields[kind]) expect(params[field.key]).toBeLessThanOrEqual(field.max);
    }
  });
});
