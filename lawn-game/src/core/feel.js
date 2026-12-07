'use strict';
// how mowing feels (DESIGN 8n, 0.31): small, pure signals the platform turns into touch and sound.
// - 'chew'  : a light tick every half second while the blades bite fresh grass (haptics only)
// - 'strip' : a satisfying chime when a straight run through uncut grass ends (a strip is done)
// - the last patch: 'finishing' already fires; the platform adds the whoosh and a burst of clippings
B.feel = {
  CHEW: 0.5,       // seconds between ticks while cutting
  STRIP: 5,        // metres of fresh cutting that count as a strip
  IDLE: 0.35,      // seconds without fresh grass that end a strip
  reset(j) { j.feel = { p: 0, run: 0, idle: 0, chew: 0 }; },
  // the last patch: a ring of clippings flies up around the mower
  burst(g, m) { for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, s = g.rng.range(1.2, 2.6); g.particles.spawn(m.x, m.z, Math.cos(a) * s, Math.sin(a) * s, B.CLIP_COLORS[(g.rng.next() * 4) | 0], 2); } },
  // called each play step after the cut: progress now, distance moved this step
  step(g, j, dt, progress, dist) {
    const F = j.feel || (this.reset(j), j.feel), fresh = progress > F.p + 1e-7;
    F.p = progress;
    if (fresh) {
      F.run += dist; F.idle = 0; F.chew += dt;
      if (F.chew >= this.CHEW) { F.chew = 0; g.emit('chew'); }
    } else {
      F.idle += dt; F.chew = 0;
      if (F.idle >= this.IDLE) { if (F.run >= this.STRIP) g.emit('strip', Math.round(F.run)); F.run = 0; }
    }
  },
};
