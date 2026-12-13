import { beforeEach, describe, it, expect } from 'vitest';
import { useEditorStore } from '../src/store.js';
import { defaultProject, demoProject } from '../src/types.js';

const reset = () => useEditorStore.getState().setProject(defaultProject('test'));

describe('editor store', () => {
  beforeEach(reset);

  it('добавляет примитивы и выделяет последний', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    useEditorStore.getState().addPrimitive('sphere');
    const { project } = useEditorStore.getState();
    expect(project.objects).toHaveLength(2);
    expect(project.objects[0].kind).toBe('box');
    expect(project.selectedId).toBe(project.objects[1].id);
    expect(cube.name).toContain('Куб');
  });

  it('добавляет источники света с параметрами', () => {
    const light = useEditorStore.getState().addLight('point');
    expect(light.light?.kind).toBe('point');
    expect(light.light?.intensity).toBeGreaterThan(0);
  });

  it('изменяет transform и материал', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    const st = useEditorStore.getState();
    st.setTransform(cube.id, 'position', { x: 5, y: 0, z: 0 });
    st.setTransform(cube.id, 'scale', { x: 2, y: 2, z: 2 });
    st.setMaterial(cube.id, { color: '#00ff00', metalness: 0.9 });
    const updated = useEditorStore.getState().project.objects[0];
    expect(updated.position.x).toBe(5);
    expect(updated.scale.x).toBe(2);
    expect(updated.material.color).toBe('#00ff00');
    expect(updated.material.metalness).toBe(0.9);
  });

  it('отменяет и повторяет действия', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    useEditorStore.getState().renameObject(cube.id, 'Мой куб');
    expect(useEditorStore.getState().project.objects[0].name).toBe('Мой куб');
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().project.objects[0].name).toContain('Куб');
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().project.objects).toHaveLength(0);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().project.objects).toHaveLength(1);
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().project.objects[0].name).toBe('Мой куб');
  });

  it('очищает future после нового действия', () => {
    useEditorStore.getState().addPrimitive('box');
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().future).toHaveLength(1);
    useEditorStore.getState().addPrimitive('cone');
    expect(useEditorStore.getState().future).toHaveLength(0);
  });

  it('дублирует и удаляет объекты вместе с ключами', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    const st = useEditorStore.getState();
    st.createClip();
    st.setCurrentTime(1);
    st.addKeyframe(cube.id, 'position');
    st.duplicateObject(cube.id);
    expect(useEditorStore.getState().project.objects).toHaveLength(2);
    expect(useEditorStore.getState().project.objects[1].name).toContain('копия');
    useEditorStore.getState().removeObject(cube.id);
    expect(useEditorStore.getState().project.objects).toHaveLength(1);
    expect(useEditorStore.getState().project.animations[0].keyframes).toHaveLength(0);
  });

  it('защищает иерархию от циклов Х', () => {
    const a = useEditorStore.getState().addPrimitive('box');
    const b = useEditorStore.getState().addPrimitive('sphere');
    useEditorStore.getState().setParent(b.id, a.id);
    useEditorStore.getState().setParent(a.id, b.id); // цикл — должен быть отклонён
    const objects = useEditorStore.getState().project.objects;
    expect(objects.find(o => o.id === a.id)?.parentId).toBeUndefined();
    expect(objects.find(o => o.id === b.id)?.parentId).toBe(a.id);
  });

  it('создаёт клип и ключевые кадры для двух точек', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    const st = useEditorStore.getState();
    const clip = st.createClip('Тест');
    st.setCurrentTime(0);
    st.addKeyframe(cube.id, 'position');
    useEditorStore.getState().setTransform(cube.id, 'position', { x: 0, y: 3, z: 0 });
    st.setCurrentTime(2);
    st.addKeyframe(cube.id, 'position');
    const keys = useEditorStore.getState().project.animations[0].keyframes;
    expect(keys).toHaveLength(2);
    expect(keys[1].value.y).toBe(3);
    expect(useEditorStore.getState().activeClipId).toBe(clip.id);
  });

  it('меняет интерполяцию ключа и длительность клипа', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    const st = useEditorStore.getState();
    const clip = st.createClip();
    const key = st.addKeyframe(cube.id, 'rotation');
    expect(key).not.toBeNull();
    st.setKeyframeInterpolation(key!.id, 'ease-in-out');
    st.setClipDuration(clip.id, 6);
    const stored = useEditorStore.getState().project.animations[0];
    expect(stored.keyframes[0].interpolation).toBe('ease-in-out');
    expect(stored.duration).toBe(6);
  });

  it('не добавляет ключ без активного клипа или объекта', () => {
    const cube = useEditorStore.getState().addPrimitive('box');
    expect(useEditorStore.getState().addKeyframe(cube.id, 'position')).toBeNull();
    useEditorStore.getState().createClip();
    expect(useEditorStore.getState().addKeyframe('missing', 'position')).toBeNull();
  });

  it('меняет параметры источника света', () => {
    const light = useEditorStore.getState().addLight('directional');
    useEditorStore.getState().setLightProps(light.id, { intensity: 3, color: '#ff0000' });
    const stored = useEditorStore.getState().project.objects[0];
    expect(stored.light?.intensity).toBe(3);
    expect(stored.light?.color).toBe('#ff0000');
  });

  it('ограничивает историю 50 шагами', () => {
    for (let i = 0; i < 60; i++) useEditorStore.getState().addPrimitive('box');
    expect(useEditorStore.getState().history.length).toBeLessThanOrEqual(50);
  });

  it('демо-проект содержит анимацию с двумя и более ключами', () => {
    const demo = demoProject();
    expect(demo.objects.length).toBeGreaterThanOrEqual(2);
    expect(demo.animations[0].keyframes.length).toBeGreaterThanOrEqual(2);
  });

  it('добавляет импортированный объект и выделяет его', () => {
    const obj = { ...demoProject().objects[0], id: 'imported' };
    useEditorStore.getState().addImportedObject(obj);
    expect(useEditorStore.getState().project.selectedId).toBe('imported');
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().project.objects).toHaveLength(0);
  });
});
