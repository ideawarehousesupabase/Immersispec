// Geometry helpers: primitives with world-scaled UVs, and a part collector that merges every part
// sharing a material into one mesh (keeps draw calls low for desk clusters, slat walls, chairs, etc.).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function tileOf(mat: THREE.Material): number {
  return (mat.userData.tile as number | undefined) ?? 0;
}

function scaleUVs(geo: THREE.BufferGeometry, su: number, sv: number) {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
}

/** BoxGeometry whose UVs are expressed in texture tiles (metres / tile size) per face. */
export function texturedBox(w: number, h: number, d: number, tile: number) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (!tile) return geo;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // Face order: +x, -x, +y, -y, +z, -z (4 vertices each for a 1×1×1 segment box).
  const spans: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const idx = f * 4 + i;
      uv.setXY(idx, (uv.getX(idx) * spans[f][0]) / tile, (uv.getY(idx) * spans[f][1]) / tile);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

interface Rot {
  x?: number;
  y?: number;
  z?: number;
}

const tmpPos = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const ONE = new THREE.Vector3(1, 1, 1);

export class Parts {
  private items: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  private get base() {
    return this.stack[this.stack.length - 1];
  }

  /** Push a local frame: translate to (x, y, z) then rotate around Y. */
  push(x: number, y: number, z: number, rotY = 0) {
    const m = new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
    this.stack.push(this.base.clone().multiply(m));
    return this;
  }

  pop() {
    if (this.stack.length > 1) this.stack.pop();
    return this;
  }

  add(geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot?: Rot) {
    tmpEuler.set(rot?.x ?? 0, rot?.y ?? 0, rot?.z ?? 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(x, y, z);
    const local = new THREE.Matrix4().compose(tmpPos, tmpQuat, ONE);
    geo.applyMatrix4(this.base.clone().multiply(local));
    this.items.push({ geo, mat });
    return this;
  }

  /** Box resting on y0 (bottom face at y0), centred on x/z. */
  box(mat: THREE.Material, w: number, h: number, d: number, x: number, y0: number, z: number, rot?: Rot) {
    return this.add(texturedBox(w, h, d, tileOf(mat)), mat, x, y0 + h / 2, z, rot);
  }

  /** Cylinder resting on y0. */
  cyl(mat: THREE.Material, rTop: number, rBottom: number, h: number, x: number, y0: number, z: number, segments = 20, rot?: Rot) {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, segments);
    const tile = tileOf(mat);
    if (tile) scaleUVs(geo, (Math.PI * 2 * Math.max(rTop, rBottom)) / tile, h / tile);
    return this.add(geo, mat, x, y0 + h / 2, z, rot);
  }

  /** Thin vertical rod between two heights. */
  rod(mat: THREE.Material, r: number, x: number, yFrom: number, yTo: number, z: number) {
    return this.cyl(mat, r, r, Math.max(0.001, yTo - yFrom), x, yFrom, z, 6);
  }

  sphere(mat: THREE.Material, r: number, x: number, yc: number, z: number, opts: { segments?: number; thetaLength?: number; flipY?: boolean } = {}) {
    const seg = opts.segments ?? 24;
    const geo = new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.6)), 0, Math.PI * 2, 0, opts.thetaLength ?? Math.PI);
    const tile = tileOf(mat);
    if (tile) scaleUVs(geo, (Math.PI * 2 * r) / tile, (Math.PI * r) / tile);
    return this.add(geo, mat, x, yc, z, opts.flipY ? { x: Math.PI } : undefined);
  }

  /** Horizontal ring (torus lying flat). */
  ring(mat: THREE.Material, radius: number, tube: number, x: number, yc: number, z: number, segments = 48) {
    const geo = new THREE.TorusGeometry(radius, tube, 10, segments);
    return this.add(geo, mat, x, yc, z, { x: Math.PI / 2 });
  }

  /** Vertical plane centred at (x, yc, z), front face rotated around Y by rotY (default faces +z). */
  plane(mat: THREE.Material, w: number, h: number, x: number, yc: number, z: number, rotY = 0) {
    const geo = new THREE.PlaneGeometry(w, h);
    const tile = tileOf(mat);
    if (tile) scaleUVs(geo, w / tile, h / tile);
    return this.add(geo, mat, x, yc, z, { y: rotY });
  }

  /** Horizontal plane facing up. */
  floor(mat: THREE.Material, w: number, d: number, x: number, y: number, z: number) {
    const geo = new THREE.PlaneGeometry(w, d);
    const tile = tileOf(mat);
    if (tile) scaleUVs(geo, w / tile, d / tile);
    return this.add(geo, mat, x, y, z, { x: -Math.PI / 2 });
  }

  get size() {
    return this.items.length;
  }

  /** Merge parts per material and add the resulting meshes to `target`. */
  build(target: THREE.Object3D, opts: { cast?: boolean; receive?: boolean; userData?: Record<string, unknown> } = {}) {
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const { geo, mat } of this.items) {
      const list = byMat.get(mat);
      if (list) list.push(geo);
      else byMat.set(mat, [geo]);
    }
    const meshes: THREE.Mesh[] = [];
    byMat.forEach((geos, mat) => {
      let merged: THREE.BufferGeometry | null = geos.length === 1 ? geos[0] : null;
      if (!merged) {
        // All primitives used here are indexed with position/normal/uv, so they merge cleanly.
        merged = mergeGeometries(geos, false);
        if (merged) geos.forEach((g) => g.dispose());
      }
      const geometries = merged ? [merged] : geos;
      for (const g of geometries) {
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, mat);
        mesh.castShadow = !!opts.cast && !(mat as THREE.MeshStandardMaterial).transparent;
        mesh.receiveShadow = !!opts.receive;
        if (opts.userData) Object.assign(mesh.userData, opts.userData);
        target.add(mesh);
        meshes.push(mesh);
      }
    });
    this.items = [];
    return meshes;
  }
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.geometry.dispose();
  });
}
