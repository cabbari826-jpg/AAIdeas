// core/cat.js — the tuxedo cat who lives in the garage. A tiny state machine:
// sit and wash, wander a little, come over to the gardener, purr when petted.
// Deterministic (own Rng). Rust: `struct Cat`, `enum CatState`.
B.Cat = class {
  constructor(x, z, seed) {
    this.x = x; this.z = z; this.a = 0.4; this.v = 0; this.state = 'sit'; this.t = 2; this.tx = x; this.tz = z;
    this.purr = 0; this.rng = new B.Rng(seed); this.radius = 0.22;
  }
  get asleep() { return this.state === 'sleep'; }
  pet() { this.purr = 2.4; this.state = 'sit'; this.t = 3; this.v = 0; }
  treat() { this.purr = 5; this.eat = 2.5; this.state = 'sit'; this.t = 6; this.v = 0; }
  step(dt, home, who, rects) {
    const r = this.rng, lawn = home.lawn;
    if (this.state === 'sleep') {   // curled up in the basket by the stove until the time is up
      if (this.purr > 0) this.state = 'sit'; else { this.t -= dt; this.v = 0; if (this.t <= 0) { this.state = 'sit'; this.t = 2; } return; }
    }
    this.purr = Math.max(0, this.purr - dt); this.eat = Math.max(0, (this.eat || 0) - dt); this.t -= dt;
    const dp = Math.hypot(who.x - this.x, who.z - this.z);
    if (this.purr > 0) { this.a = Math.atan2(who.x - this.x, who.z - this.z); return; }
    if (this.t <= 0) {
      // a cat's choice: mostly sit, sometimes stroll, often come to say hello
      const k = r.next();
      if ((home.food || home.hungry) && r.next() < 0.85) { this.state = 'bowl'; this.t = 10; }   // supper first
      else if (home.bed && r.next() < (home.winter ? 0.7 : 0.2)) { this.state = 'toBed'; this.t = 8; }
      else if (dp < 4 && k < 0.45) { this.state = 'come'; this.t = 4; }
      else if (k < 0.75) { this.state = 'walk'; this.t = r.range(2, 4); this.tx = r.range(-lawn.hx + 1, lawn.hx - 1); this.tz = r.range(-lawn.hz + 0.6, lawn.hz - 0.6); }
      else { this.state = 'sit'; this.t = r.range(2, 5); }
    }
    let tx = this.tx, tz = this.tz, speed = 0;
    if (this.state === 'toBed') { tx = home.bed.x; tz = home.bed.z; const db = Math.hypot(tx - this.x, tz - this.z); speed = db > 0.12 ? 0.8 : 0;
      if (!speed) { this.state = 'sleep'; this.t = r.range(12, 30); this.x = tx; this.z = tz; this.a = 1.2; } }
    if (this.state === 'bowl' && home.bowl) {   // to the bowl: eat if there is food, else sit there and wait
      tx = home.bowl.x; tz = home.bowl.z + 0.38; const db = Math.hypot(tx - this.x, tz - this.z); speed = db > 0.12 ? 0.9 : 0;
      if (!speed) { this.a = Math.PI; if (home.food) { this.eat = 3; this.ate = true; this.state = 'sit'; this.t = 4; } else { this.state = 'waitBowl'; this.t = r.range(5, 9); } }
    }
    if (this.state === 'waitBowl') { this.a = Math.PI; if (home.food) { this.state = 'bowl'; } else if (r.next() < dt * 0.12) this.meow = true; }
    if (this.state === 'come') { tx = who.x; tz = who.z; speed = dp > 0.75 ? 1.1 : 0; if (dp <= 0.75) { this.state = 'sit'; this.t = r.range(3, 6); } }
    else if (this.state === 'walk') { speed = Math.hypot(tx - this.x, tz - this.z) > 0.2 ? 0.7 : 0; if (!speed) { this.state = 'sit'; this.t = r.range(2, 5); } }
    if (speed > 0) {
      const want = Math.atan2(tx - this.x, tz - this.z), d = B.math.wrapAngle(want - this.a);
      this.a += B.math.clamp(d, -dt * 6, dt * 6);
    }
    this.v = B.math.lerp(this.v, speed, 1 - Math.exp(-dt * 6));
    this.x += Math.sin(this.a) * this.v * dt; this.z += Math.cos(this.a) * this.v * dt;
    this.x = B.math.clamp(this.x, -lawn.hx + 0.4, lawn.hx - 0.4); this.z = B.math.clamp(this.z, -lawn.hz + 0.4, lawn.hz - 0.4);
    if (this.state !== 'toBed') B.pushOutRects(this, rects, this.radius);
  }
};
// push a round body out of axis-aligned boxes {x0, z0, x1, z1}
B.pushOutRects = (p, rects, r) => {
  for (const q of rects || []) {
    const cx = B.math.clamp(p.x, q.x0, q.x1), cz = B.math.clamp(p.z, q.z0, q.z1), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
    if (d < r) {
      if (d > 1e-4) { p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
      else { const o = [p.x - q.x0, q.x1 - p.x, p.z - q.z0, q.z1 - p.z], m = Math.min(...o);
        if (m === o[0]) p.x = q.x0 - r; else if (m === o[1]) p.x = q.x1 + r; else if (m === o[2]) p.z = q.z0 - r; else p.z = q.z1 + r; }
    }
  }
};
