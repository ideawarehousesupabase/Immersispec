// Procedural builders for BIM elements and room context. All geometry is generated from the
// element's type, its room layout and the selected design option's visual parameters.
import * as THREE from 'three';
import type { BimElement, DesignOption, LightKind, WallSide } from '../domain/types';
import { Parts } from './geometry';
import type { MaterialLibrary } from './materials';
import type { Anchor, LightAnchor, Opening, RoomLayout, SizedAnchor } from './layout';

export const WALL_HEIGHT = 2.8;
const DOOR_HEAD = 2.1;
const ENTRANCE_HEAD = 2.3;
const HALF_PI = Math.PI / 2;

type Mat = THREE.Material;

interface Mats {
  primary: Mat;
  accent: Mat;
  glow: Mat;
  cable: Mat;
  backing: Mat;
  crystal: Mat;
}

function optionMats(lib: MaterialLibrary, option: DesignOption, wall = false): Mats {
  return {
    primary: lib.option(option, 'primary', { wall }),
    accent: lib.option(option, 'accent', { wall }),
    glow: lib.option(option, 'glow'),
    cable: lib.option(option, 'cable'),
    backing: lib.option(option, 'backing', { wall }),
    crystal: lib.option(option, 'crystal'),
  };
}

function diameter(option: DesignOption, fallback: number) {
  const m = option.dimensions.match(/Ø\s*(\d{3,4})/);
  return m ? Number(m[1]) / 1000 : fallback;
}

function linearLength(option: DesignOption, fallback: number) {
  const m = option.dimensions.match(/(\d{4})\s*[×x]/);
  return m ? Number(m[1]) / 1000 : fallback;
}

// ------------------------------------------------------------------------------------------------
// Wall frames: origin at wall midpoint, local +x along the wall, local +z into the room.

interface WallFrame {
  x: number;
  z: number;
  rotY: number;
  /** Along-wall coordinate of the midpoint in world units. */
  mid: number;
  /** Converts a world along-wall coordinate to local x. */
  sign: 1 | -1;
  length: number;
}

export function wallFrame(layout: RoomLayout, side: WallSide): WallFrame {
  const { x, z, w, d } = layout.room.bounds;
  switch (side) {
    case 'n':
      return { x: x + w / 2, z, rotY: 0, mid: x + w / 2, sign: 1, length: w };
    case 's':
      return { x: x + w / 2, z: z + d, rotY: Math.PI, mid: x + w / 2, sign: -1, length: w };
    case 'w':
      return { x, z: z + d / 2, rotY: HALF_PI, mid: z + d / 2, sign: -1, length: d };
    case 'e':
      return { x: x + w, z: z + d / 2, rotY: -HALF_PI, mid: z + d / 2, sign: 1, length: d };
  }
}

const SIDES: WallSide[] = ['n', 's', 'e', 'w'];

export function buildWalls(p: Parts, layout: RoomLayout, wallMat: Mat, lib: MaterialLibrary) {
  const skirting = lib.context('skirting');
  for (const side of SIDES) {
    const f = wallFrame(layout, side);
    const half = f.length / 2;
    const openings = layout.openings[side]
      .map((o) => {
        const a = (o.from - f.mid) * f.sign;
        const b = (o.to - f.mid) * f.sign;
        return { lo: Math.min(a, b), hi: Math.max(a, b), kind: o.kind };
      })
      .sort((m, n) => m.lo - n.lo);
    p.push(f.x, 0, f.z, f.rotY);
    let cursor = -half;
    const segment = (lo: number, hi: number) => {
      if (hi - lo < 0.01) return;
      p.plane(wallMat, hi - lo, WALL_HEIGHT, (lo + hi) / 2, WALL_HEIGHT / 2, 0.002);
      p.box(skirting, hi - lo, 0.08, 0.014, (lo + hi) / 2, 0, 0.009);
    };
    for (const o of openings) {
      segment(cursor, o.lo);
      const head = o.kind === 'entrance' ? ENTRANCE_HEAD : DOOR_HEAD;
      p.plane(wallMat, o.hi - o.lo, WALL_HEIGHT - head, (o.lo + o.hi) / 2, head + (WALL_HEIGHT - head) / 2, 0.002);
      cursor = o.hi;
    }
    segment(cursor, half);
    p.pop();
  }
}

