// Interactive WebGL viewer for a TwinScene: orbit navigation, element picking with outline highlight,
// room labels, room/element focus animation and on-demand rendering.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { TwinScene, type ViewerModel } from './scene';

export interface ViewerOptions {
  background?: string | null;
  labels?: boolean;
  interactive?: boolean;
  /** Initial camera: whole floor plate or a room. */
  initialRoomId?: string | null;
  autoRotate?: boolean;
  /** Wheel/pinch zoom (disabled on marketing pages so the page keeps scrolling). */
  zoom?: boolean;
}

export interface ViewerCallbacks {
  onSelect?: (elementId: string | null) => void;
  onHover?: (elementId: string | null, clientX: number, clientY: number) => void;
  onRoomClick?: (roomId: string) => void;
}

export function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')));
  } catch {
    return false;
  }
}

const DEFAULT_DIR = new THREE.Vector3(0.5, 1.05, 0.95).normalize();
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function createRenderer(canvas?: HTMLCanvasElement, opts: { alpha?: boolean; preserve?: boolean } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: !!opts.alpha,
    preserveDrawingBuffer: !!opts.preserve,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  return renderer;
}

/** Lights + environment shared by the viewer and the snapshot renderer. */
export function createStage(renderer: THREE.WebGLRenderer, bounds: THREE.Box3) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.55;

  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const span = Math.max(size.x, size.z);

  scene.add(new THREE.HemisphereLight('#f4f6fb', '#b9b2a6', 0.85));
  const sun = new THREE.DirectionalLight('#fff4e5', 1.9);
  sun.position.set(center.x - span * 0.35, span * 0.9, center.z + span * 0.55);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const half = span * 0.75;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 0.5, far: span * 3 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  return { scene, env };
}

