// core/machine.js — wear and running costs of the mower. For now: fuel.
// Petrol burns while the engine runs, more at speed (later: more in tall grass).
// Near empty the engine coughs (loses power); at zero it stops until refuelled.
B.machine = {
  TANK_SECONDS: 200,   // full tank at full speed
  IDLE: 0.15,          // share of the full-speed burn while idling
  step(g, m, dt, load = 1) {
    const before = m.fuel;
    const burn = (this.IDLE + (1 - this.IDLE) * Math.min(1, Math.abs(m.v) / m.maxSpeed)) * load / this.TANK_SECONDS;
    m.fuel = Math.max(0, m.fuel - burn * dt);
    if (before >= 0.25 && m.fuel < 0.25) g.emit('fuelLow');
    if (before > 0 && m.fuel === 0) g.emit('fuelEmpty');
  },
  // 1 = full power; the last few percent the engine sputters
  power(m) { return m.fuel <= 0 ? 0 : Math.min(1, 0.35 + m.fuel / 0.05 * 0.65) * (m.fuel < 0.05 ? 0.75 + 0.25 * Math.sin(m.fuel * 900) : 1); },
};
// Refuel minigame: a real jerry can held in the fingers over the mower's filler neck.
// Space: screen heights (y down), x from 0 to the screen's aspect; the neck is at the bottom
// middle. One finger on the can moves it (the gardener's hand follows, a little heavy);
// a finger on its bottom corner (or a second finger anywhere) tips it. Petrol leaves the
// spout once the can is tipped past the level of what is left inside, flows faster the
// more it is tipped, and falls as drops under gravity: drops that land in the neck go into
// the tank, the rest splash on the bodywork and are lost. A tired arm makes the can tremble.
B.modes.refuel = {
  CAN: 0.6, FLOW: 0.2, G: 2.6, NECK_R: 0.055,
  // the can's shape in its own frame (screen heights, y down, pivot at the centre)
  BODY: { w: 0.24, h: 0.28 }, SPOUT: [-0.2, -0.2], CORNER: [0.1, 0.12],
  enter(g) {
    g.inv.cans--;
    g.refuel = { t: 0, pouring: false, spilled: false, done: false, doneT: 0, can: this.CAN, lost: 0, spilling: false,
      x: 0, y: 0.36, a: 0, va: 0, grab: null, drops: [], stains: [], flow: 0, neck: null, overflow: false, placed: false };
  },
  // can frame -> screen: a > 0 tips it to the left (spout down, the bottom corner up)
  world(r, lx, ly) { const c = Math.cos(r.a), s = Math.sin(r.a); return [r.x + lx * c + ly * s, r.y - lx * s + ly * c]; },
  local(r, px, py) { const c = Math.cos(r.a), s = Math.sin(r.a), dx = px - r.x, dy = py - r.y; return [dx * c - dy * s, dx * s + dy * c]; },
  // where the spout tip is now, and the way it points (up and out to the left on a level can)
  spout(r) {
    const [x, y] = this.world(r, this.SPOUT[0], this.SPOUT[1]), [ex, ey] = this.world(r, this.SPOUT[0] - 0.86, this.SPOUT[1] - 0.5);
    return { x, y, dx: ex - x, dy: ey - y };
  },
  update(g, dt, input) {
    const r = g.refuel, m = g.mower, asp = input.aspect || 16 / 9, M = B.math; r.t += dt;
    g.job.grow = Math.min(1, g.job.grow + dt * 0.8);
    if (!r.placed) { r.placed = true; r.x = asp / 2 + 0.22; r.neck = { x: asp / 2, y: 0.8 }; }
    const N = r.neck;
    // the fingers: the first one on the can holds it; on its bottom corner it tips it
    const F = (input.fingers || []).map(f => ({ id: f.id, x: f.u * asp, y: f.v }));
    if (r.grab && !F.find(f => f.id === r.grab.id)) r.grab = null;
    if (r.tip && !F.find(f => f.id === r.tip.id)) r.tip = null;
    for (const f of F) {
      if ((r.grab && f.id === r.grab.id) || (r.tip && f.id === r.tip.id)) continue;
      const [lx, ly] = this.local(r, f.x, f.y), nearCorner = Math.hypot(lx - this.CORNER[0], ly - this.CORNER[1]) < 0.1;
      if (!r.tip && (nearCorner || r.grab)) r.tip = { id: f.id, ang0: Math.atan2(f.y - r.y, f.x - r.x), a0: r.a };
      else if (!r.grab) r.grab = { id: f.id, ox: r.x - f.x, oy: r.y - f.y };
    }
    let tx = r.x, ty = r.y, ta = 0;
    if (r.grab) { const f = F.find(q => q.id === r.grab.id); tx = f.x + r.grab.ox; ty = f.y + r.grab.oy; }
    if (r.tip) { const f = F.find(q => q.id === r.tip.id), ang = Math.atan2(f.y - r.y, f.x - r.x); ta = r.tip.a0 - M.wrapAngle(ang - r.tip.ang0); }
    else ta = r.grab ? Math.min(r.a, 0.15) : 0;   // let go of the corner: the can rights itself
    tx = M.clamp(tx, 0.2, asp - 0.2); ty = M.clamp(ty, 0.2, N.y - 0.22); ta = M.clamp(ta, -0.3, 1.9);
    // a heavy can: it follows the hand with a little lag; the arm trembles, more while pouring
    const k = 1 - Math.exp(-dt * 10), trem = (0.006 + 0.012 * r.flow / this.FLOW) * Math.min(1.6, 1 + r.t / 25);
    r.x = M.lerp(r.x, tx, k) + trem * Math.sin(r.t * 7.3) * dt * 20; r.y = M.lerp(r.y, ty, k) + trem * Math.sin(r.t * 5.1 + 1) * dt * 12;
    r.a = M.lerp(r.a, ta, 1 - Math.exp(-dt * 8)) + trem * 2 * Math.sin(r.t * 3.7 + 2) * dt * 10;
    // petrol leaves the spout once tipped past what is left inside; faster the more it is tipped
    const fill = r.can / this.CAN, start = 0.35 + (1 - fill) * 0.75;
    r.flow = r.can > 0 && !r.done ? Math.min(1, Math.max(0, (r.a - start) * 1.8)) * this.FLOW : 0;
    r.pouring = r.flow > 0;
    if (r.pouring) {
      const d = Math.min(r.can, r.flow * dt), sp = this.spout(r), v = 0.25 + r.flow;
      r.can -= d;
      r.drops.push({ x: sp.x, y: sp.y, vx: sp.dx * v, vy: sp.dy * v, amt: d });
    }
    // the drops fall; into the neck or onto the bodywork
    r.spilling = false;
    for (let i = r.drops.length - 1; i >= 0; i--) {
      const p = r.drops[i]; p.vy += this.G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.y < N.y) continue;
      r.drops.splice(i, 1);
      if (Math.abs(p.x - N.x) < this.NECK_R && m.fuel < 1) { m.fuel = Math.min(1, m.fuel + p.amt); }
      else {
        r.lost += p.amt; r.spilling = true;
        if (Math.abs(p.x - N.x) < this.NECK_R) r.overflow = true;
        if (r.stains.length < 40 && (r.t * 30 | 0) % 2 === 0) r.stains.push({ x: p.x, y: N.y + 0.02 + ((r.stains.length * 37) % 9) / 100, r: 0.008 + (r.stains.length % 3) * 0.004 });
      }
    }
    r.lostRecent = r.spilling ? 0.6 : Math.max(0, (r.lostRecent || 0) - dt);
    // finished: the can is empty, or the tank is full and nothing is pouring
    if (!r.done && !r.drops.length && (r.can <= 0.0005 || (m.fuel >= 0.98 && !r.pouring) || (m.fuel >= 0.9 && !r.pouring && !r.grab && !r.tip && r.t > 1))) this.finish(g);
    if (r.done) { r.doneT += dt; r.a = M.lerp(r.a, 0, 1 - Math.exp(-dt * 6)); if (r.doneT > 1.4) g.popMode(); }
  },
  // the end: on its own (can empty, tank full) or the player's 'Done' (what is left in the can is not kept)
  finish(g) {
    const r = g.refuel; if (!r || r.done) return;
    for (const p of r.drops) r.lost += p.amt; r.drops = [];
    r.done = true; r.empty = r.can <= 0.0005; r.spilled = r.overflow; g.emit('refuelled');
    if (r.overflow || r.lost > 0.06) { g.job.spills++; g.emit('spill'); }
  },
  overview() { return false; },
  exit(g) { g.refuel = null; },
};