export function buildOpeningsContext(p: Parts, layout: RoomLayout, lib: MaterialLibrary) {
  const glass = lib.context('door-glass');
  const frame = lib.context('mullion');
  for (const side of SIDES) {
    const f = wallFrame(layout, side);
    for (const o of layout.openings[side] as Opening[]) {
      if (o.kind !== 'entrance') continue;
      const a = (o.from - f.mid) * f.sign;
      const b = (o.to - f.mid) * f.sign;
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const mid = (lo + hi) / 2;
      const leaf = (hi - lo) / 2 - 0.03;
      p.push(f.x, 0, f.z, f.rotY);
      p.plane(glass, leaf, ENTRANCE_HEAD - 0.05, mid - leaf / 2 - 0.015, (ENTRANCE_HEAD - 0.05) / 2, 0.02);
      p.plane(glass, leaf, ENTRANCE_HEAD - 0.05, mid + leaf / 2 + 0.015, (ENTRANCE_HEAD - 0.05) / 2, 0.02);
      for (const x of [lo, mid, hi]) p.box(frame, 0.05, ENTRANCE_HEAD, 0.07, x, 0, 0.02);
      p.box(frame, hi - lo + 0.05, 0.06, 0.07, mid, ENTRANCE_HEAD - 0.06, 0.02);
      p.pop();
    }
  }
}

export function buildPartitions(p: Parts, layout: RoomLayout, lib: MaterialLibrary) {
  const { x, z, w } = layout.room.bounds;
  const glass = lib.context('partition');
  const frame = lib.context('mullion');
  for (const pz of layout.room.partitionsZ ?? []) {
    const zz = z + pz;
    p.plane(glass, w, WALL_HEIGHT, x + w / 2, WALL_HEIGHT / 2, zz);
    const bays = Math.max(1, Math.round(w / 1.2));
    for (let i = 0; i <= bays; i++) p.box(frame, 0.04, WALL_HEIGHT, 0.06, x + (w / bays) * i, 0, zz);
    p.box(frame, w, 0.05, 0.07, x + w / 2, 0, zz);
    p.box(frame, w, 0.05, 0.07, x + w / 2, WALL_HEIGHT - 0.05, zz);
    // Manifestation band (safety marking on glazing)
    p.box(lib.context('skirting'), w, 0.06, 0.004, x + w / 2, 1.0, zz + 0.03);
  }
}

// ------------------------------------------------------------------------------------------------
// Furniture

function receptionDesk(p: Parts, a: SizedAnchor, m: Mats, screen: Mat) {
  const { length: L, depth: D } = a;
  const low = Math.min(0.9, L * 0.28);
  p.push(a.x, 0, a.z, a.rotY);
  p.box(m.primary, L - low, 1.05, 0.06, -low / 2, 0, D / 2 - 0.03);
  p.box(m.primary, low, 0.74, 0.06, L / 2 - low / 2, 0, D / 2 - 0.03);
  p.box(m.primary, 0.06, 1.05, D, -L / 2 + 0.03, 0, 0);
  p.box(m.primary, 0.06, 0.74, D, L / 2 - 0.03, 0, 0);
  p.box(m.accent, L - low + 0.04, 0.03, 0.34, -low / 2, 1.05, D / 2 - 0.15);
  p.box(m.accent, low, 0.03, D, L / 2 - low / 2, 0.74, 0);
  p.box(m.accent, L - low - 0.08, 0.03, D - 0.36, -low / 2, 0.72, -0.18);
  // Plinth shadow gap
  p.box(screen, L - 0.12, 0.06, 0.02, 0, 0, D / 2 + 0.001);
  for (const mx of [-L * 0.25, L * 0.05]) {
    p.box(screen, 0.56, 0.34, 0.025, mx, 0.92, -0.05);
    p.box(screen, 0.05, 0.17, 0.04, mx, 0.75, -0.08);
  }
  p.pop();
}

