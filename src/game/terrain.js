// Destructible obstacles, painted pixel by pixel. A pixel is solid exactly when
// it is visible, so what you see is what your curve collides with.
import { makeRng, noise2, hexToRgb } from './rng.js';

// toughness scales the crater radius (higher = breaks more easily)
export const MATERIALS = [
  null,
  { name: 'Sky Isle', tough: 1.0, ramp: ['#2a1a4a', '#5a2d6e', '#8e4585', '#c2648f', '#ee9a8c'] },
  { name: 'Prism Crystal', tough: 1.3, ramp: ['#0b2a6f', '#1565c0', '#18a8d8', '#5ff0e8', '#e6fffb'] },
  { name: 'Rune Stone', tough: 0.85, ramp: ['#14233f', '#27476b', '#3d6f8f', '#6aa3ad', '#b5dccd'] },
  { name: 'Brass Gear', tough: 0.65, ramp: ['#3d1308', '#8a3b12', '#d9781e', '#ffb82e', '#fff0a0'] },
  { name: 'Glow Shroom', tough: 1.15, ramp: ['#3b0a45', '#8e1466', '#e0307a', '#ff6f91', '#ffd3c4'] },
  { name: 'Jelly Block', tough: 1.15, ramp: ['#0a4a3a', '#10875a', '#27c46b', '#86f07a', '#eaffc0'] },
];

const OUTLINE = [18, 8, 40];

export class Terrain {
  constructor(W, H, seed) {
    this.W = W;
    this.H = H;
    this.mat = new Uint8Array(W * H); // 0 = empty
    this.rng = makeRng(seed ^ 0x5eed);
    this.seed = seed;
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.image = this.ctx.createImageData(W, H);
    this.pieces = [];
  }

  isSolid = (ax, ay) => {
    const x = Math.round(ax);
    const y = Math.round(ay);
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return false;
    return this.mat[y * this.W + x] !== 0;
  };

  setPixel(x, y, rgb, alpha = 255) {
    const i = (y * this.W + x) * 4;
    const d = this.image.data;
    d[i] = rgb[0];
    d[i + 1] = rgb[1];
    d[i + 2] = rgb[2];
    d[i + 3] = alpha;
  }

  flush() {
    this.ctx.putImageData(this.image, 0, 0);
  }

  // Add an obstacle centred on (cx, cy) with half extents (rx, ry).
  add(type, cx, cy, rx, ry) {
    cx = Math.round(cx);
    cy = Math.round(cy);
    rx = Math.max(6, Math.round(rx));
    ry = Math.max(6, Math.round(ry));
    const pad = 16;
    const x0 = Math.max(0, cx - rx - pad);
    const x1 = Math.min(this.W - 1, cx + rx + pad);
    const y0 = Math.max(0, cy - ry - pad);
    const y1 = Math.min(this.H - 1, cy + ry + pad);
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const mask = new Uint8Array(bw * bh);
    const seed = this.rng.int(1, 99999);
    const inShape = SHAPES[type];

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / rx;
        const v = (y - cy) / ry;
        if (inShape(u, v, x, y, seed)) mask[(y - y0) * bw + (x - x0)] = 1;
      }
    }

    const at = (x, y) =>
      x >= x0 && x <= x1 && y >= y0 && y <= y1 && mask[(y - y0) * bw + (x - x0)] === 1;
    const ramp = MATERIALS[type].ramp.map(hexToRgb);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (!at(x, y)) continue;
        const u = (x - cx) / rx;
        const v = (y - cy) / ry;
        const edge = !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1);
        let color;
        if (edge) color = OUTLINE;
        else {
          // light from the upper left, with ordered dithering between tones
          let shade = 2.1 - u * 0.7 - v * 1.3;
          if (!at(x, y - 3) || !at(x - 3, y)) shade += 1.1;
          if (!at(x, y + 3) || !at(x + 3, y)) shade -= 1.1;
          shade += (noise2(x / 5, y / 5, seed) - 0.5) * 1.5;
          shade += ((x & 1) ^ (y & 1)) * 0.35 - 0.17;
          color = ramp[Math.max(0, Math.min(4, Math.round(shade)))];
          color = DETAILS[type](color, { x, y, u, v, ramp, seed, at, rx, ry });
        }
        this.mat[y * this.W + x] = type;
        this.setPixel(x, y, color);
      }
    }
    this.pieces.push({ type, cx, cy, rx, ry });
  }

  // Blow a ragged hole. Returns coloured debris for particles.
  carve(ix, iy, radius) {
    const debris = [];
    const seed = this.rng.int(1, 9999);
    const reach = Math.ceil(radius * 1.45) + 4;
    const d = this.image.data;
    const cx = Math.round(ix);
    const cy = Math.round(iy);
    for (let y = Math.max(0, cy - reach); y <= Math.min(this.H - 1, cy + reach); y++) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(this.W - 1, cx + reach); x++) {
        const idx = y * this.W + x;
        const m = this.mat[idx];
        if (!m) continue;
        const dist = Math.hypot(x - ix, y - iy);
        const ang = Math.atan2(y - iy, x - ix);
        const jag = 0.86 + 0.28 * noise2(ang * 4 + 20, dist / 9, seed);
        const r = radius * MATERIALS[m].tough * jag;
        const o = idx * 4;
        if (dist <= r) {
          if (this.rng() < 0.14) debris.push({ x, y, color: `rgb(${d[o]},${d[o + 1]},${d[o + 2]})` });
          this.mat[idx] = 0;
          d[o + 3] = 0;
        } else if (dist <= r + 1.2) {
          this.setPixel(x, y, [255, 196, 84]); // glowing rim
        } else if (dist <= r + 3.5) {
          d[o] = d[o] * 0.45 + 30;
          d[o + 1] = d[o + 1] * 0.35;
          d[o + 2] = d[o + 2] * 0.45 + 15;
        }
      }
    }
    this.flush();
    return debris;
  }
}

