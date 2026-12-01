// core/camera.js — follow camera; pulls back to show the finished job.
B.FollowCamera = class {
  constructor() { this.pos = [0, 10, 10]; this.target = [0, 0, 0]; this.zoom = 1; this.near = 1; this.shift = 0; this.lift = 0; this.flat = 1; this.fov = 40 * Math.PI / 180; }
  snap(x, z, lawn = { hx: 12, hz: 8 }) { this.target = [x, 0, z]; this.zoom = this.near; this.update(0, x, z, false, lawn); }
  update(dt, fx, fz, overview, lawn) {
    const { lerp, clamp } = B.math;
    const far = Math.max(1.3, 1.55 * Math.max(lawn.hx / 12, lawn.hz / 8));
    this.zoom = lerp(this.zoom, overview ? far : this.near, 1 - Math.exp(-dt * 1.2));
    const zt = clamp((this.zoom - 1) / (far - 1), 0, 1);
    const ex = Math.max(0, lawn.hx - 6.5), zb = lawn.hz - 2.5, zf = lawn.hz - 4;
    const tx = lerp(clamp(fx, -ex, ex), 0, zt) + this.shift, tz = lerp(clamp(fz, -zb, zf), -0.4, zt);
    const k = dt > 0 ? 1 - Math.exp(-dt * 4) : 1;
    this.target[0] = lerp(this.target[0], tx, k); this.target[2] = lerp(this.target[2], tz, k); this.target[1] = lerp(this.target[1], this.lift, k);
    this.pos = [this.target[0], this.target[1] + 8.6 * this.zoom * this.flat, this.target[2] + 9.2 * this.zoom];   // flat < 1: a lower, closer look (minigames)
  }
};