function benchCluster(p: Parts, c: SizedAnchor & { perSide: number; positionWidth: number }, m: Mats, screenFabric: Mat, screen: Mat) {
  const { length: L, depth: D } = c;
  p.push(c.x, 0, c.z, c.rotY);
  p.box(m.primary, L, 0.025, D, 0, 0.72, 0);
  const frames: number[] = [];
  for (let i = 0; i <= c.perSide; i++) frames.push(-L / 2 + 0.05 + ((L - 0.1) / c.perSide) * i);
  for (const fx of frames) {
    p.box(m.accent, 0.05, 0.69, 0.05, fx, 0, -D / 2 + 0.1);
    p.box(m.accent, 0.05, 0.69, 0.05, fx, 0, D / 2 - 0.1);
    p.box(m.accent, 0.05, 0.05, D - 0.12, fx, 0.66, 0);
  }
  p.box(m.accent, L - 0.1, 0.06, 0.08, 0, 0.6, 0);
  p.box(screenFabric, L - 0.06, 0.38, 0.025, 0, 0.745, 0);
  for (let i = 0; i < c.perSide; i++) {
    const sx = -L / 2 + c.positionWidth * (i + 0.5);
    for (const s of [-1, 1]) {
      p.box(screen, 0.55, 0.32, 0.02, sx, 0.93, s * 0.42);
      p.box(screen, 0.04, 0.19, 0.03, sx, 0.745, s * 0.44);
      p.box(screen, 0.2, 0.012, 0.16, sx, 0.745, s * 0.45);
    }
  }
  p.pop();
}

function starBase(p: Parts, mat: Mat, radius = 0.3) {
  for (let i = 0; i < 5; i++) {
    p.push(0, 0, 0, (i / 5) * Math.PI * 2);
    p.box(mat, 0.035, 0.03, radius, 0, 0.05, radius / 2);
    p.cyl(mat, 0.025, 0.025, 0.04, 0, 0.01, radius - 0.02, 8);
    p.pop();
  }
}

function taskChair(p: Parts, a: Anchor, primary: Mat, frame: Mat, mesh = false) {
  p.push(a.x, 0, a.z, a.rotY);
  starBase(p, frame);
  p.cyl(frame, 0.024, 0.024, 0.32, 0, 0.08, 0, 10);
  p.box(primary, 0.49, 0.07, 0.47, 0, 0.42, 0.02);
  p.box(frame, 0.04, 0.32, 0.03, 0, 0.42, -0.25);
  p.box(primary, 0.46, mesh ? 0.58 : 0.5, 0.04, 0, 0.56, -0.25, { x: -0.1 });
  for (const s of [-1, 1]) {
    p.box(frame, 0.035, 0.22, 0.035, s * 0.27, 0.45, -0.02);
    p.box(frame, 0.06, 0.025, 0.24, s * 0.27, 0.66, 0.0);
  }
  p.pop();
}

function meetingChair(p: Parts, a: Anchor, primary: Mat, frame: Mat, mesh = false) {
  p.push(a.x, 0, a.z, a.rotY);
  if (mesh) {
    starBase(p, frame, 0.28);
    p.cyl(frame, 0.022, 0.022, 0.32, 0, 0.08, 0, 10);
    p.box(primary, 0.5, 0.07, 0.47, 0, 0.43, 0.02);
    p.box(primary, 0.48, 0.52, 0.035, 0, 0.55, -0.24, { x: -0.12 });
    for (const s of [-1, 1]) p.box(frame, 0.05, 0.025, 0.26, s * 0.27, 0.65, -0.02);
  } else {
    for (const sx of [-0.21, 0.21]) for (const sz of [-0.19, 0.19]) p.rod(frame, 0.013, sx, 0, 0.44, sz);
    p.box(primary, 0.5, 0.08, 0.48, 0, 0.44, 0);
    p.box(primary, 0.48, 0.42, 0.06, 0, 0.53, -0.22, { x: -0.1 });
  }
  p.pop();
}

