import { create } from 'zustand';
import type { Project, SceneObject, Vec3, MaterialProps, PrimitiveKind, LightKind, AnimationClip, Keyframe, Interpolation, TransformProperty } from './types.js';
import { defaultProject, defaultMaterial, uid } from './types.js';

import { canEditShape, isPrimitiveKind, normalizedGeometryParams, normalizedDeformation, type Deformation } from './geometry.js';

interface HistoryEntry { label: string; project: Project; }
interface EditorState {
  project: Project;
  history: HistoryEntry[];
  future: HistoryEntry[];
  gizmoMode: 'move' | 'rotate' | 'scale';
  currentTime: number;
  playing: boolean;
  recording: boolean;
  activeClipId: string | null;
  setProject: (p: Project) => void;
  pushHistory: (label: string) => void;
  undo: () => void;
  redo: () => void;
  addPrimitive: (kind: PrimitiveKind) => SceneObject;
  addLight: (kind: LightKind) => SceneObject;
  removeObject: (id: string) => void;
  duplicateObject: (id: string) => void;
  renameObject: (id: string, name: string) => void;
  setTransform: (id: string, prop: TransformProperty, value: Vec3) => void;
  setGeometryParams: (id: string, patch: Record<string, number>) => void;
  setDeformation: (id: string, patch: Partial<Deformation>) => void;
  resetShape: (id: string) => void;
  setMaterial: (id: string, patch: Partial<MaterialProps>) => void;
  setVisible: (id: string, visible: boolean) => void;
  select: (id: string | null) => void;
  setGizmoMode: (m: 'move' | 'rotate' | 'scale') => void;
  setCurrentTime: (t: number) => void;
  setPlaying: (p: boolean) => void;
  setRecording: (r: boolean) => void;
  createClip: (name?: string) => AnimationClip;
  setActiveClip: (id: string | null) => void;
  addKeyframe: (objectId: string, property: TransformProperty, interpolation?: Interpolation) => Keyframe | null;
  removeKeyframe: (keyId: string) => void;
  setClipDuration: (id: string, duration: number) => void;
  setClipLoop: (id: string, loop: boolean) => void;
  addImportedObject: (obj: SceneObject) => void;
  setParent: (id: string, parentId: string | null) => void;
  setLightProps: (id: string, patch: Partial<{ kind: LightKind; intensity: number; color: string }>) => void;
  setKeyframeInterpolation: (keyId: string, interpolation: Interpolation) => void;
  setCamera: (cam: Project['camera']) => void;
  setProjectName: (name: string) => void;
}

const clone = (p: Project): Project => JSON.parse(JSON.stringify(p)) as Project;
const zero: Vec3 = { x: 0, y: 0, z: 0 };
const one: Vec3 = { x: 1, y: 1, z: 1 };

