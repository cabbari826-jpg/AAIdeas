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
// Refuel minigame: hold to pour from the can, and keep the can level. The can sways by
// itself (a heavy can, a tired arm); sliding the finger left/right tilts it back. Tipped
// too far it pours past the funnel: that petrol is lost, the tank gets less. Pouring slows
// near the top; overfilling still spills a little (a small deduction).
B.modes.refuel = {
  FAST: 0.5, SLOW: 0.14, SLOW_AT: 0.82, CAN: 0.6, LEVEL: 0.28,
  enter(g) { g.inv.cans--; g.refuel = { t: 0, pouring: false, spilled: false, done: false, doneT: 0, can: this.CAN, tilt: 0, sway: 0, u0: null, lost: 0, spilling: false }; },
  update(g, dt, input) {
    const r = g.refuel, m = g.mower; r.t += dt;
    g.job.grow = Math.min(1, g.job.grow + dt * 0.8);
    if (r.done) { r.doneT += dt; if (r.doneT > 1.2) g.popMode(); return; }
    r.pouring = !!input.hold;
    // the sway: two slow waves, stronger while pouring; the finger's sideways slide corrects it
    const k = r.pouring ? 1 : 0.4;
    r.sway = k * (0.32 * Math.sin(r.t * 1.3 + 0.7) + 0.2 * Math.sin(r.t * 2.9 + 2.1) + 0.1 * Math.sin(r.t * 5.3));
    const p = input.point;
    if (r.pouring && p) { if (r.u0 == null) r.u0 = p.u; } else r.u0 = null;
    const corr = r.u0 == null || !p ? 0 : B.math.clamp((p.u - r.u0) * 3.2, -0.8, 0.8);
    r.tilt = B.math.lerp(r.tilt, r.sway + corr, 1 - Math.exp(-dt * 8));
    r.spilling = false;
    if (r.pouring && r.can > 0) {
      const d = Math.min(r.can, dt * (m.fuel < this.SLOW_AT ? this.FAST : this.SLOW));
      r.can -= d;
      // tipped past the level band: most of it misses the funnel
      const miss = Math.abs(r.tilt) > this.LEVEL ? Math.min(0.85, (Math.abs(r.tilt) - this.LEVEL) * 3 + 0.4) : 0;
      if (miss > 0) { r.spilling = true; r.lost += d * miss; }
      m.fuel += d * (1 - miss);
      if (r.can <= 0) { r.done = true; r.empty = true; g.emit('refuelled'); }
      if (m.fuel > 1) { m.fuel = 1; r.spilled = true; r.done = true; }
    } else if (m.fuel >= 0.9) { r.done = true; g.emit('refuelled'); }
    if (r.done && (r.spilled || r.lost > 0.06)) { g.job.spills++; g.emit('spill'); }
  },
  overview() { return false; },
  exit(g) { g.refuel = null; },
};