function meetingTable(p: Parts, a: SizedAnchor, m: Mats, screen: Mat) {
  const { length: L, depth: D } = a;
  p.push(a.x, 0, a.z, a.rotY);
  p.box(m.primary, L, 0.04, D, 0, 0.7, 0);
  for (const px of [-L * 0.28, L * 0.28]) {
    p.box(m.accent, 0.12, 0.66, D * 0.45, px, 0.04, 0);
    p.box(m.accent, 0.16, 0.04, D * 0.72, px, 0, 0);
  }
  p.box(screen, 0.34, 0.006, 0.13, 0, 0.74, 0);
  p.pop();
}

function banquette(p: Parts, a: SizedAnchor, m: Mats) {
  const { length: L, depth: D } = a;
  p.push(a.x, 0, a.z, a.rotY);
  p.box(m.accent, L, 0.12, D - 0.08, 0, 0, 0.02);
  p.box(m.primary, L, 0.3, D - 0.16, 0, 0.12, 0.06);
  const n = Math.max(2, Math.round(L / 0.55));
  const seg = L / n;
  for (let i = 0; i < n; i++) p.box(m.primary, seg - 0.018, 0.5, 0.18, -L / 2 + seg * (i + 0.5), 0.42, -D / 2 + 0.09);
  for (const s of [-1, 1]) p.box(m.primary, 0.12, 0.64, D, s * (L / 2 + 0.06), 0, 0);
  p.pop();
}

function cafeTable(p: Parts, a: Anchor, m: Mats) {
  p.push(a.x, 0, a.z, a.rotY);
  p.cyl(m.primary, 0.4, 0.4, 0.03, 0, 0.71, 0, 36);
  p.cyl(m.accent, 0.035, 0.035, 0.68, 0, 0.03, 0, 12);
  p.cyl(m.accent, 0.23, 0.25, 0.03, 0, 0, 0, 28);
  p.pop();
}

function contextChair(p: Parts, a: Anchor, seat: Mat, frame: Mat) {
  p.push(a.x, 0, a.z, a.rotY);
  for (const sx of [-0.18, 0.18]) for (const sz of [-0.17, 0.17]) p.rod(frame, 0.011, sx, 0, 0.45, sz);
  p.box(seat, 0.44, 0.05, 0.42, 0, 0.45, 0);
  p.box(seat, 0.42, 0.3, 0.035, 0, 0.6, -0.2, { x: -0.08 });
  p.pop();
}

function armchair(p: Parts, a: Anchor, m: Mats) {
  p.push(a.x, 0, a.z, a.rotY);
  for (const sx of [-0.34, 0.34]) for (const sz of [-0.3, 0.3]) p.cyl(m.accent, 0.022, 0.015, 0.14, sx, 0, sz, 8);
  p.box(m.primary, 0.82, 0.22, 0.74, 0, 0.14, 0);
  p.box(m.primary, 0.6, 0.12, 0.56, 0, 0.36, 0.07);
  p.box(m.primary, 0.82, 0.42, 0.18, 0, 0.36, -0.28);
  for (const s of [-1, 1]) p.box(m.primary, 0.11, 0.24, 0.7, s * 0.355, 0.36, 0.01);
  p.pop();
}

