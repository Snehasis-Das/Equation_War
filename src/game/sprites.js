// All character and effect art is generated here, pixel by pixel.
import { noise2 } from './rng.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export const PALETTES = {
  player: {
    dark: '#0b4a6e', mid: '#118ab2', light: '#22d3c5', shine: '#b8fff0',
    trim: '#ffd84d', glass: '#fff6a8', flame: ['#ffffff', '#8ffcff', '#2ab7ff'],
    trail: ['#ffffff', '#7dfff0', '#19c9ff', '#2b5cff'],
  },
  rival: {
    dark: '#6e0f4a', mid: '#c01f6b', light: '#ff5f8f', shine: '#ffd0da',
    trim: '#ffb02e', glass: '#b8ff6a', flame: ['#fff7d0', '#ffb02e', '#ff4d6d'],
    trail: ['#fff7e0', '#ffc247', '#ff5f6d', '#c0209a'],
  },
};

const OUT = '#14062b';

// 34×26 hover tank built from simple shapes, then shaded and outlined.
export function buildTank(p) {
  const W = 34;
  const H = 26;
  const fill = new Array(W * H).fill(null);
  const set = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < W && y < H) fill[y * W + x] = c;
  };
  const shape = (test, color) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (test(x + 0.5, y + 0.5)) set(x, y, typeof color === 'function' ? color(x, y) : color);
      }
    }
  };
  const ell = (cx, cy, rx, ry) => (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  const box = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

  // antenna with beacon
  shape(box(8, 1, 9, 9), p.shine);
  shape(ell(8.5, 2, 2, 2), p.trim);
  // dome
  shape(
    (x, y) => y <= 14 && ell(17, 14, 9, 8.5)(x, y),
    (x, y) => (x + y < 24 ? p.shine : x + y < 29 ? p.light : x > 21 ? p.dark : p.mid)
  );
  // visor
  shape(ell(17, 11, 5.5, 2.8), p.glass);
  shape(box(14, 9, 16, 10), '#ffffff');
  shape(box(19, 10, 20, 13), OUT);
  shape(box(14, 11, 15, 13), OUT);
  // hull
  shape(
    (x, y) => y >= 14 && y <= 20 && Math.abs(x - 17) <= 15 - Math.abs(y - 16) * 0.9,
    (x, y) => (y === 14 ? p.shine : y < 17 ? p.light : y < 19 ? p.mid : p.dark)
  );
  shape(box(3, 16, 31, 17), p.trim);
  for (const x of [6, 11, 16, 21, 26]) shape(box(x, 16, x + 2, 17), p.dark);
  // thruster pods
  for (const cx of [7.5, 26.5]) {
    shape(box(cx - 3.5, 20, cx + 3.5, 23), p.dark);
    shape(box(cx - 2.5, 20, cx + 2.5, 21), p.mid);
    shape(box(cx - 2.5, 23, cx + 2.5, 24), p.trim);
  }
  shape(box(13, 21, 21, 22), p.mid);

  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? fill[y * W + x] : null);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let color = at(x, y);
      if (!color && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) color = OUT;
      if (color) {
        g.fillStyle = color;
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

// Animated comet head (nose points to +x).
export function buildComet(colors, frames = 6) {
  const W = 34;
  const H = 21;
  const out = [];
  for (let f = 0; f < frames; f++) {
    const c = makeCanvas(W, H);
    const g = c.getContext('2d');
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const dx = x - 23;
        const dy = y - 10;
        const n = noise2((x + f * 4) / 3.2, y / 2.6, 7);
        let d;
        if (dx >= 0) d = Math.hypot(dx, dy) / 8;
        else {
          const taper = 8 * (1 + dx / 24);
          d = taper > 0.5 ? Math.abs(dy) / taper : 9;
          d += (-dx / 24) * 0.35;
        }
        d += (n - 0.5) * (dx < 0 ? 0.9 : 0.25);
        let color = null;
        if (d < 0.36) color = colors[0];
        else if (d < 0.6) color = colors[1];
        else if (d < 0.86) color = colors[2];
        else if (d < 1.05 && (x + y + f) % 2 === 0) color = colors[3];
        if (color) {
          g.fillStyle = color;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
    out.push(c);
  }
  return out;
}

// Soft glow with stepped bands, for additive blending.
export function buildGlow(color, radius = 24) {
  const c = makeCanvas(radius * 2, radius * 2);
  const g = c.getContext('2d');
  g.fillStyle = color;
  for (let y = 0; y < radius * 2; y++) {
    for (let x = 0; x < radius * 2; x++) {
      const d = Math.hypot(x - radius + 0.5, y - radius + 0.5) / radius;
      if (d >= 1) continue;
      let a = Math.floor((1 - d) * 6) / 6;
      if ((x + y) % 2 === 0) a += 0.04;
      g.globalAlpha = a * a * 0.8;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}
