import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Merge every static mesh under `roots` into one mesh per material (plus shadow flags).
 * Materials are shared, not copied, so anything that animates a material (windows lighting up at
 * night, lamp glass) still works. Objects with userData.dynamic (and their children) are skipped.
 * Turns thousands of draw calls into about a hundred.
 */
export function bakeStatic(scene: THREE.Scene, roots: THREE.Object3D[]) {
  scene.updateMatrixWorld(true);
  const buckets = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; geos: THREE.BufferGeometry[] }>();
  const remove: THREE.Mesh[] = [];
  const visit = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(mesh.material) && mesh.visible) {
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      g.applyMatrix4(mesh.matrixWorld);
      const key = `${mesh.material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}`;
      let b = buckets.get(key);
      if (!b) { b = { mat: mesh.material, cast: mesh.castShadow, recv: mesh.receiveShadow, geos: [] }; buckets.set(key, b); }
      b.geos.push(g);
      remove.push(mesh);
    }
    for (const c of o.children) visit(c);
  };
  roots.forEach(visit);
  for (const m of remove) m.removeFromParent();
  // Drop now-empty groups
  for (const r of roots) {
    if (r.parent && r.children.length === 0 && !(r as THREE.Mesh).isMesh && r.type === 'Group') r.removeFromParent();
  }
  let made = 0;
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.recv;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    made++;
  }
  return { merged: remove.length, meshes: made };
}
