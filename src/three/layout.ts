// Rule-based room layout: turns room bounds + the room's BIM elements into placement anchors.
// Counts follow element quantities where possible so the 3D view agrees with the register.
import type { BimElement, DesignOption, FurnitureKind, Room, WallSide } from '../domain/types';

export interface Anchor {
  x: number;
  z: number;
  /** Rotation around Y. Local +z is the "front" of an item (the side a person faces/sits towards). */
  rotY: number;
}

export interface SizedAnchor extends Anchor {
  length: number;
  depth: number;
}

export interface LightAnchor extends Anchor {
  /** Fixtures are distributed along local x over this span (metres). */
  span: number;
  count: number;
}

export interface Opening {
  from: number;
  to: number;
  kind: 'door' | 'entrance';
}

export interface RoomLayout {
  room: Room;
  desk?: SizedAnchor;
  clusters: (SizedAnchor & { perSide: number; positionWidth: number })[];
  seats: Anchor[];
  tables: SizedAnchor[];
  tableChairs: Anchor[];
  banquette?: SizedAnchor;
  cafeTables: Anchor[];
  cafeChairs: Anchor[];
  loungeGroups: Anchor[];
  armchairs: Anchor[];
  counter?: SizedAnchor;
  backBar?: SizedAnchor;
  kitchenette?: SizedAnchor;
  stools: Anchor[];
  booths: SizedAnchor[];
  lights: LightAnchor[];
  planters: Anchor[];
  screens: Anchor[];
  /** Occupied extents along each wall (world coordinate along the wall axis). */
  blocked: Record<WallSide, [number, number][]>;
  openings: Record<WallSide, Opening[]>;
}

/** Parse "3200 × 1200 × 740 mm" style dimensions into metres. */
export function parseDims(option: DesignOption | undefined): number[] {
  if (!option) return [];
  const m = option.dimensions.match(/(\d{3,5})\s*[×x]\s*(\d{3,5})(?:\s*[×x]\s*(\d{3,5}))?/);
  if (!m) return [];
  return m
    .slice(1)
    .filter((v): v is string => !!v)
    .map((v) => Number(v) / 1000);
}

const HALF_PI = Math.PI / 2;

export function wallAxis(side: WallSide): 'x' | 'z' {
  return side === 'n' || side === 's' ? 'x' : 'z';
}

