// core/autopilot.js — drives the mower by itself for the main-menu background:
// neat back-and-forth rows, skipping a waypoint when something is in the way.
// Produces the same steer input a player would. Rust: `struct Autopilot`.
B.Autopilot = class {
  constructor(level) {
    const L = level.lawn, pts = [], step = 1.05;
    for (let r = 0, z = L.hz - 0.7; z > -L.hz + 0.5; r++, z -= step) {
      const a = L.hx - 0.7;
      if (r % 2) pts.push([a, z], [-a, z]); else pts.push([-a, z], [a, z]);
    }
    this.pts = pts; this.i = 0; this.stuck = 0; this.lastD = 1e9;
  }
  steer(m, dt) {
    if (this.i >= this.pts.length) return { x: 0, y: 0, mag: 0 };
    const [tx, tz] = this.pts[this.i], dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz);
    // no progress for a while (a bed or a tree in the way): go for the next point
    if (d > this.lastD - 0.01) this.stuck += dt; else this.stuck = 0;
    this.lastD = d;
    if (d < 0.5 || this.stuck > 1.2) { this.i++; this.stuck = 0; this.lastD = 1e9; }
    return { x: dx / d * 20, y: dz / d * 20, mag: Math.min(1, 0.55 + d * 0.3) };
  }
};