function barStool(p: Parts, a: Anchor, m: Mats) {
  p.push(a.x, 0, a.z, a.rotY);
  for (const sx of [-0.14, 0.14]) for (const sz of [-0.14, 0.14]) p.rod(m.accent, 0.012, sx, 0, 0.73, sz);
  p.ring(m.accent, 0.2, 0.01, 0, 0.3, 0, 28);
  p.cyl(m.primary, 0.2, 0.19, 0.07, 0, 0.73, 0, 28);
  p.pop();
}

function booth(p: Parts, a: SizedAnchor, m: Mats, frame: Mat, low: boolean) {
  const { length: L, depth: D } = a;
  const backH = low ? 1.0 : 1.4;
  p.push(a.x, 0, a.z, a.rotY);
  for (const s of [-1, 1]) {
    p.box(m.primary, L, 0.45, 0.55, 0, 0, s * (D / 2 - 0.275));
    p.box(m.primary, L, backH - 0.45, 0.14, 0, 0.45, s * (D / 2 - 0.07));
  }
  if (!low) for (const s of [-1, 1]) p.box(m.primary, 0.08, backH, D, s * (L / 2 + 0.04), 0, 0);
  p.box(m.accent, L - 0.5, 0.04, 0.6, 0, 0.72, 0);
  p.cyl(frame, 0.04, 0.04, 0.7, 0, 0.02, 0, 10);
  p.box(frame, 0.5, 0.02, 0.4, 0, 0, 0);
  p.pop();
}

// ------------------------------------------------------------------------------------------------
// Lighting

const CEILING = WALL_HEIGHT;

function variantToLight(option: DesignOption, fallback: LightKind): 'ring' | 'linear' | 'globe' | 'dome' | 'chandelier' {
  const v = option.visual.variant;
  if (v === 'ring' || v === 'linear' || v === 'globe' || v === 'dome' || v === 'chandelier') return v;
  switch (fallback) {
    case 'ring-pendant':
      return 'ring';
    case 'linear-pendant':
      return 'linear';
    case 'globe-pendant':
      return 'globe';
    case 'dome-pendant':
      return 'dome';
    case 'chandelier':
      return 'chandelier';
  }
}

