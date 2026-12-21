// Per-scene material library. Materials are created lazily per design option and cached, so switching
// back to an option reuses its material. Textures come from the shared procedural texture cache.
import * as THREE from 'three';
import type { DesignOption, TextureKind } from '../domain/types';
import { getTexture, textureWorldSize } from './textures';

export type OptionPart = 'primary' | 'accent' | 'glow' | 'backing' | 'cable' | 'crystal';

export type ContextMaterial =
  | 'wall'
  | 'floor'
  | 'base'
  | 'skirting'
  | 'chair'
  | 'chair-frame'
  | 'counter'
  | 'worktop'
  | 'dark-wood'
  | 'plant'
  | 'pot'
  | 'mullion'
  | 'partition'
  | 'screen'
  | 'rug'
  | 'door-glass';

const ROUGHNESS: Partial<Record<TextureKind, number>> = {
  carpet: 0.97,
  felt: 1,
  fabric: 0.92,
  boucle: 1,
  velvet: 0.75,
  leather: 0.5,
  oak: 0.6,
  ash: 0.62,
  walnut: 0.55,
  lvt: 0.5,
  stone: 0.85,
  concrete: 0.7,
  terrazzo: 0.42,
  porcelain: 0.42,
  marble: 0.22,
  ceramic: 0.18,
  rattan: 0.85,
  plaster: 0.95,
  paint: 0.9,
  laminate: 0.55,
};

const WOOD_ACCENTS: Record<string, TextureKind> = {
  '#b98a58': 'oak',
  '#b48a5c': 'oak',
  '#c39c6d': 'oak',
  '#5d4030': 'walnut',
};

function isBrassLike(hex: string) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return hsl.h > 0.06 && hsl.h < 0.16 && hsl.s > 0.25 && hsl.l > 0.28 && hsl.l < 0.6;
}

export function isGlowVariant(option: DesignOption) {
  return option.visual.texture === 'glass' && ['globe', 'dome', 'chandelier'].includes(option.visual.variant ?? '');
}

export class MaterialLibrary {
  private cache = new Map<string, THREE.Material>();
  /** Shared clipping planes for wall-like materials (used by the cut-away view). */
  readonly wallClip: THREE.Plane[] = [new THREE.Plane(new THREE.Vector3(0, -1, 0), 100)];

  private remember<T extends THREE.Material>(key: string, make: () => T): T {
    const existing = this.cache.get(key);
    if (existing) return existing as T;
    const m = make();
    this.cache.set(key, m);
    return m;
  }

  private textured(kind: TextureKind, color: string, variant: string | undefined, roughness?: number, wall = false) {
    const map = getTexture(kind, color, variant);
    const mat = new THREE.MeshStandardMaterial({
      color: map ? '#ffffff' : color,
      map: map ?? undefined,
      roughness: roughness ?? ROUGHNESS[kind] ?? 0.7,
      metalness: 0,
    });
    mat.userData.tile = map ? textureWorldSize(kind) : 0;
    if (wall) mat.clippingPlanes = this.wallClip;
    return mat;
  }

  option(option: DesignOption, part: OptionPart = 'primary', opts: { wall?: boolean } = {}): THREE.Material {
    const key = `${option.id}|${part}|${opts.wall ? 'w' : ''}`;
    return this.remember(key, () => {
      const m = this.createOptionMaterial(option, part, opts);
      if (part === 'primary' && option.visual.variant === 'dome') m.side = THREE.DoubleSide;
      return m;
    });
  }