export function computeLayout(
  room: Room,
  elements: BimElement[],
  optionFor: (el: BimElement) => DesignOption | undefined,
): RoomLayout {
  const { x: rx, z: rz, w, d } = room.bounds;
  const cx = rx + w / 2;
  const cz = rz + d / 2;
  const L: RoomLayout = {
    room,
    clusters: [],
    seats: [],
    tables: [],
    tableChairs: [],
    cafeTables: [],
    cafeChairs: [],
    loungeGroups: [],
    armchairs: [],
    stools: [],
    booths: [],
    lights: [],
    planters: [],
    screens: [],
    blocked: { n: [], s: [], e: [], w: [] },
    openings: { n: [], s: [], e: [], w: [] },
  };

  const furniture = (item: FurnitureKind) =>
    elements.find((e) => e.geometry.kind === 'furniture' && e.geometry.item === item);
  const lightEl = elements.find((e) => e.geometry.kind === 'light');
  const lightQty = lightEl ? Math.max(1, lightEl.quantity) : 0;

  // Wall panels block their wall extents (doors avoid them).
  for (const el of elements) {
    if (el.geometry.kind !== 'wall-panel') continue;
    const { wall, width } = el.geometry;
    const mid = wallAxis(wall) === 'x' ? cx : cz;
    L.blocked[wall].push([mid - width / 2, mid + width / 2]);
  }
  for (const pz of room.partitionsZ ?? []) {
    L.blocked.w.push([rz + pz - 0.15, rz + pz + 0.15]);
    L.blocked.e.push([rz + pz - 0.15, rz + pz + 0.15]);
  }

  const distributeLights = (anchors: Omit<LightAnchor, 'count'>[]) => {
    if (!lightEl || anchors.length === 0) return;
    const per = Math.max(1, Math.round(lightQty / anchors.length));
    let remaining = lightQty;
    anchors.forEach((a, i) => {
      const count = i === anchors.length - 1 ? Math.max(1, remaining) : Math.min(per, remaining);
      remaining -= count;
      if (count > 0) L.lights.push({ ...a, count });
    });
  };

  switch (room.kind) {
    case 'reception': {
      const deskEl = furniture('reception-desk');
      const [len = 3.2, dep = 0.85] = parseDims(deskEl && optionFor(deskEl));
      const length = Math.min(len, w - 2);
      const deskZ = rz + Math.min(2.4, d * 0.3);
      if (deskEl) L.desk = { x: cx, z: deskZ, rotY: 0, length, depth: dep };
      distributeLights([{ x: cx, z: deskZ + 1.7, rotY: 0, span: Math.min(length, 3.4) }]);
      L.planters.push({ x: rx + 0.6, z: rz + d - 0.6, rotY: 0 }, { x: rx + w - 0.6, z: rz + d - 0.6, rotY: 0 });
      break;
    }
    case 'meeting': {
      const tableEl = furniture('meeting-table');
      const chairEl = furniture('meeting-chair');
      const [tl = 3.2, td = 1.2] = parseDims(tableEl && optionFor(tableEl));
      const cuts = [0, ...(room.partitionsZ ?? []), d];
      const subs = cuts.slice(0, -1).map((c, i) => [rz + c, rz + cuts[i + 1]] as const);
      const chairsPerTable = chairEl ? Math.max(4, Math.round(chairEl.quantity / subs.length)) : 8;
      const lightAnchors: Omit<LightAnchor, 'count'>[] = [];
      subs.forEach(([z0, z1]) => {
        const length = Math.min(tl, w - 2.8);
        const depth = Math.min(td, z1 - z0 - 2.6);
        const tz = (z0 + z1) / 2;
        L.tables.push({ x: cx, z: tz, rotY: 0, length, depth });
        const ends = w - length > 2.6 ? 2 : 0;
        const perSide = Math.max(1, Math.floor((chairsPerTable - ends) / 2));
        const spacing = length / perSide;
        for (let i = 0; i < perSide; i++) {
          const x = cx - length / 2 + spacing * (i + 0.5);
          L.tableChairs.push({ x, z: tz - depth / 2 - 0.34, rotY: 0 }, { x, z: tz + depth / 2 + 0.34, rotY: Math.PI });
        }
        if (ends) {
          L.tableChairs.push({ x: cx - length / 2 - 0.42, z: tz, rotY: HALF_PI }, { x: cx + length / 2 + 0.42, z: tz, rotY: -HALF_PI });
        }
        lightAnchors.push({ x: cx, z: tz, rotY: 0, span: length * 0.9 });
        // Presentation screen on the east wall of each meeting room
        L.screens.push({ x: rx + w - 0.04, z: tz, rotY: -HALF_PI });
      });
      distributeLights(lightAnchors);
      break;
    }
    case 'open-office': {
      const deskEl = furniture('bench-desk');
      const [pw = 1.6] = parseDims(deskEl && optionFor(deskEl));
      const perSide = 2;
      const length = perSide * pw;
      const depth = 1.6;
      const needed = deskEl ? Math.max(1, Math.ceil(deskEl.quantity / (perSide * 2))) : 4;
      const gapX = 1.4;
      const footprintZ = depth + 1.5;
      const gapZ = 0.6;
      const maxCols = Math.max(1, Math.floor((w - 1.8 + gapX) / (length + gapX)));
      const cols = Math.min(maxCols, needed);
      const rows = Math.ceil(needed / cols);
      const totalW = cols * length + (cols - 1) * gapX;
      const totalD = rows * footprintZ + (rows - 1) * gapZ;
      const lightAnchors: Omit<LightAnchor, 'count'>[] = [];
      let placed = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols && placed < needed; c++, placed++) {
          const x = cx - totalW / 2 + length / 2 + c * (length + gapX);
          const z = cz - totalD / 2 + footprintZ / 2 + r * (footprintZ + gapZ);
          L.clusters.push({ x, z, rotY: 0, length, depth, perSide, positionWidth: pw });
          for (let i = 0; i < perSide; i++) {
            const sx = x - length / 2 + pw * (i + 0.5);
            L.seats.push({ x: sx, z: z - depth / 2 - 0.45, rotY: 0 }, { x: sx, z: z + depth / 2 + 0.45, rotY: Math.PI });
          }
          lightAnchors.push({ x, z, rotY: 0, span: length });
        }
      }
      distributeLights(lightAnchors);
      L.planters.push({ x: rx + 0.6, z: rz + 0.6, rotY: 0 }, { x: rx + w - 0.6, z: rz + d - 0.6, rotY: 0 });
      break;
    }
    case 'breakout': {
      const banqEl = furniture('banquette');
      const cafeEl = furniture('cafe-table');
      const boothEl = furniture('booth');
      const lightAnchors: Omit<LightAnchor, 'count'>[] = [];
      if (banqEl) {
        const [bl = 8, bd = 0.65] = parseDims(optionFor(banqEl));
        const length = Math.min(bl, w - 2.4);
        const bx = rx + w - 1.2 - length / 2;
        const bz = rz + d - 0.05 - bd / 2;
        L.banquette = { x: bx, z: bz, rotY: Math.PI, length, depth: bd };
        L.blocked.s.push([bx - length / 2, bx + length / 2]);
        const front = Math.floor(length / 2);
        const tz = bz - bd / 2 - 0.45;
        for (let i = 0; i < front; i++) {
          const x = bx - length / 2 + (length / front) * (i + 0.5);
          L.cafeTables.push({ x, z: tz, rotY: 0 });
          L.cafeChairs.push({ x, z: tz - 0.62, rotY: 0 });
        }
        lightAnchors.push({ x: bx, z: tz, rotY: 0, span: length * 0.85 });
        const extra = cafeEl ? Math.max(0, cafeEl.quantity - front) : 0;
        const regionX0 = rx + 1;
        const regionX1 = bx - length / 2 - 0.8;
        for (let i = 0; i < extra; i++) {
          const x = regionX0 + ((regionX1 - regionX0) / extra) * (i + 0.5);
          const z = cz + (i % 2 === 0 ? 0.9 : -0.6);
          L.cafeTables.push({ x, z, rotY: 0 });
          L.cafeChairs.push({ x: x - 0.62, z, rotY: HALF_PI }, { x: x + 0.62, z, rotY: -HALF_PI });
        }
      }
      if (boothEl) {
        const [bw = 2, bd = 1.6] = parseDims(optionFor(boothEl));
        const n = Math.max(1, boothEl.quantity);
        const gap = Math.max(0.6, (w - n * bw) / (n + 1));
        for (let i = 0; i < n; i++) {
          const x = rx + gap + bw / 2 + i * (bw + gap);
          L.booths.push({ x, z: cz + 0.4, rotY: 0, length: bw, depth: bd });
          lightAnchors.push({ x, z: cz + 0.4, rotY: 0, span: 0.9 });
        }
      }
      // Kitchenette in front of a splashback panel, if the room has one.
      const splash = elements.find((e) => e.geometry.kind === 'wall-panel');
      if (splash && splash.geometry.kind === 'wall-panel' && banqEl) {
        const side = splash.geometry.wall;
        const len = Math.min(splash.geometry.width * 0.8, 4.2);
        if (side === 'e') L.kitchenette = { x: rx + w - 0.34, z: cz - 0.4, rotY: -HALF_PI, length: len, depth: 0.65 };
        else if (side === 'w') L.kitchenette = { x: rx + 0.34, z: cz, rotY: HALF_PI, length: len, depth: 0.65 };
        else if (side === 'n') L.kitchenette = { x: cx, z: rz + 0.34, rotY: 0, length: len, depth: 0.65 };
      }
      distributeLights(lightAnchors);
      L.planters.push({ x: rx + 0.6, z: rz + d - 0.6, rotY: 0 });
      break;
    }
    case 'lounge': {
      const armEl = furniture('armchair');
      const groups = armEl ? Math.max(1, Math.ceil(armEl.quantity / 4)) : 2;
      const cols = Math.min(3, groups);
      const rows = Math.ceil(groups / cols);
      let placed = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols && placed < groups; c++, placed++) {
          const gx = rx + (w / cols) * (c + 0.5);
          const gz = rz + d * (rows === 1 ? 0.58 : 0.4 + r * 0.32);
          L.loungeGroups.push({ x: gx, z: gz, rotY: 0 });
          L.armchairs.push(
            { x: gx - 1.15, z: gz, rotY: HALF_PI },
            { x: gx + 1.15, z: gz, rotY: -HALF_PI },
            { x: gx, z: gz - 1.05, rotY: 0 },
            { x: gx, z: gz + 1.05, rotY: Math.PI },
          );
        }
      }
      distributeLights([{ x: cx, z: rz + d * 0.58, rotY: 0, span: w * 0.72 }]);
      L.planters.push({ x: rx + 0.7, z: rz + d - 0.7, rotY: 0 }, { x: rx + w - 0.7, z: rz + d - 0.7, rotY: 0 });
      break;
    }
    case 'bar': {
      const stoolEl = furniture('bar-stool');
      const length = Math.min(5, w - 2.4);
      const x = rx + w - 0.9 - length / 2;
      L.counter = { x, z: rz + 1.9, rotY: 0, length, depth: 0.7 };
      L.backBar = { x, z: rz + 0.25, rotY: 0, length: length - 0.4, depth: 0.45 };
      L.blocked.n.push([x - length / 2, x + length / 2]);
      const n = stoolEl ? Math.max(1, stoolEl.quantity) : 6;
      const spacing = length / n;
      for (let i = 0; i < n; i++) L.stools.push({ x: x - length / 2 + spacing * (i + 0.5), z: rz + 1.9 + 0.35 + 0.42, rotY: Math.PI });
      distributeLights([{ x, z: rz + 1.9, rotY: 0, span: length * 0.8 }]);
      L.planters.push({ x: rx + 0.6, z: rz + d - 0.6, rotY: 0 });
      break;
    }
  }
  return L;
}