function lights(p: Parts, anchors: LightAnchor[], kind: ReturnType<typeof variantToLight>, option: DesignOption, m: Mats, isChandelierElement: boolean) {
  for (const a of anchors) {
    p.push(a.x, 0, a.z, a.rotY);
    for (let i = 0; i < a.count; i++) {
      const x = a.count === 1 ? 0 : -a.span / 2 + (a.span * (i + 0.5)) / a.count;
      switch (kind) {
        case 'ring': {
          const R = diameter(option, isChandelierElement ? 1.2 : 0.8) / 2;
          const y = isChandelierElement ? 2.15 : 2.25;
          p.ring(m.primary, R, 0.028, x, y, 0, 56);
          p.ring(m.glow, R - 0.012, 0.014, x, y - 0.024, 0, 56);
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * Math.PI * 2;
            p.rod(m.cable, 0.003, x + Math.cos(ang) * R, y, CEILING, Math.sin(ang) * R);
          }
          break;
        }
        case 'linear': {
          const len = Math.min(linearLength(option, 1.8), a.count === 1 ? a.span : a.span / a.count - 0.1);
          const y = 2.32;
          p.box(m.primary, len, 0.07, 0.065, x, y, 0);
          p.box(m.glow, len - 0.04, 0.006, 0.045, x, y - 0.004, 0);
          for (const s of [-1, 1]) p.rod(m.cable, 0.003, x + s * len * 0.4, y + 0.07, CEILING, 0);
          break;
        }
        case 'globe': {
          const r = diameter(option, 0.35) / 2;
          const yc = 1.95 + (i % 2) * 0.18 + (a.count === 1 ? 0.1 : 0);
          p.sphere(m.primary, r, x, yc, 0, { segments: 28 });
          p.cyl(m.accent, 0.045, 0.06, 0.06, x, yc + r - 0.02, 0, 16);
          p.rod(m.cable, 0.004, x, yc + r + 0.04, CEILING, 0);
          break;
        }
        case 'dome': {
          const r = diameter(option, 0.4) / 2;
          const yc = 2.0 + ((i * 7) % 3) * 0.12;
          p.sphere(m.primary, r, x, yc, 0, { segments: 28, thetaLength: Math.PI / 2 });
          p.sphere(m.glow, r * 0.32, x, yc - 0.02, 0, { segments: 12 });
          p.cyl(m.cable, 0.03, 0.03, 0.04, x, yc + r - 0.01, 0, 10);
          p.rod(m.cable, 0.004, x, yc + r, CEILING, 0);
          break;
        }
        case 'chandelier': {
          const y = 2.3;
          p.ring(m.crystal, 0.48, 0.012, x, y, 0, 48);
          p.ring(m.crystal, 0.28, 0.01, x, y, 0, 32);
          for (let k = 0; k < 28; k++) {
            const outer = k % 2 === 0;
            const ang = (k / 28) * Math.PI * 2 + (outer ? 0 : 0.11);
            const rr = outer ? 0.48 : 0.28;
            const len = 0.25 + ((k * 37) % 11) / 18;
            const px = x + Math.cos(ang) * rr;
            const pz = Math.sin(ang) * rr;
            p.cyl(m.primary, 0.012, 0.012, len, px, y - len, pz, 6);
            p.sphere(m.primary, 0.028, px, y - len - 0.02, pz, { segments: 8 });
          }
          p.sphere(m.glow, 0.09, x, y - 0.25, 0, { segments: 16 });
          for (let k = 0; k < 3; k++) {
            const ang = (k / 3) * Math.PI * 2;
            p.rod(m.cable, 0.003, x + Math.cos(ang) * 0.48, y, CEILING, Math.sin(ang) * 0.48);
          }
          break;
        }
      }
    }
    p.pop();
  }
}

// ------------------------------------------------------------------------------------------------
// Wall panels

function wallPanel(p: Parts, layout: RoomLayout, side: WallSide, width: number, height: number, option: DesignOption, m: Mats) {
  const f = wallFrame(layout, side);
  const W = Math.min(width, f.length - 0.2);
  const H = Math.min(height, WALL_HEIGHT - 0.1);
  const y0 = height >= 2.6 ? (WALL_HEIGHT - H) / 2 : 0.1;
  const variant = option.visual.variant;
  p.push(f.x, 0, f.z, f.rotY);
  switch (variant) {
    case 'slats': {
      p.box(m.backing, W, H, 0.012, 0, y0, 0.008);
      const pitch = 0.065;
      const n = Math.floor(W / pitch);
      const start = -((n - 1) * pitch) / 2;
      for (let i = 0; i < n; i++) p.box(m.primary, 0.045, H, 0.02, start + i * pitch, y0, 0.024);
      break;
    }
    case 'slab':
    case 'tiles':
    case 'panels': {
      const [tw, th, depth, gap] =
        variant === 'slab' ? [1.2, 0.6, 0.03, 0.006] : variant === 'tiles' ? [0.6, 0.6, 0.024, 0.008] : [1.2, H, 0.05, 0.014];
      const cols = Math.max(1, Math.round(W / tw));
      const rows = Math.max(1, Math.round(H / th));
      const cw = W / cols;
      const ch = H / rows;
      p.box(m.backing, W, H, 0.006, 0, y0, 0.004);
      for (let r = 0; r < rows; r++) {
        const offset = variant === 'slab' && r % 2 === 1 ? cw / 2 : 0;
        for (let c = 0; c < cols + (offset ? 1 : 0); c++) {
          let lo = -W / 2 + c * cw - offset;
          let hi = lo + cw;
          lo = Math.max(lo, -W / 2);
          hi = Math.min(hi, W / 2);
          if (hi - lo < 0.05) continue;
          p.box(m.primary, hi - lo - gap, ch - gap, depth, (lo + hi) / 2, y0 + r * ch + gap / 2, depth / 2 + 0.006);
        }
      }
      break;
    }
    case 'solid':
      p.box(m.primary, W, H, 0.01, 0, y0, 0.006);
      break;
    default:
      p.box(m.primary, W, H, 0.012, 0, y0, 0.007);
  }
  p.pop();
}

