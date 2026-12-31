// Random arena: two tanks on opposite sides, obstacles strictly between them.
import { DIFFICULTIES } from './config.js';
import { makeRng } from './rng.js';
import { Terrain } from './terrain.js';

// Art-pixel size of the arena for a given on-screen size.
export function makeGeometry(cssW, cssH, units) {
  const scale = Math.max(2, Math.min(4, Math.round(cssH / 340)));
  const W = Math.max(240, Math.round(cssW / scale));
  const H = Math.max(150, Math.round(cssH / scale));
  // "grid": the arena is 24 units tall. "pixels": 1 unit = 1 screen pixel.
  const ppu = units === 'pixels' ? 1 / scale : H / 24;
  return { W, H, ppu, scale, units };
}

export function createLevel(g, difficulty, seed) {
  const cfg = DIFFICULTIES[difficulty];
  const rng = makeRng(seed);
  const tankR = Math.max(7, g.H * 0.036);

  // Snap to "exact" coordinates: tenths of a unit, or whole pixels.
  const snap = (v) => (g.units === 'pixels' ? Math.round(v) : Math.round(v * 10) / 10);
  const makeTank = (side) => {
    const x = snap(((side * g.W) * rng.range(0.34, 0.43)) / g.ppu);
    const y = snap((g.H * rng.range(-0.3, 0.3)) / g.ppu);
    return { x, y, ax: g.W / 2 + x * g.ppu, ay: g.H / 2 - y * g.ppu, r: tankR };
  };
  const player = makeTank(-1);
  const rival = makeTank(1);

  const terrain = new Terrain(g.W, g.H, seed);
  const bandL = player.ax + tankR * 4;
  const bandR = rival.ax - tankR * 4;
  const placed = [];

  const pickType = () =>
    rng() < cfg.steel ? 4 : rng.pick([1, 1, 2, 3, 5, 6]);

  const sizeFor = (type) => {
    const u = g.H * cfg.sizeScale;
    switch (type) {
      case 1: return [u * rng.range(0.1, 0.16), u * rng.range(0.075, 0.11)];
      case 2: return [u * rng.range(0.07, 0.1), u * rng.range(0.11, 0.17)];
      case 3: return [u * rng.range(0.045, 0.065), u * rng.range(0.12, 0.2)];
      case 4: { const r = u * rng.range(0.075, 0.115); return [r, r]; }
      case 5: return [u * rng.range(0.075, 0.11), u * rng.range(0.1, 0.15)];
      default: return [u * rng.range(0.055, 0.09), u * rng.range(0.055, 0.1)];
    }
  };

  const place = (type, cx, cy, rx, ry) => {
    rx = Math.min(rx, (bandR - bandL) / 4);
    cx = Math.min(bandR - rx, Math.max(bandL + rx, cx));
    cy = Math.min(g.H - ry - 2, Math.max(ry + 2, cy));
    terrain.add(type, cx, cy, rx, ry);
    placed.push({ cx, cy, rx, ry });
  };

  // The first obstacle always blocks the straight line between the tanks.
  {
    const type = rng.pick([1, 3, 2]);
    const [rx, ry] = sizeFor(type);
    const t = rng.range(0.4, 0.6);
    place(type, player.ax + (rival.ax - player.ax) * t, player.ay + (rival.ay - player.ay) * t, rx, ry * 1.25);
  }

  for (let tries = 0; placed.length < cfg.obstacles && tries < 600; tries++) {
    const type = pickType();
    const [rx, ry] = sizeFor(type);
    const cx = rng.range(bandL + rx, bandR - rx);
    const cy = rng.range(ry + 6, g.H - ry - 6);
    const gap = tries < 400 ? 8 : 0;
    const clash = placed.some(
      (p) => Math.abs(p.cx - cx) < p.rx + rx + gap && Math.abs(p.cy - cy) < p.ry + ry + gap
    );
    if (!clash) place(type, cx, cy, rx, ry);
  }
  terrain.flush();

  return { player, rival, terrain, seed };
}
