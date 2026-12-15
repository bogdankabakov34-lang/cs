import * as THREE from 'three';
import { isPrimitiveKind, normalizedGeometryParams, normalizedDeformation, type SceneObject } from '@mcp3d/editor-core';

/** Shared by preview and exporters: edit source parameters, never bake into meshData. */
export function buildObjectGeometry(obj: SceneObject): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry;
  if (obj.meshData) {
    const data = obj.meshData;
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
    if (data.indices.length) geo.setIndex(data.indices);
    if (data.normals?.length === data.positions.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(data.normals, 3));
    else geo.computeVertexNormals();
  } else {
    const p = isPrimitiveKind(obj.kind) ? normalizedGeometryParams(obj.kind, obj.geometryParams) : {};
    switch (obj.kind) {
      case 'box': geo = new THREE.BoxGeometry(p.width, p.height, p.depth, p.widthSegments, p.heightSegments, p.depthSegments); break;
      case 'sphere': geo = new THREE.SphereGeometry(p.radius, p.widthSegments, p.heightSegments); break;
      case 'cylinder': geo = new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, p.radialSegments, p.heightSegments); break;
      case 'cone': geo = new THREE.ConeGeometry(p.radius, p.height, p.radialSegments, p.heightSegments); break;
      case 'plane': geo = new THREE.PlaneGeometry(p.width, p.height, p.widthSegments, p.heightSegments); break;
      default: geo = new THREE.BoxGeometry(1, 1, 1);
    }
  }
  const { twist, taper } = normalizedDeformation(obj.deformation);
  if (twist !== 0 || taper !== 0) {
    geo.computeBoundingBox();
    const minY = geo.boundingBox!.min.y;
    const height = geo.boundingBox!.max.y - minY;
    const pos = geo.getAttribute('position');
    if (height > 1e-8) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const t = (y - minY) / height;
        const angle = (t - 0.5) * THREE.MathUtils.degToRad(twist);
        const scale = 1 + taper * t;
        pos.setXYZ(i, scale * (x * Math.cos(angle) + z * Math.sin(angle)), y, scale * (-x * Math.sin(angle) + z * Math.cos(angle)));
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Release only this node's resources, never its children's (hierarchy is reused). */
export function disposeObjectMesh(node: THREE.Object3D): void {
  const mesh = node as THREE.Mesh;
  mesh.geometry?.dispose();
  if (Array.isArray(mesh.material)) mesh.material.forEach(m => m.dispose());
  else mesh.material?.dispose();
}
