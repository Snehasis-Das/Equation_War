// Owns one match: turn order, shot animation, damage and canvas rendering.
import { compile } from '../math/parser.js';
import { traceCurve, halfW, toArtY, toUnitX, toUnitY } from './trace.js';
import { createLevel } from './level.js';
import { paintBackground, THEMES } from './background.js';
import { buildTank, buildComet, buildGlow, PALETTES } from './sprites.js';
import { Particles } from './particles.js';
import { chooseShot } from './ai.js';
import { DIFFICULTIES, TRAIL_SPEEDS } from './config.js';
import { makeRng } from './rng.js';
import * as sound from '../audio/sound.js';

const CHARGE_TIME = 0.8;

export class Engine {
  constructor({ canvas, geometry, difficulty, settings, seed, onChange }) {
    this.canvas = canvas;
    this.g = geometry;
    this.difficulty = difficulty;
    this.cfg = DIFFICULTIES[difficulty];
    this.settings = settings;
    this.seed = seed;
    this.onChange = onChange;
    this.rng = makeRng(seed ^ Date.now());

    canvas.width = geometry.W;
    canvas.height = geometry.H;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;

    const level = createLevel(geometry, difficulty, seed);
    this.player = { ...level.player, id: 'player', alive: true, angle: 0 };
    this.rival = { ...level.rival, id: 'rival', alive: true, angle: Math.PI };
    this.terrain = level.terrain;

    const keys = Object.keys(THEMES);
    this.themeKey = THEMES[settings.theme] ? settings.theme : keys[seed % keys.length];
    this.theme = THEMES[this.themeKey];
    this.background = paintBackground(geometry.W, geometry.H, this.themeKey, seed);

    this.sprites = {};
    for (const side of ['player', 'rival']) {
      const p = PALETTES[side];
      this.sprites[side] = {
        tank: buildTank(p),
        comet: buildComet(p.trail),
        glow: buildGlow(p.trail[2], 18),
      };
    }
    this.flash = buildGlow('#ffffff', 40);

    this.particles = new Particles(settings.particles === 'high' ? 1 : 0.35);
    this.motes = Array.from({ length: settings.particles === 'high' ? 60 : 20 }, () => ({
      x: Math.random() * geometry.W,
      y: Math.random() * geometry.H,
      s: 2 + Math.random() * 7,
      p: Math.random() * 6.28,
    }));

    this.turn = 'player';
    this.phase = 'aim';
    this.winner = null;
    this.shots = { player: 0, rival: 0 };
    this.ghosts = [];
    this.log = [];
    this.preview = null;
    this.shot = null;
    this.shake = 0;
    this.flashAmount = 0;
    this.time = 0;
    this.clock = 0; // seconds spent in the current phase
    this.paused = false;
    this.messageId = 0;
    this.message = { id: 0, kind: 'info', text: 'Your move. Write a curve and fire.' };

    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(this.loop);
    this.emit();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    sound.stopFlight();
  }

  emit() {
    this.onChange({
      phase: this.phase,
      turn: this.turn,
      winner: this.winner,
      shots: { ...this.shots },
      message: this.message,
      log: this.log.slice(),
      themeKey: this.themeKey,
    });
  }

  say(text, kind = 'info') {
    this.message = { id: ++this.messageId, kind, text };
  }

  setPaused(paused) {
    this.paused = paused;
    if (paused) sound.stopFlight();
    else if (this.phase === 'fly') sound.startFlight();
  }

  setSettings(settings) {
    this.settings = settings;
    this.particles.density = settings.particles === 'high' ? 1 : 0.35;
  }

  // Validates text while the player types and builds the aim preview.
  inspect(text) {
    this.preview = null;
    if (!text.trim()) return null;
    let compiled;
    try {
      compiled = compile(text);
    } catch (err) {
      return { ok: false, error: err.message };
    }
    const { fn, pretty } = compiled;
    const trace = traceCurve(fn, this.g, 1, null, null);
    const first = trace.pts[0];
    const last = trace.pts[trace.pts.length - 1];
    const info = {
      ok: true,
      pretty,
      atYou: fn(this.player.x),
      // where the curve starts and stops if nothing is in the way
      from: first ? [toUnitX(this.g, first[0]), toUnitY(this.g, first[1])] : null,
      to: last ? [toUnitX(this.g, last[0]), toUnitY(this.g, last[1])] : null,
      problem: ['outside', 'late', 'undefined'].includes(trace.end) ? trace.end : null,
    };
    if (this.cfg.preview > 0) {
      const reach = this.g.W * this.cfg.preview;
      this.preview = trace.pts.map(([ax, ay, pen]) => {
        const d = Math.hypot(ax - this.player.ax, ay - this.player.ay);
        return d <= reach ? [ax, ay, pen, 1 - d / reach] : null;
      });
    }
    return info;
  }