export function frameBox(box: THREE.Box3, dir: THREE.Vector3, fovDeg: number, aspect: number, padding = 1.15) {
  const center = box.getCenter(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const fov = THREE.MathUtils.degToRad(fovDeg);
  const fitH = sphere.radius / Math.sin(fov / 2);
  const fitW = sphere.radius / Math.sin(Math.atan(Math.tan(fov / 2) * aspect));
  const dist = Math.max(fitH, fitW) * padding;
  return { target: center, position: center.clone().add(dir.clone().normalize().multiplyScalar(dist)) };
}

export class TwinViewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  readonly twin: TwinScene;
  private scene: THREE.Scene;
  private env: THREE.Texture;
  private composer: EffectComposer;
  private selectPass: OutlinePass;
  private hoverPass: OutlinePass;
  private labelRenderer: CSS2DRenderer | null = null;
  private labels = new Map<string, CSS2DObject>();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private raf = 0;
  private dirty = true;
  private visible = true;
  private tween: { from: [THREE.Vector3, THREE.Vector3]; to: [THREE.Vector3, THREE.Vector3]; start: number; duration: number } | null = null;
  private resizeObserver: ResizeObserver;
  private intersection: IntersectionObserver;
  private downAt: { x: number; y: number } | null = null;
  private hovered: string | null = null;
  private selected: string | null = null;
  private disposed = false;
  callbacks: ViewerCallbacks = {};

  constructor(
    private container: HTMLElement,
    model: ViewerModel,
    private options: ViewerOptions = {},
  ) {
    this.renderer = createRenderer(undefined, { alpha: options.background === null });
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.twin = new TwinScene(model);
    const stage = createStage(this.renderer, this.twin.bounds());
    this.scene = stage.scene;
    this.env = stage.env;
    if (options.background !== null) this.scene.background = new THREE.Color(options.background ?? '#eef0f2');
    this.scene.add(this.twin.root);

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.minDistance = 1.5;
    const size = this.twin.bounds().getSize(new THREE.Vector3());
    this.controls.maxDistance = Math.max(size.x, size.z) * 2.6;
    this.controls.autoRotate = !!options.autoRotate;
    this.controls.autoRotateSpeed = 0.6;
    this.controls.enabled = options.interactive !== false;
    this.controls.enableZoom = options.zoom !== false;
    this.controls.addEventListener('change', () => (this.dirty = true));
    this.controls.addEventListener('start', () => {
      this.tween = null;
      this.controls.autoRotate = false;
    });

    // Multisampled target: the composer would otherwise lose the canvas MSAA (moiré on slats/edges).
    const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.hoverPass = new OutlinePass(new THREE.Vector2(1, 1), this.scene, this.camera);
    Object.assign(this.hoverPass, { edgeStrength: 2.2, edgeThickness: 1, edgeGlow: 0 });
    this.hoverPass.visibleEdgeColor.set('#ffffff');
    this.hoverPass.hiddenEdgeColor.set('#7a8591');
    this.selectPass = new OutlinePass(new THREE.Vector2(1, 1), this.scene, this.camera);
    Object.assign(this.selectPass, { edgeStrength: 4.5, edgeThickness: 1.6, edgeGlow: 0.35, pulsePeriod: 0 });
    this.selectPass.visibleEdgeColor.set('#14b8a6');
    this.selectPass.hiddenEdgeColor.set('#0f766e');
    this.composer.addPass(this.hoverPass);
    this.composer.addPass(this.selectPass);
    this.composer.addPass(new OutputPass());

    if (options.labels !== false) this.createLabels();
    this.resetView(options.initialRoomId ?? null, false);

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerleave', this.onPointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersection = new IntersectionObserver((entries) => {
      this.visible = entries.some((e) => e.isIntersecting);
      if (this.visible) this.dirty = true;
    });
    this.intersection.observe(container);
    this.resize();
    this.raf = requestAnimationFrame(this.tick);
  }

  private createLabels() {
    this.labelRenderer = new CSS2DRenderer();
    const dom = this.labelRenderer.domElement;
    Object.assign(dom.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    this.container.appendChild(dom);
    this.twin.rooms.forEach((info, id) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'twin-room-label';
      btn.textContent = info.room.name;
      btn.style.pointerEvents = 'auto';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onRoomClick?.(id);
      });
      const obj = new CSS2DObject(btn);
      obj.position.set(info.center.x, 3.25, info.center.z);
      this.scene.add(obj);
      this.labels.set(id, obj);
    });
  }

  setRoomLabel(roomId: string, html: string) {
    const label = this.labels.get(roomId);
    if (label) label.element.innerHTML = html;
    this.dirty = true;
  }

  setLabelsVisible(visible: boolean) {
    this.labels.forEach((l) => (l.visible = visible));
    this.dirty = true;
  }

  private resize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.labelRenderer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private tick = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    if (!this.visible) return;
    let moving = false;
    if (this.tween) {
      const t = Math.min(1, (performance.now() - this.tween.start) / this.tween.duration);
      const k = easeInOut(t);
      this.camera.position.lerpVectors(this.tween.from[0], this.tween.to[0], k);
      this.controls.target.lerpVectors(this.tween.from[1], this.tween.to[1], k);
      if (t >= 1) this.tween = null;
      moving = true;
    }
    const changed = this.controls.update();
    if (changed || moving || this.dirty) {
      this.composer.render();
      if (this.labelRenderer) this.labelRenderer.render(this.scene, this.camera);
      this.dirty = false;
    }
  };

  requestRender() {
    this.dirty = true;
  }

  private animateTo(position: THREE.Vector3, target: THREE.Vector3, animate: boolean) {
    if (!animate) {
      this.tween = null;
      this.camera.position.copy(position);
      this.controls.target.copy(target);
      this.controls.update();
      this.dirty = true;
      return;
    }
    this.tween = {
      from: [this.camera.position.clone(), this.controls.target.clone()],
      to: [position, target],
      start: performance.now(),
      duration: 750,
    };
  }

  resetView(roomId: string | null = null, animate = true) {
    if (roomId) return this.focusRoom(roomId, animate);
    const box = this.twin.bounds();
    const { position, target } = frameBox(box, DEFAULT_DIR, this.camera.fov, Math.max(this.camera.aspect, 1.2), 0.98);
    target.y = 0.4;
    this.animateTo(position, target, animate);
  }

  focusRoom(roomId: string, animate = true) {
    const info = this.twin.rooms.get(roomId);
    if (!info) return;
    const { x, z, w, d } = info.room.bounds;
    const box = new THREE.Box3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + w, 2.4, z + d));
    const { position, target } = frameBox(box, DEFAULT_DIR, this.camera.fov, Math.max(this.camera.aspect, 1), 0.92);
    target.y = 0.6;
    this.animateTo(position, target, animate);
  }

  focusElement(elementId: string, animate = true) {
    const box = this.twin.elementBox(elementId);
    if (!box || box.isEmpty()) return;
    const dir = this.twin.elementViewDir(elementId);
    const { position, target } = frameBox(box, dir, this.camera.fov, Math.max(this.camera.aspect, 1), 1.05);
    if (position.distanceTo(target) < 3) position.copy(target.clone().add(dir.multiplyScalar(3)));
    this.animateTo(position, target, animate);
  }

  setModelActive(active: Record<string, string>) {
    if (this.twin.setActive(active)) {
      this.refreshOutlines();
      this.dirty = true;
    }
  }

  setOption(elementId: string, optionId: string) {
    if (this.twin.setOption(elementId, optionId)) {
      this.refreshOutlines();
      this.dirty = true;
    }
  }

  setTint(tint: Record<string, string> | null) {
    this.twin.setTint(tint);
    this.dirty = true;
  }

  setCutaway(on: boolean) {
    this.twin.setCutaway(on);
    this.dirty = true;
  }

  setSelected(elementId: string | null) {
    this.selected = elementId;
    this.refreshOutlines();
  }

  private refreshOutlines() {
    const objs = (id: string | null) => {
      const g = id ? this.twin.elementGroups.get(id) : undefined;
      return g ? [g] : [];
    };
    this.selectPass.selectedObjects = objs(this.selected);
    this.hoverPass.selectedObjects = this.hovered && this.hovered !== this.selected ? objs(this.hovered) : [];
    this.dirty = true;
  }

  private pick(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.twin.pickables(), false);
    const cut = this.twin.lib.wallClip[0].constant;
    for (const hit of hits) {
      // Ignore back faces of single-sided walls (they are invisible from outside the room).
      const mat = (hit.object as THREE.Mesh).material as THREE.Material;
      if (mat.side === THREE.FrontSide && hit.face && hit.face.normal.clone().transformDirection(hit.object.matrixWorld).dot(this.raycaster.ray.direction) > 0) continue;
      if (mat.clippingPlanes && hit.point.y > cut) continue;
      const id = hit.object.userData.elementId as string | undefined;
      if (id) return id;
    }
    return null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.downAt = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent) => {
    if (!this.downAt || this.options.interactive === false) return;
    const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
    this.downAt = null;
    if (moved > 5) return;
    const id = this.pick(e.clientX, e.clientY);
    this.callbacks.onSelect?.(id);
  };

  private hoverFrame = 0;
  private onPointerMove = (e: PointerEvent) => {
    if (this.options.interactive === false || e.buttons) return;
    cancelAnimationFrame(this.hoverFrame);
    this.hoverFrame = requestAnimationFrame(() => {
      const id = this.pick(e.clientX, e.clientY);
      this.renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      if (id !== this.hovered) {
        this.hovered = id;
        this.refreshOutlines();
      }
      this.callbacks.onHover?.(id, e.clientX, e.clientY);
    });
  };

  private onPointerLeave = () => {
    cancelAnimationFrame(this.hoverFrame);
    if (this.hovered) {
      this.hovered = null;
      this.refreshOutlines();
    }
    this.callbacks.onHover?.(null, 0, 0);
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.hoverFrame);
    this.resizeObserver.disconnect();
    this.intersection.disconnect();
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    this.controls.dispose();
    this.labels.forEach((l) => {
      l.element.remove();
      this.scene.remove(l);
    });
    this.labelRenderer?.domElement.remove();
    this.hoverPass.dispose();
    this.selectPass.dispose();
    this.composer.dispose();
    this.twin.dispose();
    this.env.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    el.remove();
  }
}
