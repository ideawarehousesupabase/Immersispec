// Procedurally painted material textures (no external assets). Deterministic per kind + colour.
import * as THREE from 'three';
import type { TextureKind } from '../domain/types';

const SIZE = 512;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

function noise(ctx: CanvasRenderingContext2D, rand: () => number, strength: number) {
  const img = ctx.getImageData(0, 0, SIZE, SIZE);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * strength;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx: CanvasRenderingContext2D, rand: () => number, color: string, count: number, maxR: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const r = maxR * (0.3 + rand() * 0.7);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rand() > 0.5 ? shade(color, 0.06) : shade(color, -0.06);
    g.addColorStop(0, tone);
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    // draw wrapped so the tile repeats seamlessly
    for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) ctx.fillRect(x - r + ox, y - r + oy, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

function woodPlanks(ctx: CanvasRenderingContext2D, rand: () => number, color: string, planks: number, contrast: number, fine = false) {
  const h = SIZE / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * h;
    ctx.fillStyle = shade(color, (rand() - 0.5) * 0.08);
    ctx.fillRect(0, y0, SIZE, h);
    const lines = fine ? 38 : 26;
    for (let i = 0; i < lines; i++) {
      const y = y0 + rand() * h;
      ctx.strokeStyle = shade(color, -0.1 - rand() * 0.1 * contrast);
      ctx.globalAlpha = 0.12 + rand() * 0.18 * contrast;
      ctx.lineWidth = 0.6 + rand() * (fine ? 0.8 : 1.6);
      ctx.beginPath();
      ctx.moveTo(0, y);
      const amp = 1 + rand() * 3;
      for (let x = 0; x <= SIZE; x += 32) ctx.lineTo(x, y + Math.sin(x / (40 + rand() * 30) + i) * amp);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // plank seam + staggered butt joint
    ctx.fillStyle = shade(color, -0.22);
    ctx.fillRect(0, y0, SIZE, 1.5);
    const joint = (p % 2 === 0 ? 0.3 : 0.75) * SIZE + rand() * 40;
    ctx.fillRect(joint, y0, 1.5, h);
    if (!fine && rand() > 0.6) {
      ctx.fillStyle = shade(color, -0.18);
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(rand() * SIZE, y0 + h / 2, 6 + rand() * 4, 2 + rand() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}

type Painter = (ctx: CanvasRenderingContext2D, color: string, rand: () => number, variant?: string) => void;

const PAINTERS: Partial<Record<TextureKind, Painter>> = {
  oak(ctx, color, rand, variant) {
    if (variant === 'herringbone') {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, SIZE, SIZE);
      const w = 32;
      const l = 128;
      for (let row = -2; row < 10; row++) {
        for (let col = -2; col < 10; col++) {
          const x = col * w * 2;
          const y = row * l / 2 + col * w;
          for (const dir of [1, -1]) {
            ctx.save();
            ctx.translate(x + (dir === 1 ? 0 : w * 2), y);
            ctx.rotate((dir * Math.PI) / 4);
            ctx.fillStyle = shade(color, (rand() - 0.5) * 0.12);
            ctx.fillRect(0, 0, l, w);
            ctx.strokeStyle = shade(color, -0.25);
            ctx.lineWidth = 1.2;
            ctx.strokeRect(0, 0, l, w);
            ctx.restore();
          }
        }
      }
      noise(ctx, rand, 10);
      return;
    }
    woodPlanks(ctx, rand, color, 6, 1);
    noise(ctx, rand, 8);
  },
  walnut(ctx, color, rand) {
    woodPlanks(ctx, rand, color, 5, 1.3);
    noise(ctx, rand, 8);
  },
  ash(ctx, color, rand) {
    woodPlanks(ctx, rand, color, 6, 0.6, true);
    noise(ctx, rand, 6);
  },
  lvt(ctx, color, rand) {
    woodPlanks(ctx, rand, color, 7, 0.8);
    noise(ctx, rand, 5);
  },
  stone(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 70, 90, 0.5);
    noise(ctx, rand, 26);
    ctx.strokeStyle = shade(color, -0.12);
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let x = rand() * SIZE;
      let y = rand() * SIZE;
      ctx.moveTo(x, y);
      for (let s = 0; s < 8; s++) {
        x += (rand() - 0.5) * 60;
        y += rand() * 40;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  concrete(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 50, 120, 0.45);
    noise(ctx, rand, 18);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = shade(color, -0.2);
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(rand() * SIZE, rand() * SIZE, rand() * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  terrazzo(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    noise(ctx, rand, 10);
    const chips = ['#8d8b86', '#f5f3ee', '#5f5d59', '#b9a28a', '#c7c3bb', '#9c6b4f'];
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = chips[Math.floor(rand() * chips.length)];
      const x = rand() * SIZE;
      const y = rand() * SIZE;
      const r = 1.5 + rand() * (rand() > 0.9 ? 9 : 4);
      ctx.beginPath();
      const sides = 4 + Math.floor(rand() * 3);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + rand() * 0.6;
        const rr = r * (0.6 + rand() * 0.5);
        ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      ctx.fill();
    }
    // tile joints (600 mm tiles over a 1.2 m texture)
    ctx.fillStyle = shade(color, -0.14);
    ctx.fillRect(0, SIZE / 2, SIZE, 1.5);
    ctx.fillRect(SIZE / 2, 0, 1.5, SIZE);
    ctx.fillRect(0, 0, SIZE, 1.5);
    ctx.fillRect(0, 0, 1.5, SIZE);
  },
  porcelain(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 40, 140, 0.35);
    noise(ctx, rand, 8);
    ctx.fillStyle = shade(color, -0.12);
    for (const y of [0, SIZE / 2]) ctx.fillRect(0, y, SIZE, 1.5);
    ctx.fillRect(0, 0, 1.5, SIZE / 2);
    ctx.fillRect(SIZE / 2, SIZE / 2, 1.5, SIZE / 2);
  },
  marble(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 30, 160, 0.3);
    for (let v = 0; v < 9; v++) {
      ctx.strokeStyle = v % 3 === 0 ? '#9a958c' : '#bdb8ae';
      ctx.lineWidth = 0.6 + rand() * 2.2;
      ctx.globalAlpha = 0.35 + rand() * 0.4;
      ctx.beginPath();
      let x = rand() * SIZE;
      let y = -10;
      ctx.moveTo(x, y);
      while (y < SIZE + 10) {
        x += (rand() - 0.45) * 40;
        y += 12 + rand() * 30;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    noise(ctx, rand, 6);
  },
  carpet(ctx, color, rand) {
    const tiles = 4;
    const t = SIZE / tiles;
    for (let i = 0; i < tiles; i++)
      for (let j = 0; j < tiles; j++) {
        ctx.fillStyle = shade(color, (i + j) % 2 === 0 ? 0.015 : -0.015);
        ctx.fillRect(i * t, j * t, t, t);
      }
    noise(ctx, rand, 34);
    ctx.fillStyle = shade(color, -0.07);
    ctx.globalAlpha = 0.6;
    for (let i = 0; i <= tiles; i++) {
      ctx.fillRect(i * t, 0, 1, SIZE);
      ctx.fillRect(0, i * t, SIZE, 1);
    }
    ctx.globalAlpha = 1;
  },
  felt(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    noise(ctx, rand, 30);
  },
  fabric(ctx, color, rand, variant) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.globalAlpha = variant === 'mesh' ? 0.35 : 0.12;
    ctx.strokeStyle = shade(color, variant === 'mesh' ? 0.2 : -0.12);
    for (let i = 0; i < SIZE; i += variant === 'mesh' ? 6 : 3) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(SIZE, i);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    noise(ctx, rand, 16);
  },
  boucle(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 4200; i++) {
      ctx.strokeStyle = shade(color, rand() > 0.5 ? 0.06 : -0.09);
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(rand() * SIZE, rand() * SIZE, 1.5 + rand() * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  },
  ceramic(ctx, color, rand) {
    ctx.fillStyle = shade(color, -0.25);
    ctx.fillRect(0, 0, SIZE, SIZE);
    const tw = 128;
    const th = 32;
    for (let y = 0; y < SIZE; y += th)
      for (let x = 0; x < SIZE; x += tw) {
        ctx.fillStyle = shade(color, (rand() - 0.5) * 0.09);
        ctx.fillRect(x + 1.5, y + 1.5, tw - 3, th - 3);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x + 3, y + 3, tw - 6, 3);
      }
  },
  rattan(ctx, color, rand) {
    ctx.fillStyle = shade(color, -0.2);
    ctx.fillRect(0, 0, SIZE, SIZE);
    const s = 16;
    for (let y = 0; y < SIZE; y += s)
      for (let x = 0; x < SIZE; x += s) {
        const horiz = ((x + y) / s) % 2 === 0;
        ctx.fillStyle = shade(color, (rand() - 0.5) * 0.1);
        if (horiz) ctx.fillRect(x, y + 3, s, s - 6);
        else ctx.fillRect(x + 3, y, s - 6, s);
      }
    noise(ctx, rand, 10);
  },
  plaster(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 90, 110, 0.55);
    noise(ctx, rand, 8);
  },
  paint(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    noise(ctx, rand, 4);
  },
  velvet(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 40, 120, 0.4);
    noise(ctx, rand, 8);
  },
  leather(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    blotches(ctx, rand, color, 60, 50, 0.45);
    noise(ctx, rand, 12);
  },
  laminate(ctx, color, rand) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, SIZE, SIZE);
    noise(ctx, rand, 5);
  },
};