  fire(text) {
    if (this.paused || this.phase !== 'aim' || this.turn !== 'player') return false;
    let compiled;
    try {
      compiled = compile(text);
    } catch (err) {
      this.say(err.message, 'bad');
      sound.play('error');
      this.emit();
      return false;
    }
    this.launch(compiled, text.trim().replace(/^y\s*=\s*/i, ''), 'player');
    return true;
  }

  launch({ fn }, text, side) {
    const dir = side === 'player' ? 1 : -1;
    const shooter = this[side];
    const enemy = this[side === 'player' ? 'rival' : 'player'];
    const trace = traceCurve(fn, this.g, dir, enemy, this.terrain.isSolid);

    // Cumulative distance along the visible path (pen lifts cost nothing).
    const dist = [];
    let total = 0;
    trace.pts.forEach((p, i) => {
      if (i && p[2]) total += Math.hypot(p[0] - trace.pts[i - 1][0], p[1] - trace.pts[i - 1][1]);
      dist.push(total);
    });

    let start = trace.pts[0];
    if (!start) {
      const y = fn(dir * -halfW(this.g));
      const ay = Number.isNaN(y) ? shooter.ay : toArtY(this.g, y);
      start = [dir > 0 ? 3 : this.g.W - 3, Math.min(this.g.H - 3, Math.max(3, ay))];
    }
    shooter.angle = Math.atan2(start[1] - shooter.ay, start[0] - shooter.ax);

    this.shot = { side, trace, dist, total, travelled: 0, index: 0, start, head: start, dirAngle: dir > 0 ? 0 : Math.PI };
    this.shots[side] += 1;
    this.log.push({ side, text, n: this.shots[side], result: '' });
    this.preview = null;
    this.phase = 'charge';
    this.clock = 0;
    this.say(side === 'player' ? 'Charging your curve…' : 'The rival unleashes a curve!');
    sound.play('charge');
    this.emit();
  }

  rivalFire() {
    let text;
    try {
      text = chooseShot({
        g: this.g,
        difficulty: this.difficulty,
        cfg: this.cfg.ai,
        rival: this.rival,
        player: this.player,
        terrain: this.terrain,
        turn: this.shots.rival,
        rng: this.rng,
      });
      this.launch(compile(text), text, 'rival');
    } catch (err) {
      console.error(err);
      const flat = String(this.rival.y);
      this.launch(compile(flat), flat, 'rival');
    }
  }

  // ---------- update ----------
  loop = (now) => {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (!this.paused) this.update(dt);
    this.draw();
    this.frame = requestAnimationFrame(this.loop);
  };

  update(dt) {
    this.time += dt;
    this.clock += dt;
    this.particles.update(dt);
    this.shake = Math.max(0, this.shake - dt * 22);
    this.flashAmount = Math.max(0, this.flashAmount - dt * 2.4);

    for (const tank of [this.player, this.rival]) {
      if (tank.alive && Math.random() < dt * 22 * this.particles.density) {
        const colors = PALETTES[tank.id].flame;
        const s = tank.r / 14;
        this.particles.add({
          x: tank.ax + (Math.random() < 0.5 ? -10 : 9) * s,
          y: tank.ay + 12 * s,
          vx: (Math.random() - 0.5) * 6,
          vy: 18 + Math.random() * 16,
          max: 0.35,
          color: colors[Math.floor(Math.random() * 3)],
          size: 2,
          glow: true,
        });
      }
    }

    if (this.phase === 'charge') this.updateCharge(dt);
    else if (this.phase === 'fly') this.updateFlight(dt);
    else if (this.phase === 'impact' && this.clock > 1.1) this.nextTurn();
    else if (this.phase === 'think' && this.clock > 1.2) this.rivalFire();
    else if (this.phase === 'finishing' && this.clock > 2.1) {
      this.phase = 'over';
      sound.play(this.winner === 'player' ? 'win' : 'lose');
      this.emit();
    }
  }

