export class Particles {
  constructor(density = 1) {
    this.list = [];
    this.rings = [];
    this.density = density;
  }

  add(p) {
    if (this.list.length > 1400) return;
    this.list.push({ vx: 0, vy: 0, grav: 0, drag: 0.98, size: 1, glow: false, ...p, age: 0 });
  }

  burst(x, y, colors, count, speed, opts = {}) {
    const n = Math.ceil(count * this.density);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.2 + Math.random() * 0.8);
      this.add({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        max: 0.3 + Math.random() * 0.8,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 1 + Math.floor(Math.random() * 3),
        ...opts,
      });
    }
  }

  ring(x, y, color, radius, life = 0.5) {
    this.rings.push({ x, y, color, radius, life, age: 0 });
  }

  update(dt) {
    for (const p of this.list) {
      p.age += dt;
      p.vy += p.grav * dt;
      const d = Math.pow(p.drag, dt * 60);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.list = this.list.filter((p) => p.age < p.max);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.life);
  }

  draw(g) {
    for (const p of this.list) {
      const k = 1 - p.age / p.max;
      g.globalAlpha = Math.min(1, k * 1.6);
      g.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
      g.fillStyle = p.color;
      const s = Math.max(1, Math.round(p.size * (0.4 + k * 0.6)));
      g.fillRect(Math.round(p.x), Math.round(p.y), s, s);
    }
    g.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      const k = r.age / r.life;
      const rad = r.radius * (1 - Math.pow(1 - k, 3));
      g.globalAlpha = 1 - k;
      g.fillStyle = r.color;
      const steps = Math.ceil(rad * 6);
      const thick = k < 0.4 ? 3 : 1;
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        g.fillRect(Math.round(r.x + Math.cos(a) * rad), Math.round(r.y + Math.sin(a) * rad), thick, thick);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
}
