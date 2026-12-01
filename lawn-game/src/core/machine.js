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
// Refuel minigame: hold to pour from the can. Pouring slows near the top so the
// player can stop in time; overfilling spills a little (a small deduction).
B.modes.refuel = {
  FAST: 0.5, SLOW: 0.14, SLOW_AT: 0.82, CAN: 0.6,
  enter(g) { g.inv.cans--; g.refuel = { t: 0, pouring: false, spilled: false, done: false, doneT: 0, can: this.CAN }; },   // one can = 60% of a tank
  update(g, dt, input) {
    const r = g.refuel, m = g.mower; r.t += dt;
    g.job.grow = Math.min(1, g.job.grow + dt * 0.8);
    if (r.done) { r.doneT += dt; if (r.doneT > 0.8) g.popMode(); return; }
    r.pouring = !!input.hold;
    if (r.pouring && r.can > 0) {
      const d = Math.min(r.can, dt * (m.fuel < this.SLOW_AT ? this.FAST : this.SLOW));
      m.fuel += d; r.can -= d;
      if (r.can <= 0) { r.done = true; r.empty = true; g.emit('refuelled'); }
      if (m.fuel > 1) { m.fuel = 1; r.spilled = true; g.job.spills++; g.emit('spill'); r.done = true; }
    } else if (m.fuel >= 0.9) { r.done = true; g.emit('refuelled'); }
  },
  overview() { return false; },
  exit(g) { g.refuel = null; },
};
