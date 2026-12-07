// core/tune.js — the garage close-up: the camera comes down beside your own mower; paint,
// stickers, spoiler, engine (core/mowers.js tune), and washing: rub the mower with a finger,
// the dirt comes off with the distance rubbed. Runs on top of `home`.
// Input: input.point {u, v}, input.hold. Rust: `struct TuneScreen { washing, last }`.
B.modes.tune = {
  stillSun: true,
  enter(g) {
    const m = g.mower;
    m.v = 0; g.tuneUI = { washing: false, last: null, t: 0, rubbed: 0 };
    g.focus = { x: m.x, z: m.z + 0.2 }; g.camera.near = 0.24; g.camera.lift = 0.3; g.camera.flat = 0.55;
    g.emit('garage');
  },
  update(g, dt, input) {
    const T = g.tuneUI, G = g.gear; T.t += dt;
    if (!T.washing) { T.last = null; return; }
    const p = input.hold && input.point ? input.point : null;
    if (p && T.last) {
      const d = Math.hypot(p.u - T.last.u, p.v - T.last.v);
      if (d > 0.002) {
        G.dirt = Math.max(0, G.dirt - d * 0.9); T.rubbed += d;
        if (g.rng.chance(0.5)) g.particles.spawn(g.mower.x + g.rng.range(-0.4, 0.4), g.mower.z + g.rng.range(-0.3, 0.5), 0, 0.2, g.rng.chance(0.5) ? [0.95, 0.97, 1] : [0.78, 0.88, 0.98], 2);
        this.refresh(g);
      }
    }
    T.last = p;
    if (G.dirt <= 0.02) { G.dirt = 0; T.washing = false; this.refresh(g); g.emit('clean'); }
  },
  // the renderer reads the mower's look; dirt is shown in steps so meshes are rebuilt rarely
  refresh(g) { g.mower.look = B.mowers.lookOf(g.gear); B.mowers.apply(g.mower, { id: g.gear.id, cond: g.gear.cond, sharp: g.gear.sharp, engine: g.gear.engine, look: g.mower.look }); },
  act(g, what) {
    if (what === 'wash') { g.tuneUI.washing = !g.tuneUI.washing; return true; }
    // the workbench minigames (core/repair.js)
    if (what === 'sharpen') { if (g.gear.sharp >= 0.995) return false; g.tuneUI.washing = false; g.pushMode('repair', 'blade'); return true; }
    if (what === 'fix') { const c = B.mowers.partsCost(g); if (!c || g.cal.money < c) return false; g.tuneUI.washing = false; g.pushMode('repair', 'engine'); return true; }
    if (!B.mowers.tune(g, what)) return false;
    this.refresh(g); return true;
  },
  leave(g) { g.focus = null; g.camera.near = B.homes.camNear(g.level); g.camera.lift = 0; g.camera.flat = 1; g.tuneUI = null; g.popMode(); },
  overview() { return false; },
  exit() { },
};
