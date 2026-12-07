// core/mower.js — the machine: pose, speed, steering and collision.
// steer = {x, y, mag}: desired direction in screen space (y down = toward camera), mag 0..1.
B.Mower = class {
  constructor(spec = {}) {
    this.maxSpeed = spec.maxSpeed || 2.4; this.turnRate = spec.turnRate || 5;
    this.radius = 0.62; this.cutRadius = spec.cutRadius || 0.62;
    this.x = 0; this.z = 0; this.a = 0; this.v = 0;
    // stats for upcoming modules (fuel, blades, engine) live here
    this.fuel = 1; this.blade = 1; this.engine = 1;
    this.model = spec.model || 'starter';   // 'starter' | 'deluxe' (shop upgrade)
  }
  place(p) { this.x = p.x; this.z = p.z; this.a = p.a; this.v = 0; }
  get fx() { return Math.sin(this.a); }
  get fz() { return Math.cos(this.a); }
  step(dt, steer, lawn, obstacles, enabled) {
    const { clamp, lerp, wrapAngle } = B.math;
    let target = 0;
    if (enabled && steer.mag > 0) {
      const want = Math.atan2(steer.x, steer.y);
      const d = wrapAngle(want - this.a);
      this.a += clamp(d, -dt * this.turnRate, dt * this.turnRate);
      target = this.maxSpeed * (this.boost || 1) * steer.mag * (Math.abs(d) > 2.2 ? 0.3 : 1);
    }
    this.v = lerp(this.v, target, 1 - Math.exp(-dt * 6));
    this.x += this.fx * this.v * dt; this.z += this.fz * this.v * dt;
    // keep inside the lawn and push out of obstacles; report what we touched
    const r = this.radius; let hit = null;
    this.x = clamp(this.x, -lawn.hx + r, lawn.hx - r);
    this.z = clamp(this.z, -lawn.hz + r, lawn.hz - r);
    for (const o of obstacles) {
      if (o.rect) { const px = this.x, pz = this.z; B.pushOutRects(this, [o.rect], r * 0.8); if (px !== this.x || pz !== this.z) hit = o; continue; }
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), m = o.r + r * 0.8;
      if (d < m && d > 1e-4) { this.x = o.x + dx / d * m; this.z = o.z + dz / d * m; hit = o; }
    }
    return hit;
  }
};