  updateCharge(dt) {
    const tank = this[this.shot.side];
    const colors = PALETTES[this.shot.side].trail;
    const spawn = Math.ceil(70 * dt * this.particles.density);
    for (let i = 0; i < spawn; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = tank.r * (2 + Math.random() * 1.6);
      this.particles.add({
        x: tank.ax + Math.cos(a) * d,
        y: tank.ay + Math.sin(a) * d,
        vx: -Math.cos(a) * d * 2.6,
        vy: -Math.sin(a) * d * 2.6,
        drag: 1,
        max: 0.36,
        color: colors[1 + Math.floor(Math.random() * 3)],
        size: 2,
        glow: true,
      });
    }
    if (this.clock >= CHARGE_TIME) {
      this.phase = 'fly';
      this.clock = 0;
      this.particles.ring(tank.ax, tank.ay, colors[1], tank.r * 2.6, 0.4);
      this.particles.ring(this.shot.start[0], this.shot.start[1], colors[2], tank.r * 2, 0.5);
      this.shake = this.settings.shake ? 2.5 : 0;
      sound.play('launch');
      sound.startFlight();
      this.emit();
    }
  }

  updateFlight(dt) {
    const s = this.shot;
    const { pts } = s.trace;
    // Fast enough that even a very wiggly curve lands within a few seconds.
    const speed = Math.max(this.g.W * 0.6, s.total / 4.5) * TRAIL_SPEEDS[this.settings.speed];
    s.travelled = Math.min(s.total, s.travelled + speed * dt);
    while (s.index < pts.length - 1 && s.dist[s.index + 1] <= s.travelled) s.index++;

    if (pts.length) {
      const a = pts[s.index];
      const b = pts[s.index + 1];
      let head = [a[0], a[1]];
      if (b && b[2]) {
        const seg = s.dist[s.index + 1] - s.dist[s.index];
        const k = seg > 0 ? (s.travelled - s.dist[s.index]) / seg : 0;
        head = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      }
      // Smooth heading from a few points back.
      let back = s.index;
      while (back > 0 && pts[back][2] && s.travelled - s.dist[back] < 8) back--;
      const q = pts[back];
      if (Math.hypot(head[0] - q[0], head[1] - q[1]) > 2) {
        s.dirAngle = Math.atan2(head[1] - q[1], head[0] - q[0]);
      }
      s.head = head;

      const colors = PALETTES[s.side].trail;
      const sparks = Math.ceil(110 * dt * this.particles.density);
      for (let i = 0; i < sparks; i++) {
        this.particles.add({
          x: head[0] + (Math.random() - 0.5) * 6,
          y: head[1] + (Math.random() - 0.5) * 6,
          vx: -Math.cos(s.dirAngle) * 40 + (Math.random() - 0.5) * 70,
          vy: -Math.sin(s.dirAngle) * 40 + (Math.random() - 0.5) * 70,
          grav: 60,
          max: 0.25 + Math.random() * 0.45,
          color: colors[Math.floor(Math.random() * 4)],
          size: 1 + Math.floor(Math.random() * 2),
          glow: true,
        });
      }
      sound.setFlight(1 - Math.min(1, Math.max(0, head[1] / this.g.H)));
    }

    if (s.travelled >= s.total) this.resolveShot();
  }

