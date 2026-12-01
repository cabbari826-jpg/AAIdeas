// core/particles.js — grass clippings and sparkles (simulation only).
B.Particles = class {
  constructor(max = 400, seed = 5) { this.max = max; this.list = []; this.rng = new B.Rng(seed); }
  spawn(x, z, vx, vz, color, size) {
    if (this.list.length >= this.max) return;
    const r = this.rng;
    this.list.push({ x, y: 0.25, z, vx: vx + r.range(-0.8, 0.8), vy: r.range(1.6, 3.6), vz: vz + r.range(-0.8, 0.8), life: r.range(0.6, 1.1), c: color, s: size });
  }
  step(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.life -= dt; if (p.life <= 0 || p.y < 0) { L.splice(i, 1); continue; }
      p.vy -= 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vx *= 1 - dt * 1.5; p.vz *= 1 - dt * 1.5;
    }
  }
  clear() { this.list.length = 0; }
};
