// The computer opponent. It writes real equations as text, compiles them with
// the same parser you use and flies them through the same physics.
import { compile } from '../math/parser.js';
import { traceCurve, halfH } from './trace.js';

const num = (v) => {
  const s = String(Number(v.toPrecision(4)));
  return s.includes('e') ? v.toFixed(8) : s;
};
const shifted = (a) => (a === 0 ? 'x' : a > 0 ? `(x - ${num(a)})` : `(x + ${num(-a)})`);
const plus = (v, body = '') =>
  Math.abs(v) < 1e-7 ? '' : ` ${v < 0 ? '-' : '+'} ${num(Math.abs(v))}${body}`;

// Every family passes through the rival (a) and the aim point (b).
function writeEquation(family, a, b, bulge, waves) {
  const d = b.x - a.x;
  const m = (b.y - a.y) / d;
  const line = `${num(a.y)}${plus(m, `*${shifted(a.x)}`)}`;
  const s = `(${shifted(a.x)}/${num(d)})`; // 0 at the rival, 1 at the target

  switch (family) {
    case 'line':
      return line;
    case 'parabola':
      return `${line}${plus(4 * bulge, `*${s}*(1 - ${s})`)}`;
    case 'arch':
      return `${line}${plus(bulge, `*sin(pi*${s})`)}`;
    case 'wave':
      return `${line}${plus(bulge, `*sin(${waves}*pi*${s})`)}`;
    case 'peak':
      return `${line}${plus(bulge, `*(1 - |2*${s} - 1|)`)}`;
    case 'plateau':
      return `${line}${plus(bulge, `*(1 - (2*${s} - 1)^4)`)}`;
    default: // cubic
      return `${line}${plus(12 * bulge, `*${s}*(1 - ${s})*(${s} - 0.5)`)}`;
  }
}

const FAMILIES = {
  easy: ['line', 'parabola', 'parabola', 'arch'],
  medium: ['line', 'parabola', 'arch', 'peak', 'plateau', 'wave'],
  hard: ['line', 'parabola', 'arch', 'peak', 'plateau', 'wave', 'cubic'],
};

export function chooseShot({ g, difficulty, cfg, rival, player, terrain, turn, rng }) {
  const sigmaUnits = Math.max(cfg.floor, cfg.sigma * Math.pow(cfg.decay, turn));
  // Error is defined on the 24-unit arena, then converted to art pixels.
  const px = g.H / 24;
  const clampY = (v) => Math.min(g.H - 4, Math.max(4, v));
  const aimAx = player.ax + rng.gauss() * sigmaUnits * px * 0.4;
  const aimAy = clampY(player.ay + rng.gauss() * sigmaUnits * px);
  const aim = { ax: aimAx, ay: aimAy, r: player.r };
  const b = { x: (aimAx - g.W / 2) / g.ppu, y: (g.H / 2 - aimAy) / g.ppu };
  const hh = halfH(g);

  const scored = [];
  const consider = (family, bulge, waves) => {
    const text = writeEquation(family, rival, b, bulge, waves);
    const trace = traceCurve(compile(text).fn, g, -1, aim, terrain.isSolid);
    // Closer is better; among hits, gentle curves are preferred.
    const score =
      trace.end === 'hit'
        ? 1e6 - Math.abs(bulge) * 10
        : -trace.minDist - (trace.end === 'boundary' ? g.W * 0.15 : 0);
    scored.push({ text, score });
  };

  consider('line', 0, 1);
  const families = FAMILIES[difficulty];
  for (let i = 0; i < cfg.samples; i++) {
    const family = families[i % families.length];
    const bulge = rng.range(-1, 1) * hh * (family === 'wave' ? 0.6 : 1.35);
    consider(family, bulge, rng.int(2, 5));
  }

  scored.sort((p, q) => q.score - p.score);
  const pool = scored.slice(0, Math.min(cfg.pool, scored.length));
  return rng.pick(pool).text;
}