// Shape tests in normalised coordinates (u, v ∈ about [-1, 1]).
const SHAPES = {
  1(u, v, x, y, s) {
    // floating island: flat grassy top, ragged tapering underside
    const wob = (noise2(x / 6, y / 6, s) - 0.5) * 0.28;
    if (v < -0.62) {
      const tuft = noise2(x / 2, 0, s) * 0.22;
      return v > -0.78 - tuft && Math.abs(u) < 0.96 + wob;
    }
    const taper = 1 - Math.pow((v + 0.62) / 1.62, 1.5);
    const spikes = noise2(x / 7, 3, s) * 0.3;
    return v <= 1 && Math.abs(u) + wob < taper + spikes * (v > 0 ? 1 : 0.3);
  },
  2(u, v, x, y, s) {
    // cluster of pointed shards
    const shard = (cu, w, top, lean) => {
      const uu = u - cu - lean * v;
      if (v > 1 || v < top) return false;
      const tip = Math.min(1, (v - top) / 0.5);
      const base = Math.min(1, (1 - v) / 0.35 + 0.35);
      return Math.abs(uu) < w * tip * base;
    };
    const k = (s % 7) / 40;
    return shard(0, 0.42, -1, k) || shard(-0.52, 0.3, -0.5 - k, 0.18) ||
      shard(0.52, 0.32, -0.68 + k, -0.16);
  },
  3(u, v, x, y, s) {
    // weathered monolith with chipped corners
    const wob = (noise2(x / 5, y / 5, s) - 0.5) * 0.18;
    const cap = Math.abs(v) > 0.82 ? 1 : 0.82;
    return Math.abs(u) + wob < cap && Math.abs(v) + wob < 1 &&
      Math.pow(Math.abs(u), 6) + Math.pow(Math.abs(v), 8) < 1.05;
  },
  4(u, v) {
    // cog wheel
    const r = Math.hypot(u, v);
    const a = Math.atan2(v, u);
    const tooth = Math.cos(a * 10) > 0.15 ? 1 : 0.8;
    return r < tooth && r > 0.2;
  },
  5(u, v, x, y, s) {
    // mushroom: domed cap over a curved stem
    const cap = v < 0.05 && (u * u) / 1 + Math.pow((v - 0.05) / 1.02, 2) < 1;
    const stem = v >= 0.05 && v < 1 &&
      Math.abs(u - Math.sin(v * 2.4 + s) * 0.08) < 0.27 + Math.max(0, v - 0.7) * 0.7;
    return cap || stem;
  },
  6(u, v, x, y) {
    // soft rounded block
    const wob = Math.sin(y * 0.35) * 0.02 + Math.sin(x * 0.3) * 0.02;
    return Math.pow(Math.abs(u), 4) + Math.pow(Math.abs(v), 4) < 1 + wob;
  },
};

