// core/repair.js — the two workbench minigames (DESIGN 5), opened from the garage close-up:
//   blade:  draw the whetstone along the blade's edge with a finger. Steady strokes along the
//           edge sharpen the bit of edge under the stone; racing makes sparks and does little.
//   engine: tighten the loose bolts by circling a finger round each one (clockwise), and if
//           the engine is tired, pull out the sooty spark plug and drop the new one in.
// Everything lives on a "card": card units, height 1 (y from -0.5 at the top to 0.5), centred
// on screen, filling 80% of its height. The HUD draws with the same numbers (B.repair.toScreen).
// Input: input.point {u, v} (screen 0..1), input.hold, input.aspect.
// Rust: `struct Whetstone { edge: [f32; 10], .. }`, `struct EngineBench { bolts, plug, .. }`.
B.repair = {
  CARD: 0.8,
  toCard(p, aspect) { return { x: (p.u - 0.5) * aspect / this.CARD, y: (p.v - 0.5) / this.CARD }; },
  // the blade: from X0 to X1, its edge a line at EDGE_Y; the stone must ride within REACH of it
  X0: -0.52, X1: 0.52, EDGE_Y: 0.1, REACH: 0.075, N: 10,
  SPEED: [0.35, 1.8, 2.6],      // card units/s: slower does nothing, the band sharpens, faster sparks
  // the engine bench: bolts at the cover's corners, the plug in the middle, the new plug in a tray
  BOLTS: [[-0.34, -0.22], [0.34, -0.22], [-0.34, 0.2], [0.34, 0.2]],
  PLUG: [0, -0.02], TRAY: [0.58, 0.02], GRAB: 0.085, TURNS: 1.5,
};
B.modes.repair = {
  stillSun: true,
  enter(g, kind) {
    const G = g.gear, r = new B.Rng(g.cal.day * 41 + (kind === 'blade' ? 1 : 2));
    const R = g.repairUI = { kind, t: 0, done: false, doneT: 0, last: null, msg: null, msgT: 0, sparks: [] };
    if (kind === 'blade') {
      // the edge is unevenly dull: worse in the middle where it bites the grass
      R.edge = []; R.sharp0 = G.sharp;
      for (let i = 0; i < B.repair.N; i++) { const mid = 1 - Math.abs(i - 4.5) / 4.5; R.edge.push(B.math.clamp(G.sharp - 0.25 * mid * (1 - G.sharp) - 0.08 * r.next(), 0, 1)); }
      R.stone = null;
    } else {
      // more loose bolts the worse it runs; below 60% the plug is sooty too
      const loose = B.math.clamp(Math.ceil((B.mowers.REPAIR_MAX - G.cond) * 5), 1, 4), order = [0, 1, 2, 3].sort(() => r.next() - 0.5);
      R.bolts = B.repair.BOLTS.map((b, i) => ({ x: b[0], z: b[1], turn: order.indexOf(i) < loose ? 0 : 1, a: r.next() * 6 }));
      R.plug = G.cond < 0.6 ? 'old' : 'ok';            // old -> out -> (new dragged in) ok
      R.held = null; R.px = B.repair.PLUG[0]; R.py = B.repair.PLUG[1];
      R.cost = B.mowers.partsCost(g); R.cond0 = G.cond;
    }
    g.emit('repairStart', kind);
  },
  update(g, dt, input) {
    const R = g.repairUI; R.t += dt; R.msgT = Math.max(0, R.msgT - dt);
    R.sparks = R.sparks.filter(s => (s.t += dt) < 0.4);
    if (R.done) { R.doneT += dt; if (R.doneT > 1.4) this.leave(g); return; }
    const p = input.hold && input.point ? B.repair.toCard(input.point, input.aspect || 2) : null;
    if (R.kind === 'blade') this.stone(g, R, p, dt); else this.bench(g, R, p, dt);
    R.last = p;
  },
  stone(g, R, p, dt) {
    const K = B.repair; R.stone = p;
    if (!p || !R.last || dt <= 0) return;
    const dx = p.x - R.last.x, sp = Math.abs(dx) / dt;
    if (Math.abs(p.y - K.EDGE_Y) > K.REACH || p.x < K.X0 || p.x > K.X1) { if (sp > K.SPEED[0] && Math.abs(p.y - K.EDGE_Y) < K.REACH * 3) this.say(R, 'offEdge'); return; }
    if (sp < K.SPEED[0]) return;
    const i = B.math.clamp(Math.floor((p.x - K.X0) / (K.X1 - K.X0) * K.N), 0, K.N - 1);
    const gain = sp > K.SPEED[2] ? 0.15 : sp > K.SPEED[1] ? 0.6 : 1;
    if (sp > K.SPEED[1]) { R.sparks.push({ x: p.x, y: K.EDGE_Y + 0.02, vx: -Math.sign(dx) * (0.3 + g.rng.next() * 0.4), vy: -0.2 - g.rng.next() * 0.4, t: 0 }); if (sp > K.SPEED[2]) this.say(R, 'tooFast'); }
    const before = R.edge[i];
    R.edge[i] = Math.min(1, R.edge[i] + Math.abs(dx) * 0.9 * gain);
    // the stone is wide: it also touches the neighbours a little
    for (const k of [i - 1, i + 1]) if (k >= 0 && k < K.N) R.edge[k] = Math.min(1, R.edge[k] + Math.abs(dx) * 0.25 * gain);
    if (before < 0.97 && R.edge[i] >= 0.97) g.emit('shine');
    else if ((R.t * 7 | 0) !== ((R.t - dt) * 7 | 0)) g.emit('scrape');
    if (Math.min(...R.edge) >= 0.97) this.finish(g);
  },
  bench(g, R, p, dt) {
    const K = B.repair;
    if (!p) {
      // let go: a plug dropped near the socket goes in; the old one is put aside
      if (R.held === 'new') { if (Math.hypot(R.px - K.PLUG[0], R.py - K.PLUG[1]) < K.GRAB) { R.plug = 'ok'; R.px = K.PLUG[0]; R.py = K.PLUG[1]; g.emit('click'); this.check(g); } else { R.px = K.TRAY[0]; R.py = K.TRAY[1]; } }
      if (R.held === 'old') { if (Math.hypot(R.px - K.PLUG[0], R.py - K.PLUG[1]) > K.GRAB * 1.6) { R.plug = 'out'; R.px = K.TRAY[0]; R.py = K.TRAY[1]; g.emit('click'); } else { R.px = K.PLUG[0]; R.py = K.PLUG[1]; } }
      R.held = null; R.bolt = null; return;
    }
    if (!R.last) {   // a new touch: what is under the finger?
      if (R.plug === 'old' && Math.hypot(p.x - K.PLUG[0], p.y - K.PLUG[1]) < K.GRAB) R.held = 'old';
      else if (R.plug === 'out' && Math.hypot(p.x - K.TRAY[0], p.y - K.TRAY[1]) < K.GRAB * 1.3) R.held = 'new';
      else { const b = R.bolts.find(b => b.turn < 1 && Math.hypot(p.x - b.x, p.y - b.z) < K.GRAB * 1.6); R.bolt = b || null; if (b) R.ang = Math.atan2(p.y - b.z, p.x - b.x); }
      if (!R.held && !R.bolt && R.plug === 'old' && R.bolts.some(b => b.turn < 1)) this.say(R, 'boltsFirst');
    }
    if (R.held) {
      if (R.held === 'old' && R.bolts.some(b => b.turn < 1)) { R.held = null; this.say(R, 'boltsFirst'); return; }
      R.px = p.x; R.py = p.y; return;
    }
    const b = R.bolt; if (!b) return;
    if (Math.hypot(p.x - b.x, p.y - b.z) < 0.012) return;
    const a = Math.atan2(p.y - b.z, p.x - b.x); let d = a - R.ang; R.ang = a;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (d > 0) {            // clockwise on screen (y down) tightens
      b.turn = Math.min(1, b.turn + d / (Math.PI * 2 * K.TURNS)); b.a += d;
      if ((b.turn * 8 | 0) !== ((b.turn - d / (Math.PI * 2 * K.TURNS)) * 8 | 0)) g.emit('ratchet');
      if (b.turn >= 1) { R.bolt = null; g.emit('click'); this.check(g); }
    } else if (d < -0.3) this.say(R, 'clockwise');
  },
  check(g) { const R = g.repairUI; if (R.plug !== 'old' && R.plug !== 'out' && R.bolts.every(b => b.turn >= 1)) this.finish(g); },
  say(R, id) { if (R.msgT <= 0 || R.msg !== id) { R.msg = id; R.msgT = 1.6; } },
  // how far the job got: the share of edge or of the bench steps done
  progress(R) {
    if (R.kind === 'blade') return R.edge.reduce((a, e) => a + e, 0) / R.edge.length;
    const steps = R.bolts.length + (R.cond0 < 0.6 ? 2 : 0), done = R.bolts.reduce((a, b) => a + b.turn, 0) + (R.cond0 < 0.6 ? (R.plug === 'ok' ? 2 : R.plug === 'out' ? 1 : 0) : 0);
    return done / steps;
  },
  finish(g) { const R = g.repairUI; if (R.done) return; R.done = true; R.doneT = 0; this.apply(g, true); g.emit('repaired', R.kind); },
  // what the work did to the machine; leaving half way keeps half the gain (parts are paid
  // once the cover is off: as soon as anything was done)
  apply(g, full) {
    const R = g.repairUI, G = g.gear; if (R.applied) return; R.applied = true;
    if (R.kind === 'blade') G.sharp = full ? 1 : Math.max(G.sharp, R.edge.reduce((a, e) => a + e, 0) / R.edge.length);
    else {
      const f = full ? 1 : this.progress(R); if (f <= 0) return;
      G.cond = R.cond0 + (B.mowers.REPAIR_MAX - R.cond0) * f; g.cal.money -= R.cost;
    }
    B.modes.tune.refresh(g);
  },
  leave(g) { if (g.repairUI && !g.repairUI.done) this.apply(g, false); g.repairUI = null; g.popMode(); },
  overview() { return false; },
  exit() { },
};
