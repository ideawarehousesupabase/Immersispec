// Offscreen snapshot renderer: renders an element with a given design option, in its room context,
// to an image. Used for side-by-side option comparison and product previews. One shared WebGL
// context; scenes are cached per model, images per element + option + context.
import * as THREE from 'three';
import { TwinScene, type ViewerModel } from './scene';
import { createRenderer, createStage, frameBox } from './viewer';

const WIDTH = 560;
const HEIGHT = 380;

let renderer: THREE.WebGLRenderer | null = null;
let current: { key: string; twin: TwinScene; scene: THREE.Scene; env: THREE.Texture } | null = null;
const camera = new THREE.PerspectiveCamera(36, WIDTH / HEIGHT, 0.05, 300);
const images = new Map<string, string>();
let queue: Promise<unknown> = Promise.resolve();

function modelKey(model: ViewerModel) {
  const ids = model.rooms.map((r) => r.id).join(',');
  const active = Object.entries(model.active)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join(',');
  return `${ids}|${active}`;
}

function ensure(model: ViewerModel) {
  if (!renderer) {
    renderer = createRenderer(undefined, { preserve: true });
    renderer.setPixelRatio(1.5);
    renderer.setSize(WIDTH, HEIGHT, false);
  }
  const key = modelKey(model);
  if (current?.key === key) return current;
  if (current) {
    current.twin.dispose();
    current.env.dispose();
  }
  const twin = new TwinScene(model);
  const stage = createStage(renderer, twin.bounds());
  stage.scene.background = new THREE.Color('#eef0f2');
  stage.scene.add(twin.root);
  current = { key, twin, scene: stage.scene, env: stage.env };
  return current;
}

/** Render `elementId` with `optionId` in its room context. Results are cached. */
export function renderOptionSnapshot(model: ViewerModel, elementId: string, optionId: string): Promise<string> {
  const cacheKey = `${modelKey(model)}|${elementId}|${optionId}`;
  const cached = images.get(cacheKey);
  if (cached) return Promise.resolve(cached);
  const job = queue.then(
    () =>
      new Promise<string>((resolve, reject) => {
        // Yield to the browser between snapshots so the UI stays responsive.
        setTimeout(() => {
          try {
            const hit = images.get(cacheKey);
            if (hit) return resolve(hit);
            const ctx = ensure(model);
            const original = ctx.twin.getActive(elementId);
            ctx.twin.setOption(elementId, optionId);
            const box = ctx.twin.elementBox(elementId);
            if (!box || box.isEmpty()) throw new Error('Element has no geometry');
            const { position, target } = frameBox(box, ctx.twin.elementViewDir(elementId), camera.fov, camera.aspect, 1.02);
            if (position.distanceTo(target) < 2.6) position.copy(target.clone().add(ctx.twin.elementViewDir(elementId).multiplyScalar(2.6)));
            camera.position.copy(position);
            camera.lookAt(target);
            camera.updateMatrixWorld();
            renderer!.render(ctx.scene, camera);
            const url = renderer!.domElement.toDataURL('image/jpeg', 0.86);
            if (original) ctx.twin.setOption(elementId, original);
            images.set(cacheKey, url);
            resolve(url);
          } catch (err) {
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        }, 0);
      }),
  );
  queue = job.catch(() => undefined);
  return job;
}

/** Render a fixed overview of a room (used for marketing previews). */
export function renderRoomSnapshot(model: ViewerModel, roomId: string, dir = new THREE.Vector3(0.35, 0.55, 1)): Promise<string> {
  const cacheKey = `${modelKey(model)}|room|${roomId}|${dir.toArray().join(',')}`;
  const cached = images.get(cacheKey);
  if (cached) return Promise.resolve(cached);
  const job = queue.then(
    () =>
      new Promise<string>((resolve, reject) => {
        setTimeout(() => {
          try {
            const ctx = ensure(model);
            const info = ctx.twin.rooms.get(roomId);
            if (!info) throw new Error('Unknown room');
            const { x, z, w, d } = info.room.bounds;
            const box = new THREE.Box3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + w, 2.6, z + d));
            const { position, target } = frameBox(box, dir, camera.fov, camera.aspect, 0.82);
            camera.position.copy(position);
            camera.lookAt(target);
            camera.updateMatrixWorld();
            renderer!.render(ctx.scene, camera);
            const url = renderer!.domElement.toDataURL('image/jpeg', 0.88);
            images.set(cacheKey, url);
            resolve(url);
          } catch (err) {
            reject(err instanceof Error ? err : new Error(String(err)));
          }
        }, 0);
      }),
  );
  queue = job.catch(() => undefined);
  return job;
}
