import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { useEditorStore, sampleClip, type SceneObject } from '@mcp3d/editor-core';
import { buildThreeObject, buildObjectGeometry, disposeObjectMesh } from '@mcp3d/exporters';
import { t, type Lang } from '../i18n.js';

const GIZMO: Record<'move' | 'rotate' | 'scale', 'translate' | 'rotate' | 'scale'> = { move: 'translate', rotate: 'rotate', scale: 'scale' };

export default function Viewport({ lang }: { lang: Lang }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const nodesRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const dragStartRef = useRef<string | null>(null);
  const [fps, setFps] = useState(0);
  const [webglError, setWebglError] = useState(false);
  const [stats, setStats] = useState({ objects: 0, vertices: 0 });

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const theme = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#0b0b0f';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme);
    const camera = new THREE.PerspectiveCamera(50, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 2000);
    const initial = useEditorStore.getState().project.camera;
    camera.position.set(initial.position.x, initial.position.y, initial.position.z);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      // В headless-окружении без GPU/WebGL 3D-вьюпорт недоступен.
      // Редактор (сцена, инспектор, таймлайн, MCP) остаётся работоспособным.
      mount.dataset.webgl = 'unavailable';
      setWebglError(true);
      return;
    }
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const grid = new THREE.GridHelper(20, 20, 0x4a4a58, 0x2a2a34);
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);
    scene.add(new THREE.AxesHelper(1.5));
    const hemi = new THREE.HemisphereLight(0xffffff, 0x333344, 0.55);
    scene.add(hemi);
    const fill = new THREE.DirectionalLight(0xffffff, 1.1);
    fill.position.set(6, 10, 6);
    fill.castShadow = true;
    fill.shadow.mapSize.set(1024, 1024);
    scene.add(fill);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = true;
    orbit.dampingFactor = 0.08;
    orbit.target.set(initial.target.x, initial.target.y, initial.target.z);
    const transform = new TransformControls(camera, renderer.domElement);
    transform.setSize(0.9);
    transform.addEventListener('dragging-changed', e => {
      const dragging = (e as unknown as { value: boolean }).value;
      orbit.enabled = !dragging;
      if (dragging) useEditorStore.getState().pushHistory('Трансформация gizmo');
    });
    transform.addEventListener('objectChange', () => {
      const node = transform.object;
      const id = node?.userData.editorId as string | undefined;
      if (!node || !id) return;
      const mode = useEditorStore.getState().gizmoMode;
      const st = useEditorStore.getState();
      const prop = mode === 'move' ? 'position' : mode === 'rotate' ? 'rotation' : 'scale';
      const src = mode === 'move' ? node.position : mode === 'rotate' ? node.rotation : node.scale;
      st.setTransform(id, prop, { x: src.x, y: src.y, z: src.z });
    });
    const persistCamera = () => {
      const st = useEditorStore.getState();
      st.setCamera({
        position: { x: +camera.position.x.toFixed(3), y: +camera.position.y.toFixed(3), z: +camera.position.z.toFixed(3) },
        target: { x: +orbit.target.x.toFixed(3), y: +orbit.target.y.toFixed(3), z: +orbit.target.z.toFixed(3) },
        fov: camera.fov,
      });
    };
    orbit.addEventListener('end', persistCamera);

    scene.add(transform as unknown as THREE.Object3D);
    sceneRef.current = scene; cameraRef.current = camera; rendererRef.current = renderer;
    orbitRef.current = orbit; transformRef.current = transform;

    const raycaster = new THREE.Raycaster();
    const onClick = (e: MouseEvent) => {
      if (transform.dragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const roots = [...nodesRef.current.values()].filter(n => n.visible);
      const hits = raycaster.intersectObjects(roots, true).filter(h => (h.object as THREE.Mesh).isMesh);
      if (hits.length) {
        let o: THREE.Object3D | null = hits[0].object;
        while (o && !o.userData.editorId) o = o.parent;
        useEditorStore.getState().select((o?.userData.editorId as string) ?? null);
      } else useEditorStore.getState().select(null);
    };
    renderer.domElement.addEventListener('click', onClick);

    let raf = 0;
    let last = performance.now();
    let frames = 0;
    let fpsClock = last;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const st = useEditorStore.getState();
      if (st.playing) {
        const clip = st.project.animations.find(c => c.id === st.activeClipId) ?? st.project.animations[0];
        if (clip) {
          let time = st.currentTime + dt;
          if (time >= clip.duration) time = clip.loop ? time % clip.duration : clip.duration;
          st.setCurrentTime(time);
          const sampled = sampleClip(clip, time);
          for (const [id, props] of sampled) {
            const node = nodesRef.current.get(id);
            if (!node) continue;
            if (props.position) node.position.set(props.position.x, props.position.y, props.position.z);
            if (props.rotation) node.rotation.set(props.rotation.x, props.rotation.y, props.rotation.z);
            if (props.scale) node.scale.set(props.scale.x, props.scale.y, props.scale.z);
          }
          if (!clip.loop && time >= clip.duration) st.setPlaying(false);
        } else st.setPlaying(false);
      }
      orbit.update();
      renderer.render(scene, camera);
      frames++;
      if (now - fpsClock >= 500) { setFps(Math.round((frames * 1000) / (now - fpsClock))); frames = 0; fpsClock = now; }
    };
    raf = requestAnimationFrame(loop);

    const onResize = () => {
      const w = mount.clientWidth, h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('click', onClick);
      orbit.removeEventListener('end', persistCamera);
      orbit.dispose(); transform.dispose(); renderer.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
      scene.traverse(disposeObjectMesh);
      nodesRef.current.clear();
    };
  }, []);

  // Инкрементальная синхронизация: объекты в сторе иммутабельны, поэтому сравнение по ссылке
  // достаточно, чтобы понять, что именно изменилось. Полная пересборка сцены не нужна.
  useEffect(() => {
    const syncedRefs = new Map<string, SceneObject>();

    const applyNode = (node: THREE.Object3D, o: SceneObject, withTransform: boolean) => {
      if (withTransform) {
        node.position.set(o.position.x, o.position.y, o.position.z);
        node.rotation.set(o.rotation.x, o.rotation.y, o.rotation.z);
        node.scale.set(o.scale.x, o.scale.y, o.scale.z);
      }
      node.visible = o.visible;
      node.name = o.name;
      if (o.light) {
        const light = node as unknown as THREE.Light;
        light.intensity = o.light.intensity;
        light.color.set(o.light.color);
        return;
      }
      const mat = (node as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && 'color' in mat) {
        mat.color.set(o.material.color);
        mat.metalness = o.material.metalness;
        mat.roughness = o.material.roughness;
        mat.opacity = o.material.opacity;
        mat.transparent = o.material.transparent;
        mat.needsUpdate = true;
      }
    };

    const sync = () => {
      const scene = sceneRef.current;
      if (!scene) return;
      const state = useEditorStore.getState();
      const { objects, selectedId } = state.project;
      const alive = new Set(objects.map(o => o.id));

      let geometryChanged = false;
      // удалить исчезнувшие
      for (const [id, node] of [...nodesRef.current]) {
        if (!alive.has(id)) {
          node.removeFromParent();
          disposeObjectMesh(node);
          geometryChanged = true;
          nodesRef.current.delete(id);
          syncedRefs.delete(id);
        }
      }
      for (const o of objects) {
        let node = nodesRef.current.get(o.id);
        const prev = syncedRefs.get(o.id);
        if (!node || prev?.kind !== o.kind || prev?.light?.kind !== o.light?.kind) {
          node?.removeFromParent();
          if (node) disposeObjectMesh(node);
          node = buildThreeObject(o);
          geometryChanged = true;
          nodesRef.current.set(o.id, node);
          syncedRefs.set(o.id, o);
          continue;
        }
        if (prev === o) continue; // изменений нет
        if (!o.light && (prev.geometryParams !== o.geometryParams || prev.deformation !== o.deformation || prev.meshData !== o.meshData)) {
          const mesh = node as THREE.Mesh;
          const geometry = buildObjectGeometry(o);
          mesh.geometry.dispose();
          mesh.geometry = geometry;
          geometryChanged = true;
        }
        const transformChanged = prev.position !== o.position || prev.rotation !== o.rotation || prev.scale !== o.scale;
        applyNode(node, o, transformChanged);
        syncedRefs.set(o.id, o);
      }
      // иерархия: перевешиваем только если родитель реально другой
      for (const o of objects) {
        const node = nodesRef.current.get(o.id);
        if (!node) continue;
        const desiredParent = o.parentId && nodesRef.current.has(o.parentId) ? nodesRef.current.get(o.parentId)! : scene;
        if (node.parent !== desiredParent) desiredParent.add(node);
      }

      const tc = transformRef.current;
      const selectedNode = selectedId ? nodesRef.current.get(selectedId) ?? null : null;
      if (tc) {
        const shouldAttach = selectedNode && selectedNode.visible;
        if (shouldAttach) {
          if (tc.object !== selectedNode) tc.attach(selectedNode);
          tc.setMode(GIZMO[state.gizmoMode]);
        } else if (tc.object) tc.detach();
      }

      // Показ текущей позы анимации при скраббинге/переключении времени
      if (!state.playing) {
        const clip = state.project.animations.find(c => c.id === state.activeClipId) ?? state.project.animations[0];
        if (clip) {
          const sampled = sampleClip(clip, state.currentTime);
          for (const [id, props] of sampled) {
            const node = nodesRef.current.get(id);
            if (!node) continue;
            if (props.position) node.position.set(props.position.x, props.position.y, props.position.z);
            if (props.rotation) node.rotation.set(props.rotation.x, props.rotation.y, props.rotation.z);
            if (props.scale) node.scale.set(props.scale.x, props.scale.y, props.scale.z);
          }
        }
      }

      if (geometryChanged) {
        let vertices = 0;
        for (const node of nodesRef.current.values()) {
          const attr = (node as THREE.Mesh).geometry?.getAttribute('position');
          if (attr) vertices += attr.count;
        }
        setStats({ objects: objects.length, vertices });
      }
    };

    sync();
    const unsub = useEditorStore.subscribe(sync);
    return unsub;
  }, []);

  return (
    <div className="relative w-full h-full" data-testid="viewport">
      <div ref={mountRef} className="w-full h-full" />
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center" style={{ background: 'var(--panel)' }}>
          <div>
            <p className="text-[13px] mb-1">3D-просмотр недоступен в этом окружении</p>
            <p className="mcp-hint">Видеокарта или WebGL не найдены. Редактирование сцены, анимации и MCP-панель работают как обычно.</p>
          </div>
        </div>
      )}
      <div className="absolute top-2 left-2 flex gap-1 pointer-events-none">
        <span className="mcp-badge">{fps} {t(lang, 'fps')}</span>
        <span className="mcp-badge">{stats.objects} {t(lang, 'objects')}</span>
        <span className="mcp-badge">{stats.vertices.toLocaleString('ru-RU')} {t(lang, 'vertices')}</span>
      </div>
      <div className="absolute bottom-2 left-2 mcp-hint" style={{ pointerEvents: 'none' }}>
        ЛКМ — орбита · колесо — зум · ПКМ — панорама · клик — выбор
      </div>
    </div>
  );
}