  /** Plain shared colour material (context objects only). */
  solid(color: string, roughness = 0.5, metalness = 0): THREE.Material {
    return this.remember(`solid|${color}|${roughness}|${metalness}`, () => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      m.userData.shared = true;
      return m;
    });
  }

  private createOptionMaterial(option: DesignOption, part: OptionPart, opts: { wall?: boolean }): THREE.Material {
    const v = option.visual;
      switch (part) {
        case 'primary': {
          if (v.texture === 'metal') {
            const m = new THREE.MeshStandardMaterial({ color: v.color, metalness: v.metalness ?? 0.6, roughness: v.roughness ?? 0.32 });
            if (opts.wall) m.clippingPlanes = this.wallClip;
            return m;
          }
          if (v.texture === 'glass') {
            if (isGlowVariant(option) && v.variant !== 'chandelier') {
              const lum = new THREE.Color(v.color).getHSL({ h: 0, s: 0, l: 0 }).l;
              const m = new THREE.MeshStandardMaterial({
                color: v.color,
                emissive: v.color,
                emissiveIntensity: lum > 0.7 ? 0.95 : 0.35,
                roughness: 0.25,
              });
              m.userData.glow = true;
              return m;
            }
            if (v.variant === 'chandelier') {
              const m = new THREE.MeshStandardMaterial({
                color: v.color,
                emissive: '#fff3dc',
                emissiveIntensity: 0.55,
                roughness: 0.05,
                metalness: 0.3,
                transparent: true,
                opacity: 0.8,
              });
              m.userData.glow = true;
              return m;
            }
            // back-painted / solid glass sheet: opaque and glossy
            const m = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.06, metalness: 0.15 });
            if (opts.wall) m.clippingPlanes = this.wallClip;
            return m;
          }
          return this.textured(v.texture, v.color, v.variant, v.roughness, opts.wall);
        }
        case 'accent': {
          const accent = v.accent ?? '#2b2e33';
          const wood = WOOD_ACCENTS[accent.toLowerCase()];
          if (wood) return this.textured(wood, accent, undefined, undefined, opts.wall);
          if (isBrassLike(accent)) return new THREE.MeshStandardMaterial({ color: accent, metalness: 0.85, roughness: 0.3 });
          const light = new THREE.Color(accent).getHSL({ h: 0, s: 0, l: 0 }).l > 0.7;
          return new THREE.MeshStandardMaterial({ color: accent, metalness: light ? 0.05 : 0.35, roughness: light ? 0.45 : 0.5 });
        }
        case 'glow': {
          const m = new THREE.MeshStandardMaterial({ color: '#fff6e6', emissive: '#fff1d6', emissiveIntensity: 1.3, roughness: 0.4 });
          m.userData.glow = true;
          return m;
        }
        case 'crystal': {
          const m = new THREE.MeshStandardMaterial({ color: v.accent ?? '#c9ccd0', metalness: 0.9, roughness: 0.2 });
          return m;
        }
        case 'backing': {
          const m = new THREE.MeshStandardMaterial({ color: '#1f2124', roughness: 1 });
          if (opts.wall) m.clippingPlanes = this.wallClip;
          return m;
        }
        case 'cable':
        default:
          return new THREE.MeshStandardMaterial({ color: '#1e2023', roughness: 0.6, metalness: 0.2 });
      }
  }

  context(name: ContextMaterial): THREE.Material {
    return this.remember(`ctx|${name}`, () => {
      const m = this.createContextMaterial(name);
      m.userData.shared = true;
      if (name === 'partition' || name === 'mullion' || name === 'door-glass') m.clippingPlanes = this.wallClip;
      return m;
    });
  }

  private createContextMaterial(name: ContextMaterial): THREE.Material {
      switch (name) {
        case 'wall':
          return this.textured('paint', '#ebe8e2', undefined, 0.92, true);
        case 'floor':
          return this.textured('laminate', '#cfcbc3', undefined, 0.6);
        case 'base':
          return new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.9 });
        case 'skirting': {
          const m = new THREE.MeshStandardMaterial({ color: '#3b4048', roughness: 0.6 });
          m.clippingPlanes = this.wallClip;
          return m;
        }
        case 'chair':
          return this.textured('fabric', '#7f868c', undefined, 0.95);
        case 'chair-frame':
          return new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.5, metalness: 0.4 });
        case 'counter':
          return new THREE.MeshStandardMaterial({ color: '#f0eee9', roughness: 0.5 });
        case 'worktop':
          return this.textured('terrazzo', '#e7e3dc', undefined, 0.35);
        case 'dark-wood':
          return this.textured('walnut', '#4a3426', undefined, 0.55);
        case 'plant':
          return new THREE.MeshStandardMaterial({ color: '#4c7a55', roughness: 0.85, flatShading: true });
        case 'pot':
          return new THREE.MeshStandardMaterial({ color: '#d6cfc4', roughness: 0.8 });
        case 'mullion':
          return new THREE.MeshStandardMaterial({ color: '#2b2e33', roughness: 0.45, metalness: 0.5 });
        case 'partition': {
          const m = new THREE.MeshStandardMaterial({
            color: '#cfe4e8',
            roughness: 0.05,
            metalness: 0.1,
            transparent: true,
            opacity: 0.2,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          return m;
        }
        case 'door-glass':
          return new THREE.MeshStandardMaterial({
            color: '#bcd6db',
            roughness: 0.05,
            transparent: true,
            opacity: 0.3,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
        case 'screen':
          return new THREE.MeshStandardMaterial({ color: '#15171a', roughness: 0.25, metalness: 0.3 });
        case 'rug':
          return this.textured('carpet', '#b7ab96', undefined, 1);
      }
  }

  setCutaway(height: number | null) {
    this.wallClip[0].constant = height ?? 100;
  }

  dispose() {
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
  }
}