  resolveShot() {
    const s = this.shot;
    const { end, impact } = s.trace;
    const entry = this.log[this.log.length - 1];
    const mine = s.side === 'player';
    const colors = PALETTES[s.side].trail;
    const at = impact || s.head || s.start;
    sound.stopFlight();

    this.ghosts.push({ side: s.side, pts: s.trace.pts });
    if (this.ghosts.length > 4) this.ghosts.shift();

    if (end === 'hit') {
      const victim = mine ? this.rival : this.player;
      victim.alive = false;
      this.winner = s.side;
      this.explode(victim);
      entry.result = 'Direct hit';
      this.say(mine ? 'DIRECT HIT! The rival is down.' : 'You were hit!', mine ? 'good' : 'bad');
      this.phase = 'finishing';
    } else {
      this.phase = 'impact';
      if (end === 'terrain') {
        const radius = this.g.H * 0.052;
        const debris = this.terrain.carve(at[0], at[1], radius);
        for (const d of debris.slice(0, Math.round(160 * this.particles.density))) {
          this.particles.add({
            x: d.x, y: d.y, color: d.color,
            vx: (d.x - at[0]) * 5 + (Math.random() - 0.5) * 60,
            vy: (d.y - at[1]) * 5 - 30 - Math.random() * 60,
            grav: 240, max: 0.7 + Math.random(), size: 2 + Math.floor(Math.random() * 2),
          });
        }
        this.particles.burst(at[0], at[1], ['#ffffff', '#ffd166', '#ff7b54'], 60, 150, { glow: true });
        this.particles.ring(at[0], at[1], '#ffd166', radius * 2.2);
        this.shake = this.settings.shake ? 7 : 0;
        this.flashAt = at;
        this.flashAmount = 1;
        entry.result = 'Smashed an obstacle';
        this.say(mine ? 'Impact! You tore a hole in the obstacle.' : 'The rival blasted an obstacle.');
        sound.play('impact');
      } else {
        this.particles.burst(at[0], at[1], colors, 40, 90, { glow: true });
        this.particles.ring(at[0], at[1], colors[2], this.g.H * 0.05);
        let text;
        if (end === 'late') {
          entry.result = 'Began on the wrong half';
          text = mine
            ? 'Fizzled: your curve must begin on your half (x ≤ 0).'
            : 'The rival’s curve fizzled.';
        } else if (end === 'outside') {
          entry.result = 'Never entered the arena';
          text = mine
            ? 'Your curve never came between -h/2 and h/2.'
            : 'The rival’s curve missed the arena entirely.';
        } else if (end === 'boundary') {
          entry.result = 'Left the arena';
          text = mine ? 'Your curve touched y = ±h/2 and burned out.' : 'The rival’s curve flew out of bounds.';
        } else if (end === 'undefined') {
          entry.result = 'Undefined everywhere';
          text = 'That function has no real value anywhere in the arena.';
        } else {
          entry.result = 'Missed';
          text = mine ? 'Missed! The curve crossed the whole arena.' : 'The rival missed you.';
        }
        this.say(text);
        sound.play('fizzle');
      }
    }
    this.clock = 0;
    this.emit();
  }

  explode(tank) {
    const colors = PALETTES[tank.id].trail;
    this.particles.burst(tank.ax, tank.ay, ['#ffffff', '#ffe066', '#ff8c42', '#ff3d6e'], 180, 230, { glow: true });
    this.particles.burst(tank.ax, tank.ay, [colors[1], colors[2], '#2a1a4a'], 90, 160, { grav: 200, max: 1.8, size: 3 });
    this.particles.ring(tank.ax, tank.ay, '#ffffff', tank.r * 6, 0.7);
    this.particles.ring(tank.ax, tank.ay, colors[1], tank.r * 9, 1.1);
    this.shake = this.settings.shake ? 14 : 0;
    this.flashAt = [tank.ax, tank.ay];
    this.flashAmount = 1.6;
    sound.play('explode');
  }

  nextTurn() {
    this.shot = null;
    this.clock = 0;
    if (this.turn === 'player') {
      this.turn = 'rival';
      this.phase = 'think';
      this.say('The rival is calculating…');
    } else {
      this.turn = 'player';
      this.phase = 'aim';
      this.say('Your move. Write a curve and fire.');
      sound.play('turn');
    }
    this.emit();
  }

  // ---------- drawing ----------
  stroke(pts, upto, color, size) {
    const g = this.ctx;
    g.fillStyle = color;
    const half = Math.floor(size / 2);
    for (let i = 0; i <= upto && i < pts.length; i++) {
      const [x, y, pen] = pts[i];
      if (i && pen) {
        const [px, py] = pts[i - 1];
        const steps = Math.ceil(Math.max(Math.abs(x - px), Math.abs(y - py)));
        for (let k = 1; k <= steps; k++) {
          g.fillRect(
            Math.round(px + ((x - px) * k) / steps) - half,
            Math.round(py + ((y - py) * k) / steps) - half,
            size, size
          );
        }
      } else {
        g.fillRect(Math.round(x) - half, Math.round(y) - half, size, size);
      }
    }
  }