const ACCENT = {
  grass: ['#0f7a63', '#19b37a', '#52e08a', '#c8ff8e'].map(hexToRgb),
  rune: hexToRgb('#62fff0'),
  runeDim: hexToRgb('#1fb8b8'),
  white: hexToRgb('#fffdf2'),
  pink: hexToRgb('#ff77c8'),
  cream: ['#b98a7a', '#e8c3a4', '#fff0d2'].map(hexToRgb),
  vine: hexToRgb('#2fd39a'),
  flower: hexToRgb('#ffe066'),
};

// Per-material surface decoration.
const DETAILS = {
  1(color, { x, y, v, seed, at }) {
    if (v < -0.5 + noise2(x / 3, 1, seed) * 0.28) {
      if (noise2(x, y, seed + 3) > 0.94) return ACCENT.flower;
      let tone = !at(x, y - 3) ? 3 : !at(x, y - 6) ? 2 : 1;
      if ((x + y * 3) % 7 === 0) tone = Math.max(0, tone - 1);
      return ACCENT.grass[tone];
    }
    if (noise2(x / 2, 7, seed) > 0.82 && v < -0.45 + noise2(x / 3, 9, seed) * 0.6) return ACCENT.vine;
    if (Math.abs(((y + Math.round(noise2(x / 9, 0, seed) * 6)) % 9)) === 0) {
      return [color[0] * 0.65, color[1] * 0.65, color[2] * 0.75];
    }
    return color;
  },
  2(color, { x, y, u, ramp, seed }) {
    const facet = ((x * 2 + y + seed) % 23 + 23) % 23;
    if (facet < 2) return ramp[3];
    if (facet === 12) return ramp[1];
    if (noise2(x, y, seed) > 0.975) return ACCENT.white;
    if (u > 0.3 && noise2(x / 7, y / 7, seed) > 0.62) return ACCENT.pink;
    return color;
  },
  3(color, { x, y, u, v, ramp }) {
    if (Math.abs(Math.abs(v) - 0.7) < 0.05) return ramp[1];
    if (Math.abs(u) < 0.42 && Math.abs(v) < 0.6) {
      const gx = Math.floor((x + 1000) / 3);
      const gy = Math.floor((y + 1000) / 3);
      if (noise2(gx, gy, 77) > 0.66) return (x + y) % 3 ? ACCENT.rune : ACCENT.runeDim;
    }
    return color;
  },
  4(color, { u, v, ramp, x, y }) {
    const r = Math.hypot(u, v);
    if (r < 0.32) return ramp[4];
    if (Math.abs(r - 0.62) < 0.05) return ramp[1];
    if (r > 0.38 && r < 0.56) {
      const a = Math.atan2(v, u);
      if (Math.cos(a * 6) > 0.82) return ACCENT.rune;
    }
    if ((x * 7 + y * 13) % 97 === 0) return ramp[4];
    return color;
  },
  5(color, { x, y, v, seed }) {
    if (v >= 0.05) return ACCENT.cream[(x + Math.floor(y / 4)) % 5 === 0 ? 0 : x % 3 === 0 ? 2 : 1];
    if (v > -0.1) return (x % 3 === 0 ? ACCENT.cream[0] : ACCENT.cream[1]);
    if (noise2(x / 4.5, y / 4.5, seed + 9) > 0.72) return ACCENT.white;
    return color;
  },
  6(color, { x, y, u, v, ramp, seed }) {
    if (u < -0.45 && u > -0.72 && v < -0.35 && v > -0.72) return ACCENT.white;
    if (noise2(x / 4, y / 4, seed + 5) > 0.78) return ramp[3];
    if (noise2(x, y, seed) > 0.97) return ramp[4];
    return color;
  },
};
