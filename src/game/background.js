// Painted backdrops: dithered sky, planet, ridges, far islands and flora.
import { makeRng, noise2 } from './rng.js';
import { makeCanvas } from './sprites.js';

export const THEMES = {
  aurora: {
    name: 'Aurora Dusk',
    sky: ['#0d0630', '#1d0f52', '#3a1772', '#6b2388', '#a8358c', '#e2567f'],
    ribbon: ['#35f0c0', '#4fb6ff'],
    planet: ['#5a1f7a', '#b0408f', '#ff7a9a', '#ffc19a'],
    ridges: ['#5b2474', '#3b1a63', '#221049'],
    flora: ['#19b9a0', '#62ffd2', '#ff5fb0', '#ffd34d'],
    mote: '#a8fff0',
  },
  lagoon: {
    name: 'Sky Lagoon',
    sky: ['#041b4d', '#07357a', '#0a5c9c', '#1189ad', '#35b9b0', '#8ee6b4'],
    ribbon: ['#c9fff0', '#7ad8ff'],
    planet: ['#0d6a86', '#2bb6a8', '#a7f0b0', '#fff4c2'],
    ridges: ['#12708a', '#0c4f72', '#08305a'],
    flora: ['#ff7a59', '#ffc15e', '#ff4f9a', '#7dffb2'],
    mote: '#fff6c2',
  },
  ember: {
    name: 'Ember Jungle',
    sky: ['#160a38', '#3a0f4f', '#6e1454', '#b02a4c', '#e8603f', '#ffb04a'],
    ribbon: ['#ffd36b', '#ff6fae'],
    planet: ['#9c2b4d', '#ee5d45', '#ffae45', '#fff0a8'],
    ridges: ['#7a1f55', '#4d1248', '#28093a'],
    flora: ['#ff9f1c', '#ffe45e', '#2ee6a6', '#ff5d8f'],
    mote: '#ffd98a',
  },
};

export function paintBackground(W, H, themeKey, seed) {
  const t = THEMES[themeKey];
  const rng = makeRng(seed ^ 0xbac);
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const px = (x, y, color, w = 1, h = 1) => {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const u = H / 340;

  // sky bands with dithered seams
  const bands = t.sky.length;
  for (let y = 0; y < H; y++) {
    const f = (y / H) * (bands - 1);
    const i = Math.min(bands - 2, Math.floor(f));
    const k = f - i;
    for (let x = 0; x < W; x++) {
      const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y % 4) * 4 + (x % 4)] / 16;
      px(x, y, t.sky[k > bayer ? i + 1 : i]);
    }
  }

  // stars
  for (let i = 0; i < (W * H) / 700; i++) {
    const x = rng.int(0, W - 1);
    const y = Math.floor(rng() * rng() * H);
    g.globalAlpha = rng.range(0.25, 0.9);
    px(x, y, '#ffffff');
    if (rng() > 0.97) {
      px(x - 1, y, '#ffffff', 3, 1);
      px(x, y - 1, '#ffffff', 1, 3);
    }
  }

  // aurora ribbons
  t.ribbon.forEach((color, r) => {
    const base = H * (0.14 + r * 0.13);
    for (let x = 0; x < W; x++) {
      const y = base + Math.sin(x / (38 * u) + r * 2) * 14 * u + noise2(x / 45, r, seed) * 30 * u;
      const len = (8 + noise2(x / 7, r + 5, seed) * 30) * u;
      for (let k = 0; k < len; k++) {
        if ((x + k) % 2 && k > 2) continue;
        g.globalAlpha = 0.3 * (1 - k / len);
        px(x, y - k, color);
      }
    }
  });
  g.globalAlpha = 1;

  // ringed planet
  const cx = W * rng.range(0.25, 0.75);
  const cy = H * rng.range(0.16, 0.3);
  const R = H * rng.range(0.09, 0.13);
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      if (x * x + y * y > R * R) continue;
      let s = 1.6 - (x + y) / R + Math.sin((y + x * 0.25) / (3 * u)) * 0.35;
      s += ((Math.round(x + y) & 1) * 0.4) - 0.2;
      g.globalAlpha = 0.85;
      px(cx + x, cy + y, t.planet[Math.max(0, Math.min(3, Math.round(s)))]);
    }
  }
  for (let a = 0; a < Math.PI * 2; a += 0.004) {
    for (let k = 0; k < 3; k++) {
      const rr = R * (1.45 + k * 0.1);
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr * 0.26 + x * 0.14;
      if (Math.sin(a) < 0 && Math.hypot(x, y) < R) continue;
      g.globalAlpha = 0.55;
      px(cx + x, cy + y, t.planet[3 - k]);
    }
  }
  g.globalAlpha = 1;

  // layered ridges with lit crests
  t.ridges.forEach((color, layer) => {
    for (let x = 0; x < W; x++) {
      const n = noise2(x / (60 * u - layer * 12 * u), layer * 9, seed) * 0.75 +
        noise2(x / (14 * u), layer * 9 + 1, seed) * 0.25;
      const top = Math.round(H * (0.66 + layer * 0.1) - n * H * 0.2);
      px(x, top, color, 1, H - top);
      g.globalAlpha = 0.35;
      px(x, top, t.sky[5], 1, 2);
      if ((x + top) % 3 === 0) px(x, top + 3, t.sky[4], 1, 1);
      g.globalAlpha = 1;
    }
  });

  // foreground plants and mushrooms along the floor
  for (let x = 0; x < W; x += rng.int(2, 6)) {
    const h = rng.range(3, 16) * u;
    const lean = rng.range(-4, 4) * u;
    for (let k = 0; k < h; k++) {
      px(x + (lean * k * k) / (h * h), H - k, k > h * 0.55 ? t.flora[0] : t.ridges[2]);
    }
    const roll = rng();
    if (roll > 0.86) {
      const color = t.flora[rng.int(1, 3)];
      px(x + lean - 2, H - h - 1, color, 5, 2);
      px(x + lean - 1, H - h - 2, color, 3, 1);
      px(x + lean - 1, H - h - 1, '#ffffff');
    }
  }
  return c;
}