/** Find shared edges between rooms and cut door openings that avoid panels, fixtures and partitions. */
export function computeOpenings(layouts: RoomLayout[]) {
  const DOOR = 1.2;
  const overlaps = (a: [number, number], b: [number, number]) => a[0] < b[1] && b[0] < a[1];
  const free = (lo: number, hi: number, blocked: [number, number][]) => !blocked.some((b) => overlaps([lo, hi], b));

  for (let i = 0; i < layouts.length; i++) {
    for (let j = i + 1; j < layouts.length; j++) {
      const A = layouts[i];
      const B = layouts[j];
      const a = A.room.bounds;
      const b = B.room.bounds;
      const eps = 0.001;
      const pairs: { sideA: WallSide; sideB: WallSide; lo: number; hi: number }[] = [];
      if (Math.abs(a.x + a.w - b.x) < eps) pairs.push({ sideA: 'e', sideB: 'w', lo: Math.max(a.z, b.z), hi: Math.min(a.z + a.d, b.z + b.d) });
      if (Math.abs(b.x + b.w - a.x) < eps) pairs.push({ sideA: 'w', sideB: 'e', lo: Math.max(a.z, b.z), hi: Math.min(a.z + a.d, b.z + b.d) });
      if (Math.abs(a.z + a.d - b.z) < eps) pairs.push({ sideA: 's', sideB: 'n', lo: Math.max(a.x, b.x), hi: Math.min(a.x + a.w, b.x + b.w) });
      if (Math.abs(b.z + b.d - a.z) < eps) pairs.push({ sideA: 'n', sideB: 's', lo: Math.max(a.x, b.x), hi: Math.min(a.x + a.w, b.x + b.w) });
      for (const p of pairs) {
        if (p.hi - p.lo < DOOR + 0.6) continue;
        // Split by partitions so each sub-room gets its own door.
        const cuts = [p.lo, p.hi];
        for (const L of [A, B]) {
          const side = L === A ? p.sideA : p.sideB;
          if (wallAxis(side) === 'z') for (const pz of L.room.partitionsZ ?? []) {
            const at = L.room.bounds.z + pz;
            if (at > p.lo && at < p.hi) cuts.push(at);
          }
        }
        cuts.sort((m, n) => m - n);
        for (let k = 0; k < cuts.length - 1; k++) {
          const lo = cuts[k];
          const hi = cuts[k + 1];
          if (hi - lo < DOOR + 0.6) continue;
          const mid = (lo + hi) / 2;
          const candidates = [mid, lo + 0.9, hi - 0.9];
          const blocked = [...A.blocked[p.sideA], ...B.blocked[p.sideB]];
          const c = candidates.find((cand) => free(cand - DOOR / 2 - 0.1, cand + DOOR / 2 + 0.1, blocked));
          if (c === undefined) continue;
          const opening: Opening = { from: c - DOOR / 2, to: c + DOOR / 2, kind: 'door' };
          A.openings[p.sideA].push(opening);
          B.openings[p.sideB].push({ ...opening });
        }
      }
    }
  }

  // Glazed entrance on the first exterior wall of each reception.
  for (const L of layouts) {
    if (L.room.kind !== 'reception') continue;
    const b = L.room.bounds;
    const isShared = (side: WallSide) =>
      layouts.some((O) => {
        if (O === L) return false;
        const o = O.room.bounds;
        switch (side) {
          case 's':
            return Math.abs(o.z - (b.z + b.d)) < 0.001 && o.x < b.x + b.w && b.x < o.x + o.w;
          case 'n':
            return Math.abs(o.z + o.d - b.z) < 0.001 && o.x < b.x + b.w && b.x < o.x + o.w;
          case 'e':
            return Math.abs(o.x - (b.x + b.w)) < 0.001 && o.z < b.z + b.d && b.z < o.z + o.d;
          case 'w':
            return Math.abs(o.x + o.w - b.x) < 0.001 && o.z < b.z + b.d && b.z < o.z + o.d;
        }
      });
    const side = (['s', 'e', 'w', 'n'] as WallSide[]).find((s) => !isShared(s) && L.blocked[s].length === 0);
    if (!side) continue;
    const mid = wallAxis(side) === 'x' ? b.x + b.w / 2 : b.z + b.d / 2;
    L.openings[side].push({ from: mid - 0.95, to: mid + 0.95, kind: 'entrance' });
  }
}
