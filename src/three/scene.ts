// TwinScene: the procedural 3D model of one project (rooms, BIM elements and context), independent
// of any renderer so it can back both the interactive viewer and the offscreen snapshot renderer.
import * as THREE from 'three';
import type { BimElement, DesignOption, Room } from '../domain/types';
import { Parts, disposeObject } from './geometry';
import { MaterialLibrary } from './materials';
import { computeLayout, computeOpenings, type RoomLayout } from './layout';
import { buildElement, buildRoomContext, WALL_HEIGHT } from './builders';

export interface ViewerModel {
  rooms: Room[];
  elements: BimElement[];
  options: Record<string, DesignOption>;
  /** elementId -> optionId shown in the model. */
  active: Record<string, string>;
}

export interface RoomInfo {
  room: Room;
  center: THREE.Vector3;
  size: { w: number; d: number };
}

export class TwinScene {
  readonly root = new THREE.Group();
  readonly lib = new MaterialLibrary();
  readonly rooms = new Map<string, RoomInfo>();
  readonly elementGroups = new Map<string, THREE.Group>();
  private layouts = new Map<string, RoomLayout>();
  private elements = new Map<string, BimElement>();
  private contextGroup = new THREE.Group();
  private active: Record<string, string>;
  private tint: Record<string, string> | null = null;
  private readonly bbox = new THREE.Box3();

  constructor(private model: ViewerModel) {
    this.active = { ...model.active };
    this.root.name = 'twin-root';
    this.root.add(this.contextGroup);
    for (const el of model.elements) this.elements.set(el.id, el);

    const optionFor = (el: BimElement) => model.options[this.active[el.id] ?? el.optionIds[0]];
    const layouts = model.rooms.map((room) =>
      computeLayout(
        room,
        model.elements.filter((e) => e.roomId === room.id),
        optionFor,
      ),
    );
    computeOpenings(layouts);
    layouts.forEach((l) => this.layouts.set(l.room.id, l));

    // Base slab under the floor plate
    const minX = Math.min(...model.rooms.map((r) => r.bounds.x));
    const minZ = Math.min(...model.rooms.map((r) => r.bounds.z));
    const maxX = Math.max(...model.rooms.map((r) => r.bounds.x + r.bounds.w));
    const maxZ = Math.max(...model.rooms.map((r) => r.bounds.z + r.bounds.d));
    this.bbox.set(new THREE.Vector3(minX, 0, minZ), new THREE.Vector3(maxX, WALL_HEIGHT, maxZ));
    const ctx = new Parts();
    ctx.box(this.lib.context('base'), maxX - minX + 0.4, 0.25, maxZ - minZ + 0.4, (minX + maxX) / 2, -0.25, (minZ + maxZ) / 2);

    for (const layout of layouts) {
      const room = layout.room;
      const els = model.elements.filter((e) => e.roomId === room.id);
      const has = (kind: string) => els.some((e) => e.geometry.kind === kind || (e.geometry.kind === 'furniture' && e.geometry.item === kind));
      buildRoomContext(ctx, layout, this.lib, { walls: !has('wall-finish'), floor: !has('floor'), hasElement: has });
      const { x, z, w, d } = room.bounds;
      this.rooms.set(room.id, { room, center: new THREE.Vector3(x + w / 2, 0, z + d / 2), size: { w, d } });
    }
    ctx.build(this.contextGroup, { cast: true, receive: true });
    // Walls should not cast shadows (single-sided planes would darken rooms from the outside).
    this.contextGroup.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && (mesh.geometry.type === 'PlaneGeometry' || mesh.material === this.lib.context('wall'))) mesh.castShadow = false;
    });

    for (const el of model.elements) this.buildElementGroup(el);
  }

  private buildElementGroup(el: BimElement) {
    const layout = this.layouts.get(el.roomId);
    const option = this.model.options[this.active[el.id] ?? el.optionIds[0]];
    if (!layout || !option) return;
    const group = new THREE.Group();
    group.name = el.id;
    group.userData.elementId = el.id;
    const p = new Parts();
    const viewDir = buildElement(p, { element: el, option, layout, lib: this.lib });
    const isSurface = el.geometry.kind === 'floor' || el.geometry.kind === 'wall-finish';
    p.build(group, { cast: !isSurface && el.geometry.kind !== 'wall-panel', receive: true, userData: { elementId: el.id } });
    group.userData.viewDir = viewDir;
    const old = this.elementGroups.get(el.id);
    if (old) {
      this.root.remove(old);
      disposeObject(old);
    }
    this.elementGroups.set(el.id, group);
    this.root.add(group);
    this.applyTint(el.id);
  }

  getActive(elementId: string) {
    return this.active[elementId];
  }

  setOption(elementId: string, optionId: string) {
    if (this.active[elementId] === optionId) return false;
    const el = this.elements.get(elementId);
    if (!el || !this.model.options[optionId]) return false;
    this.active[elementId] = optionId;
    this.buildElementGroup(el);
    return true;
  }

  setActive(active: Record<string, string>) {
    let changed = false;
    for (const [elementId, optionId] of Object.entries(active)) changed = this.setOption(elementId, optionId) || changed;
    return changed;
  }

  /** Tint element materials with a status colour (emissive overlay). Pass null to clear. */
  setTint(tint: Record<string, string> | null) {
    this.tint = tint;
    this.elementGroups.forEach((_, id) => this.applyTint(id));
  }

  private applyTint(elementId: string) {
    const group = this.elementGroups.get(elementId);
    if (!group) return;
    const color = this.tint?.[elementId];
    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || mat.userData.shared || mat.userData.glow || !('emissive' in mat)) return;
      if (color) {
        mat.emissive.set(color);
        mat.emissiveIntensity = 0.42;
      } else {
        mat.emissive.set('#000000');
        mat.emissiveIntensity = 1;
      }
    });
  }

  setCutaway(on: boolean) {
    this.lib.setCutaway(on ? 1.15 : null);
  }

  pickables(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    this.elementGroups.forEach((g) => g.children.forEach((c) => list.push(c)));
    return list;
  }

  elementBox(elementId: string) {
    const group = this.elementGroups.get(elementId);
    return group ? new THREE.Box3().setFromObject(group) : null;
  }

  elementViewDir(elementId: string): THREE.Vector3 {
    return (this.elementGroups.get(elementId)?.userData.viewDir as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0.55, 0.95, 0.95).normalize();
  }

  bounds() {
    return this.bbox.clone();
  }

  dispose() {
    disposeObject(this.root);
    this.lib.dispose();
  }
}
