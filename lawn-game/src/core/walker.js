// core/walker.js — the gardener on foot, and which body the player is driving.
// On foot the gardener walks through anything the mower cannot handle; when they
// walk into grass taller than the mower can take, they swing the scythe and cut it
// down to mowing height. Rust: `struct Walker`, `enum Control { Mower, Foot }`.
B.MOWER_MAX_H = 0.95;   // above this grass is 'tall': the scythe's job, though the mower can force it
// three grass heights (metres): low < 0.6 <= medium < 0.95 <= tall
B.grassBand = h => h >= B.MOWER_MAX_H ? 2 : h >= 0.6 ? 1 : 0;
B.SCYTHE_TO_H = 0.42;   // the scythe leaves the grass at an ordinary lawn height
B.Walker = class {
  constructor() { this.x = 0; this.z = 0; this.a = 0; this.v = 0; this.radius = 0.3; this.speed = 1.4; this.swing = 0; this.swingT = 0; }
  place(x, z, a) { this.x = x; this.z = z; this.a = a; this.v = 0; this.swing = 0; }
  get fx() { return Math.sin(this.a); }
  get fz() { return Math.cos(this.a); }
  step(dt, steer, lawn, obstacles, slow) {
    const { clamp, lerp, wrapAngle } = B.math;
    let target = 0;
    if (steer.mag > 0) {
      const d = wrapAngle(Math.atan2(steer.x, steer.y) - this.a);
      this.a += clamp(d, -dt * 10, dt * 10);
      target = this.speed * steer.mag * (slow ? 0.55 : 1);
    }
    this.v = lerp(this.v, target, 1 - Math.exp(-dt * 10));
    this.x += this.fx * this.v * dt; this.z += this.fz * this.v * dt;
    const r = this.radius;
    this.x = clamp(this.x, -lawn.hx - 2, lawn.hx + 2); this.z = clamp(this.z, -lawn.hz - 1, lawn.hz + 1.5);
    for (const o of obstacles) {
      if (o.rect) { B.pushOutRects(this, [o.rect], r); continue; }
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m && d > 1e-4) { this.x = o.x + dx / d * m; this.z = o.z + dz / d * m; }
    }
  }
};
