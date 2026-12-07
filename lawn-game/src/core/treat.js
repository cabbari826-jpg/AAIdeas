// core/treat.js — the treat minigame: the camera comes close to the cat, the player
// holds the treat pouch with a finger (or the mouse) and brings it to the cat's mouth;
// while it is there the cat licks, and the hearts fill up. Runs on top of `home`.
// Input: input.point = {u, v} (0..1 screen, v down) or null, input.hold, input.aspect.
// Rust: `struct TreatGame`, the same projection as the renderer.
B.modes.treat = {
  stillSun: true,
  LICK_TIME: 3.2,     // seconds of licking to finish the pouch
  REACH: 0.09,        // how close to the mouth counts (fraction of screen height)
  enter(g) {
    const c = g.cat;
    c.state = 'sit'; c.t = 99; c.v = 0; c.purr = 0;
    c.a = 0;                                                   // turn to face the camera
    g.treatGame = { t: 0, eaten: 0, licking: false, done: false, doneT: 0, pouch: null, mouth: null };
    g.focus = { x: c.x, z: c.z + 0.15 }; g.camera.near = 0.15; g.camera.lift = 0.34; g.camera.flat = 0.5;
    g.emit('treatStart');
  },
  // where the cat's mouth is on screen (same camera maths as the renderer)
  mouthOnScreen(g, aspect) {
    const M = B.math, cam = g.camera, c = g.cat;
    const vp = M.mul(M.perspective(cam.fov, aspect, 0.5, 120), M.lookAt(cam.pos, cam.target, [0, 1, 0]));
    const p = [c.x + Math.sin(c.a) * 0.33, 0.47, c.z + Math.cos(c.a) * 0.33, 1], o = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) o[i] = vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i] * p[3];
    return { u: (o[0] / o[3] + 1) / 2, v: (1 - o[1] / o[3]) / 2 };
  },
  update(g, dt, input) {
    const T = g.treatGame, c = g.cat;
    T.t += dt; c.state = 'sit'; c.t = 99;
    T.mouth = this.mouthOnScreen(g, input.aspect || 2);
    T.pouch = input.point && input.hold ? { u: input.point.u, v: input.point.v } : null;
    if (T.done) { T.doneT += dt; if (T.doneT > 1.6) this.leave(g, true); return; }
    const near = T.pouch && T.t > 0.8 && Math.hypot((T.pouch.u - T.mouth.u) * (input.aspect || 2), T.pouch.v - T.mouth.v) < this.REACH * 1.6;
    if (near !== T.licking) { T.licking = near; if (near) g.emit('lick'); }
    if (T.licking) {
      T.eaten = Math.min(1, T.eaten + dt / this.LICK_TIME); c.eat = 0.5;
      if (g.rng.chance(0.05)) g.particles.spawn(c.x, c.z + 0.3, 0, 0.3, [0.95, 0.55, 0.6], 2);
      if (T.eaten >= 1) { T.done = true; T.licking = false; g.inv.treats--; c.treat(); g.emit('purr'); }
    }
  },
  // back to the room; an unfinished pouch stays in the bag
  leave(g) { g.focus = null; g.camera.near = B.homes.camNear(g.level); g.camera.lift = 0; g.camera.flat = 1; g.treatGame = null; g.popMode(); },
  overview() { return false; },
  exit() { },
};
