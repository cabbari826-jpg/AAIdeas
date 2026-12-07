// core/catplay.js — playing with the cat (DESIGN 8a): the camera comes down to the cat and
// the play is with it directly. Two toys, switched with tabs at the top:
//   laser: a red dot a little above the finger (so the finger does not hide it). The cat
//          watches, stalks, wiggles and pounces; a pounce that lands on the dot is a catch.
//   brush: stroke the cat's back from the head to the tail; against the fur it complains.
// Five hearts fill up; then the cat purrs and is happy for the rest of the day.
// Input: input.point {u, v}, input.hold, input.aspect. Rust: `struct CatPlay`, `enum Pounce`.
B.floorAt = (g, u, v, aspect, y = 0) => {   // the point on the floor (height y) under a screen point
  const M = B.math, cam = g.camera, f = M.norm3(M.sub3(cam.target, cam.pos)), r = M.norm3(M.cross(f, [0, 1, 0])), up = M.cross(r, f);
  const t = Math.tan(cam.fov / 2), x = (u * 2 - 1) * t * aspect, yy = (1 - v * 2) * t;
  const d = [f[0] + r[0] * x + up[0] * yy, f[1] + r[1] * x + up[1] * yy, f[2] + r[2] * x + up[2] * yy];
  if (d[1] > -1e-4) return null;
  const k = (y - cam.pos[1]) / d[1];
  return { x: cam.pos[0] + d[0] * k, z: cam.pos[2] + d[2] * k };
};
B.toScreen = (g, x, y, z, aspect) => {   // the other way: world -> screen 0..1 (as the renderer)
  const M = B.math, cam = g.camera, vp = M.mul(M.perspective(cam.fov, aspect, 0.5, 120), M.lookAt(cam.pos, cam.target, [0, 1, 0])), p = [x, y, z, 1], o = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) o[i] = vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i] * p[3];
  return { u: (o[0] / o[3] + 1) / 2, v: (1 - o[1] / o[3]) / 2 };
};
B.modes.catplay = {
  stillSun: true,
  HEARTS: 5,
  LIFT: 0.1,          // the laser dot sits this far above the finger (fraction of screen height)
  CATCH: 0.26,        // a pounce landing this close to the dot catches it (m)
  enter(g) {
    const c = g.cat;
    c.state = 'sit'; c.t = 99; c.v = 0; c.purr = 0;
    g.catPlay = { toy: 'laser', t: 0, joy: 0, done: false, doneT: 0, dot: null, dotS: null, last: null, act: 'watch', actT: 0, crouch: 0, jump: 0, from: null, to: null, catches: 0, msg: null, msgT: 0, brush: null };
    this.toy(g, 'laser');
    g.emit('catPlay');
  },
  // switching toys moves the camera: wide for the laser, close and low for the brush
  toy(g, id) {
    const P = g.catPlay, c = g.cat, L = g.level.lawn; P.toy = id; P.act = 'watch'; P.jump = 0; P.crouch = 0; P.dot = null; P.last = null;
    if (id === 'laser') { P.home = { x: B.math.clamp(c.x, -L.hx + 2.5, L.hx - 2.5), z: B.math.clamp(c.z, -L.hz + 1.5, L.hz - 1.2) }; g.focus = { x: P.home.x, z: P.home.z }; g.camera.near = 0.42; g.camera.lift = 0.1; g.camera.flat = 0.75; }
    else { c.a = Math.PI / 2; g.focus = { x: c.x, z: c.z - 0.45 }; g.camera.near = 0.21; g.camera.lift = 0.15; g.camera.flat = 0.5; }
  },
  update(g, dt, input) {
    const P = g.catPlay, c = g.cat, asp = input.aspect || 2; P.t += dt; P.msgT = Math.max(0, P.msgT - dt);
    c.state = 'sit'; c.t = 99; c.purr = Math.max(0, c.purr - dt);
    if (P.done) { P.doneT += dt; c.purr = Math.max(c.purr, 1); if (g.rng.chance(0.08)) g.particles.spawn(c.x, c.z, 0, 0, g.rng.chance(0.5) ? [0.95, 0.55, 0.6] : [0.98, 0.78, 0.8], 2); }
    const p = input.hold && input.point ? input.point : null;
    if (P.toy === 'laser') this.laser(g, P, c, p, dt, asp); else this.brush(g, P, c, p, dt, asp);
    if (!P.done && P.joy >= 1) { P.done = true; P.doneT = 0; c.happy = g.cal.day; g.emit('purr'); }
  },
  laser(g, P, c, p, dt, asp) {
    const L = g.level.lawn, room = { x0: -L.hx + 0.45, x1: L.hx - 0.45, z0: -L.hz + 0.45, z1: L.hz - 0.45 };
    const prev = P.dot;
    P.dotS = p ? { u: p.u, v: Math.max(0.02, p.v - this.LIFT) } : null;
    P.dot = P.dotS ? B.floorAt(g, P.dotS.u, P.dotS.v, asp) : null;
    if (P.dot) { P.dot.x = B.math.clamp(P.dot.x, room.x0, room.x1); P.dot.z = B.math.clamp(P.dot.z, room.z0, room.z1); }
    P.dotV = P.dot && prev ? Math.hypot(P.dot.x - prev.x, P.dot.z - prev.z) / dt : 0;
    P.actT -= dt;
    const face = (x, z, k) => { const d = B.math.wrapAngle(Math.atan2(x - c.x, z - c.z) - c.a); c.a += B.math.clamp(d, -dt * k, dt * k); };
    let speed = 0;
    if (P.act === 'pounce') {   // a jump in an arc from where it was to where the dot was
      const q = Math.min(1, 1 - P.actT / 0.42);
      c.x = B.math.lerp(P.from.x, P.to.x, q); c.z = B.math.lerp(P.from.z, P.to.z, q); P.jump = Math.sin(q * Math.PI) * 0.32;
      if (q >= 1) {
        P.jump = 0; P.act = 'land'; P.actT = 0.5;
        if (P.dot && Math.hypot(P.dot.x - c.x, P.dot.z - c.z) < this.CATCH) { P.catches++; P.joy = Math.min(1, P.joy + 1 / this.HEARTS); g.emit('pounce'); this.say(P, 'caught'); for (let i = 0; i < 4; i++) g.particles.spawn(c.x, c.z, g.rng.range(-0.5, 0.5), g.rng.range(-0.5, 0.5), [0.95, 0.55, 0.6], 2); }
        else this.say(P, 'missed');
      }
    } else if (P.act === 'land') { if (P.actT <= 0) P.act = 'watch'; }
    else if (!P.dot) { P.act = 'watch'; P.crouch = Math.max(0, P.crouch - dt * 3); }
    else {
      const d = Math.hypot(P.dot.x - c.x, P.dot.z - c.z);
      face(P.dot.x, P.dot.z, 7);
      if (P.act === 'crouch') {   // the wiggle: a moment of stillness, then the leap
        P.crouch = Math.min(1, P.crouch + dt * 4);
        if (d > 1.3) P.act = 'stalk';
        else if (P.actT <= 0) { P.act = 'pounce'; P.actT = 0.42; P.from = { x: c.x, z: c.z }; const k = Math.min(1, (d + 0.05) / d); P.to = { x: c.x + (P.dot.x - c.x) * k, z: c.z + (P.dot.z - c.z) * k }; P.crouch = 0; g.emit('rustle'); }
      } else {
        P.crouch = Math.max(0, P.crouch - dt * 3);
        if (d < 1.05 && d > 0.25 && P.dotV < 1.2) { P.act = 'crouch'; P.actT = 0.45 + 0.5 * g.rng.next(); }
        else if (d > 0.5) { P.act = 'stalk'; speed = d > 2 || P.dotV > 1.5 ? 1.7 : 0.6; }
        else P.act = 'watch';
      }
    }
    c.v = B.math.lerp(c.v, speed, 1 - Math.exp(-dt * 6));
    if (P.act !== 'pounce') { c.x += Math.sin(c.a) * c.v * dt; c.z += Math.cos(c.a) * c.v * dt; }
    c.x = B.math.clamp(c.x, room.x0, room.x1); c.z = B.math.clamp(c.z, room.z0, room.z1);
    if (P.act !== 'pounce') B.pushOutRects(c, g.level.rects, c.radius);
    g.focus.x = B.math.lerp(g.focus.x, B.math.clamp(c.x, P.home.x - 1.5, P.home.x + 1.5), 1 - Math.exp(-dt));   // drift a little with the cat
  },
  // the back from the shoulders to the tail on screen; strokes along it, head to tail
  backOnScreen(g, asp) {
    const c = g.cat, fx = Math.sin(c.a), fz = Math.cos(c.a);
    return { a: B.toScreen(g, c.x + fx * 0.16, 0.42, c.z + fz * 0.16, asp), b: B.toScreen(g, c.x - fx * 0.3, 0.36, c.z - fz * 0.3, asp) };
  },
  brush(g, P, c, p, dt, asp) {
    const S = this.backOnScreen(g, asp); P.back = S;
    P.brush = p;
    if (p && P.last) {
      const ax = (S.b.u - S.a.u) * asp, ay = S.b.v - S.a.v, len = Math.hypot(ax, ay) || 1;
      const px = (p.u - S.a.u) * asp, py = p.v - S.a.v, along = (px * ax + py * ay) / len, off = Math.abs(px * ay - py * ax) / len;
      const mx = (p.u - P.last.u) * asp, my = p.v - P.last.v, mv = (mx * ax + my * ay) / len;
      if (off < 0.07 && along > -0.03 && along < len + 0.03 && Math.abs(mv) > 0.001) {
        if (mv > 0) {
          P.joy = Math.min(1, P.joy + mv * 0.55); c.purr = 0.6;
          if (g.rng.chance(0.35)) { const k = B.math.clamp(along / len, 0, 1); g.particles.spawn(c.x - Math.sin(c.a) * (0.3 * k - 0.16 * (1 - k)), c.z - Math.cos(c.a) * (0.3 * k - 0.16 * (1 - k)), g.rng.range(-0.3, 0.3), g.rng.range(-0.3, 0.3), g.rng.chance(0.6) ? [0.16, 0.15, 0.18] : [0.9, 0.9, 0.88], 1); }
          if ((P.t * 4 | 0) !== ((P.t - dt) * 4 | 0)) g.emit('brush');
        } else if (mv < -0.004) { P.joy = Math.max(0, P.joy - 0.01); this.say(P, 'againstFur'); if (!P.grumble) { P.grumble = true; g.emit('meow'); } }
      }
    }
    if (!p) P.grumble = false;
    P.last = p;
  },
  say(P, id) { P.msg = id; P.msgT = 1.4; },
  leave(g) { g.focus = null; g.camera.near = B.homes.camNear(g.level); g.camera.lift = 0; g.camera.flat = 1; g.catPlay = null; g.cat.state = 'sit'; g.cat.t = 2; g.popMode(); },
  overview() { return false; },
  exit() { },
};