// ------------------------------------------------------------------------------------------------

export interface ElementBuildInput {
  element: BimElement;
  option: DesignOption;
  layout: RoomLayout;
  lib: MaterialLibrary;
}

/** Build one BIM element into a fresh Parts collection. Returns the view direction used for framing. */
export function buildElement(p: Parts, { element, option, layout, lib }: ElementBuildInput): THREE.Vector3 {
  const g = element.geometry;
  const defaultDir = new THREE.Vector3(0.55, 0.95, 0.95).normalize();
  const screen = lib.context('screen');
  const frame = lib.context('chair-frame');
  switch (g.kind) {
    case 'floor': {
      const { x, z, w, d } = layout.room.bounds;
      p.floor(lib.option(option, 'primary'), w, d, x + w / 2, 0.002, z + d / 2);
      return new THREE.Vector3(0.45, 1.25, 0.8).normalize();
    }
    case 'wall-finish': {
      buildWalls(p, layout, lib.option(option, 'primary', { wall: true }), lib);
      return new THREE.Vector3(0.5, 0.75, 0.9).normalize();
    }
    case 'wall-panel': {
      const m = optionMats(lib, option, true);
      wallPanel(p, layout, g.wall, g.width, g.height, option, m);
      const f = wallFrame(layout, g.wall);
      const normal = new THREE.Vector3(Math.sin(f.rotY), 0, Math.cos(f.rotY));
      return normal.multiplyScalar(1).add(new THREE.Vector3(0.18, 0.42, 0)).normalize();
    }
    case 'furniture': {
      const m = optionMats(lib, option);
      const mesh = option.visual.variant === 'mesh';
      switch (g.item) {
        case 'reception-desk':
          if (layout.desk) receptionDesk(p, layout.desk, m, screen);
          break;
        case 'bench-desk':
          layout.clusters.forEach((c) => benchCluster(p, c, m, lib.context('chair'), screen));
          break;
        case 'task-chair':
          layout.seats.forEach((s) => taskChair(p, s, m.primary, m.accent, mesh));
          break;
        case 'meeting-table':
          layout.tables.forEach((t) => meetingTable(p, t, m, screen));
          break;
        case 'meeting-chair':
          layout.tableChairs.forEach((s) => meetingChair(p, s, m.primary, m.accent, mesh));
          break;
        case 'banquette':
          if (layout.banquette) banquette(p, layout.banquette, m);
          break;
        case 'cafe-table':
          layout.cafeTables.forEach((t) => cafeTable(p, t, m));
          break;
        case 'armchair':
          layout.armchairs.forEach((s) => armchair(p, s, m));
          break;
        case 'bar-stool':
          layout.stools.forEach((s) => barStool(p, s, m));
          break;
        case 'booth':
          layout.booths.forEach((b) => booth(p, b, m, frame, option.visual.variant === 'low'));
          break;
      }
      return defaultDir;
    }
    case 'light': {
      const m = optionMats(lib, option);
      lights(p, layout.lights, variantToLight(option, g.item), option, m, g.item === 'chandelier');
      return new THREE.Vector3(0.5, 0.35, 0.9).normalize();
    }
  }
}

