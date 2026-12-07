'use strict';
// core/meeting.js — meeting Walter in the City (DESIGN 8u, 0.37). On the first City job he is
// already there, leaning on the front fence, watching you mow. When the lawn is done the camera
// comes down close, the mower rolls up beside him and the talk happens right there on the lawn
// (no separate office scene: same level, same meshes, cheap on weak phones). Then "First Season
// complete", and the result card. Rust: `fn spot(g) -> Option<Pos>`, `fn begin(g) -> Vec<Card>`.
B.meeting = {
  pending(g) { const o = g.opts && g.opts.offer; return g.modeName === 'mow' && !!o && o.district === 'city' && !!g.story && g.story.left && !g.story.done; },
  spot(g) {
    if (!(this.pending(g) || g.meet)) return null;
    const L = g.level.lawn, s = g.level.start || { x: 0 };
    return { x: B.math.clamp(s.x + 1.8, -L.hx + 1.2, L.hx - 1.2), z: L.hz + 0.9 };
  },
  // the lawn is done: close up, the mower beside him; returns the talk cards
  begin(g) {
    const u = this.spot(g), L = g.level.lawn, cards = B.districts.finale(g, g.opts.offer); if (!u || !cards) return null;
    g.meet = true; g.control = 'mower';
    const mx = u.x - 1.7, mz = L.hz - 0.7; g.mower.place({ x: mx, z: mz, a: Math.atan2(u.x - mx, u.z - mz) });
    g.focus = { x: u.x - 0.85, z: u.z + 1.3 }; const c = g.camera; c.near = 0.42; c.lift = 0.5; c.flat = 0.7; c.zoom = c.near;
    c.update(0, g.focus.x, g.focus.z, false, { hx: 99, hz: 99 });
    return cards;
  },
  end(g) { g.meet = false; g.focus = null; const c = g.camera; c.near = 1; c.lift = 0; c.flat = 1; },
};