export const useEditorStore = create<EditorState>((set, get) => ({
  project: defaultProject(),
  history: [], future: [],
  gizmoMode: 'move', currentTime: 0, playing: false, recording: false, activeClipId: null,

  setProject: (p) => set({ project: clone(p), history: [], future: [] }),
  pushHistory: (label) => set((s) => ({ history: [...s.history.slice(-49), { label, project: clone(s.project) }], future: [] })),
  undo: () => set((s) => {
    const prev = s.history[s.history.length - 1];
    if (!prev) return s;
    return { project: prev.project, history: s.history.slice(0, -1), future: [{ label: prev.label, project: clone(s.project) }, ...s.future] };
  }),
  redo: () => set((s) => {
    const next = s.future[0];
    if (!next) return s;
    return { project: next.project, future: s.future.slice(1), history: [...s.history, { label: next.label, project: clone(s.project) }] };
  }),
  addPrimitive: (kind) => {
    get().pushHistory(`Добавить ${kind}`);
    const names: Record<PrimitiveKind, string> = { box: 'Куб', sphere: 'Сфера', cylinder: 'Цилиндр', plane: 'Плоскость', cone: 'Конус' };
    const obj: SceneObject = { id: uid('obj'), name: `${names[kind]} ${get().project.objects.length + 1}`, kind, position: { ...zero }, rotation: { ...zero }, scale: { ...one }, visible: true, material: defaultMaterial() };
    set((s) => ({ project: { ...s.project, objects: [...s.project.objects, obj], selectedId: obj.id, updatedAt: new Date().toISOString() } }));
    return obj;
  },
  addLight: (kind) => {
    get().pushHistory(`Добавить свет`);
    const obj: SceneObject = { id: uid('light'), name: `Свет (${kind})`, kind: 'group', position: { x: 3, y: 5, z: 3 }, rotation: { ...zero }, scale: { ...one }, visible: true, material: defaultMaterial(), light: { kind, intensity: 1, color: '#ffffff' } };
    set((s) => ({ project: { ...s.project, objects: [...s.project.objects, obj], selectedId: obj.id, updatedAt: new Date().toISOString() } }));
    return obj;
  },
  removeObject: (id) => { get().pushHistory('Удалить объект'); set((s) => ({ project: { ...s.project, objects: s.project.objects.filter(o => o.id !== id), animations: s.project.animations.map(c => ({ ...c, keyframes: c.keyframes.filter(k => k.objectId !== id) })), selectedId: s.project.selectedId === id ? null : s.project.selectedId, updatedAt: new Date().toISOString() } })); },
  duplicateObject: (id) => {
    const src = get().project.objects.find(o => o.id === id); if (!src) return;
    get().pushHistory('Дублировать');
    const copy: SceneObject = { ...clone({ ...get().project, objects: [src] } as Project).objects[0], id: uid('obj'), name: `${src.name} (копия)`, position: { x: src.position.x + 1, y: src.position.y, z: src.position.z } };
    set((s) => ({ project: { ...s.project, objects: [...s.project.objects, copy], selectedId: copy.id, updatedAt: new Date().toISOString() } }));
  },
  renameObject: (id, name) => { get().pushHistory('Переименовать'); set((s) => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, name } : o), updatedAt: new Date().toISOString() } })); },
  setTransform: (id, prop, value) => set((s) => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, [prop]: value } : o), updatedAt: new Date().toISOString() } })),
  setGeometryParams: (id, patch) => {
    const obj = get().project.objects.find(o => o.id === id);
    if (!obj || obj.light || obj.meshData || !isPrimitiveKind(obj.kind)) return;
    const before = normalizedGeometryParams(obj.kind, obj.geometryParams);
    const params = normalizedGeometryParams(obj.kind, { ...before, ...patch });
    if (JSON.stringify(params) === JSON.stringify(before)) return;
    get().pushHistory('Изменить форму');
    set(s => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, geometryParams: params } : o), updatedAt: new Date().toISOString() } }));
  },
  setDeformation: (id, patch) => {
    const obj = get().project.objects.find(o => o.id === id);
    if (!obj || !canEditShape(obj)) return;
    const before = normalizedDeformation(obj.deformation);
    const deformation = normalizedDeformation({ ...before, ...patch });
    if (JSON.stringify(before) === JSON.stringify(deformation)) return;
    get().pushHistory('Деформация');
    set(s => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, deformation } : o), updatedAt: new Date().toISOString() } }));
  },
  resetShape: (id) => {
    const obj = get().project.objects.find(o => o.id === id);
    if (!obj || !canEditShape(obj) || (!obj.geometryParams && !obj.deformation)) return;
    get().pushHistory('Сбросить форму');
    set(s => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, geometryParams: undefined, deformation: undefined } : o), updatedAt: new Date().toISOString() } }));
  },
  setMaterial: (id, patch) => set((s) => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, material: { ...o.material, ...patch } } : o), updatedAt: new Date().toISOString() } })),
  setVisible: (id, visible) => set((s) => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, visible } : o), updatedAt: new Date().toISOString() } })),
  select: (id) => set({ project: { ...get().project, selectedId: id } }),
  setGizmoMode: (m) => set({ gizmoMode: m }),
  setCurrentTime: (t) => set({ currentTime: t }),
  setPlaying: (p) => set({ playing: p }),
  setRecording: (r) => set({ recording: r }),
  createClip: (name = 'Анимация 1') => {
    get().pushHistory('Создать анимацию');
    const clip: AnimationClip = { id: uid('clip'), name, duration: 4, loop: true, keyframes: [] };
    set((s) => ({ project: { ...s.project, animations: [...s.project.animations, clip], updatedAt: new Date().toISOString() }, activeClipId: clip.id }));
    return clip;
  },
  setActiveClip: (id) => set({ activeClipId: id }),
  addKeyframe: (objectId, property, interpolation = 'linear') => {
    const { project, activeClipId, currentTime } = get();
    const clip = project.animations.find(c => c.id === activeClipId);
    const obj = project.objects.find(o => o.id === objectId);
    if (!clip || !obj) return null;
    get().pushHistory('Добавить ключ');
    const key: Keyframe = { id: uid('key'), objectId, time: currentTime, property, value: { ...obj[property] }, interpolation };
    set((s) => ({ project: { ...s.project, animations: s.project.animations.map(c => c.id === clip.id ? { ...c, keyframes: [...c.keyframes, key] } : c), updatedAt: new Date().toISOString() } }));
    return key;
  },
  removeKeyframe: (keyId) => { get().pushHistory('Удалить ключ'); set((s) => ({ project: { ...s.project, animations: s.project.animations.map(c => ({ ...c, keyframes: c.keyframes.filter(k => k.id !== keyId) })), updatedAt: new Date().toISOString() } })); },
  setClipDuration: (id, duration) => set((s) => ({ project: { ...s.project, animations: s.project.animations.map(c => c.id === id ? { ...c, duration } : c), updatedAt: new Date().toISOString() } })),
  setClipLoop: (id, loop) => set((s) => ({ project: { ...s.project, animations: s.project.animations.map(c => c.id === id ? { ...c, loop } : c), updatedAt: new Date().toISOString() } })),
  addImportedObject: (obj) => {
    get().pushHistory('Импорт модели');
    set((s) => ({ project: { ...s.project, objects: [...s.project.objects, obj], selectedId: obj.id, updatedAt: new Date().toISOString() } }));
  },
  setParent: (id, parentId) => {
    const { project } = get();
    const byId = new Map(project.objects.map(o => [o.id, o]));
    if (!byId.has(id)) return;
    if (parentId) {
      if (parentId === id) return;
      // защита от циклов
      let cursor: string | null | undefined = parentId;
      while (cursor) { if (cursor === id) return; cursor = byId.get(cursor)?.parentId; }
    }
    get().pushHistory('Иерархия');
    set((s) => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id ? { ...o, parentId: parentId ?? undefined } : o), updatedAt: new Date().toISOString() } }));
  },
  setLightProps: (id, patch) => set((s) => ({ project: { ...s.project, objects: s.project.objects.map(o => o.id === id && o.light ? { ...o, light: { ...o.light, ...patch } } : o), updatedAt: new Date().toISOString() } })),
  setKeyframeInterpolation: (keyId, interpolation) => {
    get().pushHistory('Интерполяция ключа');
    set((s) => ({ project: { ...s.project, animations: s.project.animations.map(c => ({ ...c, keyframes: c.keyframes.map(k => k.id === keyId ? { ...k, interpolation } : k) })), updatedAt: new Date().toISOString() } }));
  },
  setCamera: (cam) => set((s) => ({ project: { ...s.project, camera: cam, updatedAt: new Date().toISOString() } })),
  setProjectName: (name) => set((s) => ({ project: { ...s.project, name, updatedAt: new Date().toISOString() } })),
}));
export const selectObject = (id: string | null) => useEditorStore.getState().project.objects.find(o => o.id === id) ?? null;