  drawGrid() {
    const mode = this.settings.grid === 'auto' ? this.cfg.grid : this.settings.grid;
    const g = this.ctx;
    const { W, H, ppu } = this.g;
    g.fillStyle = '#ffffff';
    if (mode === 'grid') {
      const step = tickStep(this.g) * ppu;
      g.globalAlpha = 0.11;
      for (let x = (W / 2) % step; x < W; x += step) g.fillRect(Math.round(x), 0, 1, H);
      for (let y = (H / 2) % step; y < H; y += step) g.fillRect(0, Math.round(y), W, 1);
    }
    if (mode !== 'off') {
      g.globalAlpha = 0.34;
      for (let x = 0; x < W; x += 5) g.fillRect(x, Math.round(H / 2), 3, 1);
      for (let y = 0; y < H; y += 5) g.fillRect(Math.round(W / 2), y, 1, 3);
    }
    // the origin is always marked
    g.globalAlpha = 0.8;
    g.fillRect(Math.round(W / 2) - 3, Math.round(H / 2), 7, 1);
    g.fillRect(Math.round(W / 2), Math.round(H / 2) - 3, 1, 7);
    // the kill lines y = ±h/2
    g.fillStyle = '#ff6f91';
    g.globalAlpha = 0.55 + Math.sin(this.time * 3) * 0.2;
    for (let x = Math.floor((this.time * 14) % 10) - 10; x < W; x += 10) {
      g.fillRect(x, 0, 5, 2);
      g.fillRect(x, H - 2, 5, 2);
    }
    g.globalAlpha = 1;
  }

  drawTank(tank) {
    if (!tank.alive) return;
    const g = this.ctx;
    const sprite = this.sprites[tank.id];
    const p = PALETTES[tank.id];
    const scale = Math.max(1, Math.round(tank.r / 13));
    const x = Math.round(tank.ax);
    const bob = Math.round(Math.sin(this.time * 2.2 + (tank.id === 'player' ? 0 : 2)) * 1.6);
    const y = Math.round(tank.ay) + bob;

    // position beacon: rotating dashed ring + pulse
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.45;
    g.drawImage(sprite.glow, x - tank.r * 2, y - tank.r * 2, tank.r * 4, tank.r * 4);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.9;
    g.fillStyle = p.light;
    const rr = tank.r * 1.55;
    for (let i = 0; i < 24; i++) {
      if (i % 3 === 2) continue;
      const a = (i / 24) * Math.PI * 2 + this.time * (tank.id === 'player' ? 0.9 : -0.9);
      g.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(tank.ay + Math.sin(a) * rr), 2, 2);
    }

    // turret barrel
    const bx = x;
    const by = y - 2 * scale;
    for (let k = 4 * scale; k <= 18 * scale; k++) {
      const px = Math.round(bx + Math.cos(tank.angle) * k);
      const py = Math.round(by + Math.sin(tank.angle) * k);
      g.fillStyle = '#14062b';
      g.fillRect(px - 2 * scale, py - 2 * scale, 4 * scale, 4 * scale);
    }
    for (let k = 4 * scale; k <= 17 * scale; k++) {
      g.fillStyle = k > 14 * scale ? p.trim : p.mid;
      g.fillRect(
        Math.round(bx + Math.cos(tank.angle) * k) - scale,
        Math.round(by + Math.sin(tank.angle) * k) - scale,
        2 * scale, 2 * scale
      );
    }

