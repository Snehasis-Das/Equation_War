// Turns y = f(x) into a flight path inside the arena and finds what it strikes.
//
// Geometry ("g"): { W, H, ppu }  where W/H are the arena size in art pixels and
// ppu is art pixels per coordinate unit. The origin is the centre of the arena.

export const toArtX = (g, x) => g.W / 2 + x * g.ppu;
export const toArtY = (g, y) => g.H / 2 - y * g.ppu;
export const toUnitX = (g, ax) => (ax - g.W / 2) / g.ppu;
export const toUnitY = (g, ay) => (g.H / 2 - ay) / g.ppu;
export const halfW = (g) => g.W / 2 / g.ppu;
export const halfH = (g) => g.H / 2 / g.ppu;

const MAX_POINTS = 60000;

/**
 * @param fn       (x) => y
 * @param g        geometry
 * @param dir      +1 sweeps -w/2 → w/2 (player), -1 sweeps the other way (rival)
 * @param target   {ax, ay, r} tank that can be destroyed, or null
 * @param isSolid  (ax, ay) => boolean, or null
 * @returns { pts: [[ax, ay, penDown]], end, impact, minDist }
 *   end: 'hit' | 'terrain' | 'boundary' | 'edge' | 'outside' | 'late' | 'undefined'
 *
 * The curve starts where it first comes inside the arena (scanning in the
 * shooter's direction). From then on, touching y = ±h/2 ends it. It must begin
 * on the shooter's own half, otherwise a near-vertical line could drop in
 * beside the enemy and skip every obstacle.
 */
export function traceCurve(fn, g, dir, target, isSolid) {
  const hw = halfW(g);
  const hh = halfH(g);
  const step = 0.9 / g.ppu;
  const n = Math.ceil((2 * hw) / step);
  const pts = [];
  let last = null; // last pen position [ax, ay]
  let end = null;
  let impact = null;
  let minDist = Infinity;
  let evals = 0;
  let entered = false; // has the curve been inside the arena yet?
  let sawOutside = false;

  const inside = (ax, ay) => {
    if (target) {
      const d = Math.hypot(ax - target.ax, ay - target.ay);
      if (d < minDist) minDist = d;
      if (d <= target.r) return 'hit';
    }
    if (isSolid && isSolid(ax, ay)) return 'terrain';
    return null;
  };

  // Move the pen to (x, y), checking every art pixel along the way.
  const lineTo = (x, y) => {
    const ax = toArtX(g, x);
    const ay = toArtY(g, y);
    if (!entered && dir * (ax - g.W / 2) > 2) {
      end = 'late';
      return;
    }
    entered = true;
    if (!last) {
      pts.push([ax, ay, false]);
      last = [ax, ay];
      const what = inside(ax, ay);
      if (what) {
        end = what;
        impact = [ax, ay];
      }
      return;
    }
    const [px, py] = last;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(ax - px), Math.abs(ay - py))));
    for (let i = 1; i <= steps; i++) {
      const cx = px + ((ax - px) * i) / steps;
      const cy = py + ((ay - py) * i) / steps;
      const what = inside(cx, cy);
      if (what) {
        end = what;
        impact = [cx, cy];
        pts.push([cx, cy, true]);
        return;
      }
    }
    pts.push([ax, ay, true]);
    last = [ax, ay];
  };

  // The curve has reached y = ±h/2 somewhere between the pen and (x, y).
  const touchBoundary = (x, y) => {
    if (!last) {
      end = 'boundary';
      return;
    }
    const bound = y > 0 ? hh : -hh;
    const x0 = toUnitX(g, last[0]);
    const y0 = toUnitY(g, last[1]);
    let t = Number.isFinite(y) && y !== y0 ? (bound - y0) / (y - y0) : 1;
    t = Math.min(1, Math.max(0, t));
    lineTo(x0 + (x - x0) * t, bound);
    if (!end) {
      end = 'boundary';
      impact = last.slice();
    }
  };

  const visit = (x, y) => {
    if (Number.isNaN(y)) {
      last = null; // undefined here: lift the pen
    } else if (Math.abs(y) >= hh) {
      if (entered) touchBoundary(x, y);
      else sawOutside = true; // still on its way in
    } else {
      lineTo(x, y);
    }
  };

  // Subdivide steep parts, so poles hit the boundary and finite jumps (floor,
  // signum) lift the pen instead of drawing a false vertical line.
  const refine = (x0, y0, x1, y1, depth) => {
    if (end || pts.length > MAX_POINTS || evals > 400000) return;
    if (Math.abs(y1 - y0) * g.ppu <= 2.5) {
      visit(x1, y1);
      return;
    }
    if (depth >= 22) {
      last = null; // a true jump
      visit(x1, y1);
      return;
    }
    const xm = (x0 + x1) / 2;
    const ym = fn(xm);
    evals++;
    if (Number.isNaN(ym)) {
      last = null;
      visit(x1, y1);
      return;
    }
    if (Math.abs(ym) >= hh) {
      touchBoundary(xm, ym);
      return;
    }
    refine(x0, y0, xm, ym, depth + 1);
    refine(xm, ym, x1, y1, depth + 1);
  };

  // Before entry: find the first inside point between an outside sample (xo, yo)
  // and (x, y), including very steep crossings that jump over the whole arena.
  const findEntry = (xo, yo, x, y) => {
    let out = xo;
    let inX = null;
    if (Math.abs(y) < hh) inX = x;
    else {
      if (Math.sign(y) === Math.sign(yo)) return null;
      let a = xo;
      let b = x;
      for (let k = 0; k < 40 && inX === null; k++) {
        const m = (a + b) / 2;
        const ym = fn(m);
        if (Number.isNaN(ym)) return null;
        if (Math.abs(ym) < hh) inX = m;
        else if (Math.sign(ym) === Math.sign(yo)) a = m;
        else b = m;
      }
      if (inX === null) return null; // a pole, not a crossing
      out = a;
    }
    for (let k = 0; k < 40; k++) {
      const m = (out + inX) / 2;
      if (Math.abs(fn(m)) < hh) inX = m;
      else out = m;
    }
    return inX;
  };

  let prevX = null;
  let prevY = NaN;
  for (let i = 0; i <= n && !end; i++) {
    const x = dir * (-hw + Math.min(i * step, 2 * hw));
    const y = fn(x);
    evals++;
    const entry = !entered && Math.abs(prevY) >= hh && !Number.isNaN(y)
      ? findEntry(prevX, prevY, x, y)
      : null;
    if (entry !== null) {
      const ye = fn(entry);
      lineTo(entry, ye);
      if (!end) refine(entry, ye, x, y, 0);
    } else if (last && !Number.isNaN(prevY) && Math.abs(y) < hh) refine(prevX, prevY, x, y, 0);
    else visit(x, y);
    prevX = x;
    prevY = y;
    if (pts.length > MAX_POINTS) break;
  }

  if (!end) end = pts.length ? 'edge' : sawOutside ? 'outside' : 'undefined';
  return { pts, end, impact, minDist };
}