/** Room context that is not a tracked BIM element (walls without a finish element, fixtures, plants). */
export function buildRoomContext(p: Parts, layout: RoomLayout, lib: MaterialLibrary, opts: { walls: boolean; floor: boolean; hasElement: (kind: string) => boolean }) {
  const { x, z, w, d } = layout.room.bounds;
  if (opts.floor) p.floor(lib.context('floor'), w, d, x + w / 2, 0.002, z + d / 2);
  if (opts.walls) buildWalls(p, layout, lib.context('wall'), lib);
  buildOpeningsContext(p, layout, lib);
  buildPartitions(p, layout, lib);

  const chair = lib.context('chair');
  const frame = lib.context('chair-frame');
  const screen = lib.context('screen');
  if (!opts.hasElement('task-chair')) layout.seats.forEach((s) => taskChair(p, s, chair, frame));
  if (!opts.hasElement('meeting-chair')) layout.tableChairs.forEach((s) => meetingChair(p, s, chair, frame));
  layout.cafeChairs.forEach((s) => contextChair(p, s, chair, frame));

  for (const s of layout.screens) {
    p.push(s.x, 0, s.z, s.rotY);
    p.box(screen, 1.65, 0.95, 0.04, 0, 0.95, 0.03);
    p.pop();
  }

  const wood = lib.context('dark-wood');
  const top = lib.context('worktop');
  for (const g of layout.loungeGroups) {
    p.box(lib.context('rug'), 3.3, 0.012, 3.0, g.x, 0.003, g.z);
    p.push(g.x, 0, g.z, 0);
    p.box(wood, 1.0, 0.04, 0.6, 0, 0.38, 0);
    p.box(frame, 0.9, 0.36, 0.5, 0, 0.02, 0);
    p.pop();
  }

  if (layout.counter) {
    const c = layout.counter;
    p.push(c.x, 0, c.z, c.rotY);
    p.box(wood, c.length, 1.0, c.depth, 0, 0, 0);
    p.box(top, c.length + 0.08, 0.04, c.depth + 0.12, 0, 1.0, 0.04);
    p.box(frame, c.length, 0.03, 0.03, 0, 0.22, c.depth / 2 + 0.16);
    p.pop();
  }
  if (layout.backBar) {
    const c = layout.backBar;
    p.push(c.x, 0, c.z, c.rotY);
    p.box(wood, c.length, 0.9, c.depth, 0, 0, 0);
    p.box(top, c.length, 0.03, c.depth, 0, 0.9, 0);
    for (const y of [1.4, 1.8]) p.box(wood, c.length, 0.03, 0.26, 0, y, -c.depth / 2 + 0.13);
    const bottles = ['#3d5a45', '#7a4a2a', '#c9c3b2', '#2f3f52'];
    for (let i = 0; i < 14; i++) {
      const bx = -c.length / 2 + 0.2 + i * ((c.length - 0.4) / 13);
      p.cyl(lib.solid(bottles[i % 4], 0.2, 0.1), 0.035, 0.035, 0.24, bx, i % 2 === 0 ? 1.43 : 1.83, -c.depth / 2 + 0.12, 10);
    }
    p.pop();
  }
  if (layout.kitchenette) {
    const c = layout.kitchenette;
    p.push(c.x, 0, c.z, c.rotY);
    p.box(lib.context('counter'), c.length, 0.88, c.depth, 0, 0, 0);
    p.box(top, c.length + 0.02, 0.04, c.depth + 0.02, 0, 0.88, 0);
    p.box(frame, 0.45, 0.01, 0.35, c.length * 0.2, 0.92, 0);
    p.pop();
  }

  const pot = lib.context('pot');
  const plant = lib.context('plant');
  for (const pl of layout.planters) {
    p.cyl(pot, 0.22, 0.18, 0.46, pl.x, 0, pl.z, 20);
    p.sphere(plant, 0.3, pl.x, 0.78, pl.z, { segments: 7 });
    p.sphere(plant, 0.24, pl.x + 0.1, 1.05, pl.z - 0.06, { segments: 7 });
    p.sphere(plant, 0.2, pl.x - 0.09, 1.22, pl.z + 0.05, { segments: 6 });
  }
}