const canvasCache = new Map<string, HTMLCanvasElement>();
const textureCache = new Map<string, THREE.Texture>();

export function hasPainter(kind: TextureKind) {
  return !!PAINTERS[kind];
}

export function getTextureCanvas(kind: TextureKind, color: string, variant?: string): HTMLCanvasElement | null {
  const painter = PAINTERS[kind];
  if (!painter || typeof document === 'undefined') return null;
  const key = `${kind}|${color}|${variant ?? ''}`;
  let canvas = canvasCache.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    painter(ctx, color, mulberry32(hashSeed(key)), variant);
    canvasCache.set(key, canvas);
  }
  return canvas;
}

export function getTexture(kind: TextureKind, color: string, variant?: string): THREE.Texture | null {
  const key = `${kind}|${color}|${variant ?? ''}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = getTextureCanvas(kind, color, variant === 'herringbone' ? variant : undefined);
  if (!canvas) return null;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  textureCache.set(key, texture);
  return texture;
}

/** Real-world size (metres) one texture tile represents. */
export function textureWorldSize(kind: TextureKind): number {
  switch (kind) {
    case 'carpet':
      return 2;
    case 'terrazzo':
    case 'porcelain':
      return 1.2;
    case 'ceramic':
      return 1.2;
    case 'oak':
    case 'walnut':
    case 'ash':
    case 'lvt':
      return 1.3;
    case 'stone':
    case 'marble':
    case 'concrete':
    case 'plaster':
      return 2.4;
    case 'rattan':
      return 0.4;
    default:
      return 1;
  }
}

const dataUrlCache = new Map<string, string>();

/** Small data-URL swatch for option cards (2D canvas only, no WebGL). */
export function swatchDataUrl(kind: TextureKind, color: string, variant?: string): string | null {
  const key = `${kind}|${color}|${variant ?? ''}`;
  const cached = dataUrlCache.get(key);
  if (cached) return cached;
  const source = getTextureCanvas(kind, color, variant === 'herringbone' ? variant : undefined);
  if (!source) return null;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, 256, 256, 0, 0, 160, 160);
  const url = c.toDataURL('image/jpeg', 0.85);
  dataUrlCache.set(key, url);
  return url;
}