    g.globalAlpha = 1;
    const img = sprite.tank;
    g.drawImage(img, x - (img.width * scale) / 2, y - 14 * scale, img.width * scale, img.height * scale);
    if (tank.id === 'player') {
      // bouncing arrow so you never lose yourself
      const ay = Math.round(tank.ay - tank.r * 2.4 + Math.sin(this.time * 5) * 2);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = '#14062b';
        g.fillRect(x - 6 + i - 1, ay + i - 1, 13 - i * 2 + 2, 3);
      }
      g.fillStyle = p.trim;
      for (let i = 0; i < 6; i++) g.fillRect(x - 6 + i, ay + i, 13 - i * 2, 1);
    }
  }

  drawShot() {
    const s = this.shot;
    if (!s) return;
    const g = this.ctx;
    const colors = PALETTES[s.side].trail;
    const sprite = this.sprites[s.side];
    const tank = this[s.side];

    if (this.phase === 'charge') {
      const k = this.clock / CHARGE_TIME;
      g.globalCompositeOperation = 'lighter';
      const size = tank.r * (1 + k * 3);
      g.globalAlpha = k;
      g.drawImage(sprite.glow, tank.ax - size, tank.ay - size, size * 2, size * 2);
      // shrinking lock-on ring and the opening launch rift
      g.fillStyle = colors[1];
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2 - this.time * 6;
        const rr = tank.r * (3.4 - k * 2);
        g.fillRect(Math.round(tank.ax + Math.cos(a) * rr), Math.round(tank.ay + Math.sin(a) * rr), 2, 2);
        const rift = tank.r * k * 1.1;
        g.fillRect(
          Math.round(s.start[0] + Math.cos(-a) * rift * 0.45),
          Math.round(s.start[1] + Math.sin(-a) * rift), 2, 2
        );
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      return;
    }
    if (this.phase !== 'fly') return;

    const path = s.trace.pts.slice(0, s.index + 1);
    if (path.length && s.trace.pts[s.index + 1]?.[2]) path.push([s.head[0], s.head[1], true]);
    g.globalAlpha = 0.45;
    this.stroke(path, path.length, colors[3], 7);
    g.globalAlpha = 1;
    this.stroke(path, path.length, colors[2], 4);
    this.stroke(path, path.length, colors[1], 2);
    // white-hot section just behind the head
    const tail = Math.max(0, path.length - 40);
    this.stroke(path.slice(tail), path.length, colors[0], 2);

    const [hx, hy] = s.head;
    g.globalCompositeOperation = 'lighter';
    const gr = tank.r * 2.6;
    g.drawImage(sprite.glow, hx - gr, hy - gr, gr * 2, gr * 2);
    g.globalCompositeOperation = 'source-over';
    const frame = sprite.comet[Math.floor(this.time * 18) % sprite.comet.length];
    const scale = Math.max(1, Math.round(tank.r / 12));
    g.save();
    g.translate(Math.round(hx), Math.round(hy));
    g.rotate(s.dirAngle);
    g.drawImage(frame, -23 * scale, -10.5 * scale, frame.width * scale, frame.height * scale);
    // crescent slash blades orbiting the head
    g.fillStyle = colors[0];
    for (let blade = 0; blade < 2; blade++) {
      for (let i = 0; i < 14; i++) {
        const a = this.time * 16 + blade * Math.PI + i * 0.11;
        const rr = 13 * scale;
        g.globalAlpha = i / 14;
        g.fillRect(Math.round(Math.cos(a) * rr), Math.round(Math.sin(a) * rr), 2, 2);
      }
    }
    g.restore();
    g.globalAlpha = 1;
  }

  draw() {
    const g = this.ctx;
    const { W, H } = this.g;
    g.imageSmoothingEnabled = false;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.background, 0, 0);

    if (this.shake > 0 && !this.paused) {
      g.translate(Math.round((Math.random() - 0.5) * this.shake), Math.round((Math.random() - 0.5) * this.shake));
    }

    g.fillStyle = this.theme.mote;
    for (const m of this.motes) {
      const x = (m.x + Math.sin(this.time * 0.4 + m.p) * 14 + W) % W;
      const y = (((m.y - this.time * m.s) % H) + H) % H;
      g.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(this.time * 1.5 + m.p));
      g.fillRect(Math.round(x), Math.round(y), m.s > 6 ? 2 : 1, m.s > 6 ? 2 : 1);
    }
    g.globalAlpha = 1;

    this.drawGrid();

    if (this.settings.ghosts) {
      this.ghosts.forEach((ghost, i) => {
        g.globalAlpha = 0.1 + (i + 1) * 0.07;
        this.stroke(ghost.pts, ghost.pts.length, PALETTES[ghost.side].trail[1], 1);
      });
      g.globalAlpha = 1;
    }

    g.drawImage(this.terrain.canvas, 0, 0);

    if (this.preview && this.phase === 'aim') {
      const march = Math.floor(this.time * 20);
      this.preview.forEach((p, i) => {
        if (!p || (i + 1000 * 12 - march) % 12 > 5) return;
        g.globalAlpha = Math.min(1, 0.2 + p[3]);
        g.fillStyle = '#14062b';
        g.fillRect(Math.round(p[0]) - 1, Math.round(p[1]) - 1, 4, 4);
        g.fillStyle = '#fff27a';
        g.fillRect(Math.round(p[0]), Math.round(p[1]), 2, 2);
      });
      g.globalAlpha = 1;
    }

    this.drawTank(this.player);
    this.drawTank(this.rival);
    this.drawShot();
    this.particles.draw(g);

    if (this.flashAmount > 0 && this.flashAt) {
      const size = H * (0.15 + this.flashAmount * 0.25);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, this.flashAmount);
      g.drawImage(this.flash, this.flashAt[0] - size, this.flashAt[1] - size, size * 2, size * 2);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// A round tick spacing (in units) that lands roughly every 40 art pixels.
export function tickStep(g) {
  const raw = 40 / g.ppu;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const n = raw / mag;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * mag;
}
