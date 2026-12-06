// render/meshes.js — builds vertex arrays (CPU) from LevelData. Layout per vertex:
// pos3, normal3, colour3, material1 (0 painted colour, 1 foliage, 2 bark, 3 wood, 4 stone).
B.meshes = (() => {
  const { norm3, cross, sub3, lerp } = B.math;
  let rnd = Math.random;   // replaced by a seeded generator per object
  function Mesh() { this.v = []; }
  Mesh.prototype.tri = function (a, b, c, n, col, mat) {
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], mat);
  };
  Mesh.prototype.triN = function (P, N, col, mat) {
    for (let i = 0; i < 3; i++) this.v.push(P[i][0], P[i][1], P[i][2], N[i][0], N[i][1], N[i][2], col[0], col[1], col[2], mat);
  };
  Mesh.prototype.quad = function (a, b, c, d, col, mat) {
    const n = norm3(cross(sub3(b, a), sub3(c, a)));
    this.tri(a, b, c, n, col, mat); this.tri(a, c, d, n, col, mat);
  };
  Mesh.prototype.box = function (cx, cy, cz, sx, sy, sz, col, rot = 0, mat = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, y, z) => { x *= sx / 2; y *= sy / 2; z *= sz / 2; return [cx + x * c + z * s, cy + y, cz - x * s + z * c]; };
    const f = [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]];
    for (const q of f) this.quad(P(...q[0]), P(...q[1]), P(...q[2]), P(...q[3]), col, mat);
  };
  // slightly bent, tapering trunk with a couple of branches
  Mesh.prototype.trunk = function (x, z, h, r0, r1, lean) {
    const n = 7, seg = 4;
    const ring = (t) => { const y = t * h, r = lerp(r0, r1, t), ox = lean[0] * t * t, oz = lean[1] * t * t; return [y, r, ox, oz]; };
    for (let j = 0; j < seg; j++) {
      const A = ring(j / seg), B = ring((j + 1) / seg);
      for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283;
        const p = (R, a) => [x + R[2] + Math.cos(a) * R[1] * (1 + 0.12 * Math.sin(a * 3 + x)), R[0], z + R[3] + Math.sin(a) * R[1]];
        this.quad(p(A, a0), p(B, a0), p(B, a1), p(A, a1), [0, 0, 0], 2);
      }
    }
  };
  const ICO = (() => {
    const t = (1 + Math.sqrt(5)) / 2;
    let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm3);
    let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const levels = [{ V, F }];
    for (let s = 0; s < 2; s++) {
      const cache = {}, V2 = V.slice(), F2 = [];
      const mid = (a, b) => { const k = a < b ? a + '_' + b : b + '_' + a; if (cache[k] === undefined) { cache[k] = V2.length; V2.push(norm3([(V2[a][0] + V2[b][0]) / 2, (V2[a][1] + V2[b][1]) / 2, (V2[a][2] + V2[b][2]) / 2])); } return cache[k]; };
      for (const [a, b, c] of F) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); F2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
      V = V2; F = F2; levels.push({ V, F });
    }
    return levels;
  })();
  // lumpy foliage mass; g channel carries "depth" so inner, lower lumps read darker
  Mesh.prototype.blob = function (cx, cy, cz, r, sy, depth, lvl = 2) {
    const { V, F } = ICO[lvl];
    const ph = rnd() * 10, ph2 = rnd() * 10;
    const P = V.map(v => {
      const d = 1 + 0.2 * Math.sin(v[0] * 3.3 + ph) * Math.cos(v[2] * 2.9 - ph) + 0.1 * Math.sin(v[1] * 5 + ph2) + 0.06 * Math.sin(v[0] * 9 + v[2] * 7 + ph2);
      return [cx + v[0] * r * d, cy + v[1] * r * sy * d, cz + v[2] * r * d];
    });
    const N = V.map(v => norm3([v[0], v[1] / sy, v[2]]));
    for (const [a, b, c] of F) this.triN([P[a], P[b], P[c]], [N[a], N[b], N[c]], [0, depth, 0], 1);
  };

  function tree(m, t) {
    const R = new B.Rng(t.seed); rnd = () => R.next();
    const { x, z, s } = t;
    const h = (1.6 + rnd() * 0.6) * s;
    const lean = [(rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.5];
    m.trunk(x, z, h + 0.7 * s, 0.24 * s, 0.12 * s, lean);
    const tx = x + lean[0], tz = z + lean[1], top = h + 0.9 * s;
    // an uneven crown: one main mass plus lumps of different sizes around it
    m.blob(tx, top, tz, 1.6 * s, 0.78, 0.5, 2);
    const k = 5 + Math.floor(rnd() * 3);
    for (let i = 0; i < k; i++) {
      const a = i / k * 6.283 + rnd() * 0.8, d = (1.0 + rnd() * 0.5) * s, up = (rnd() - 0.35) * 0.9 * s;
      m.blob(tx + Math.cos(a) * d, top + up, tz + Math.sin(a) * d, (0.65 + rnd() * 0.5) * s, 0.78, up > 0 ? 0.8 : 0.2, 2);
    }
    m.blob(tx + (rnd() - 0.5) * 0.6, top + 1.05 * s, tz + (rnd() - 0.5) * 0.6, 0.95 * s, 0.75, 0.9, 1);
  }
  function bush(m, b) {
    const R = new B.Rng(b.seed); rnd = () => R.next();
    m.blob(b.x, b.y, b.z, b.r, 0.72, 0.5, 2);
    for (let i = 0; i < 2; i++) m.blob(b.x + (rnd() - 0.5) * b.r * 1.3, b.y + rnd() * 0.2, b.z + (rnd() - 0.5) * b.r, b.r * (0.5 + rnd() * 0.3), 0.75, 0.7, 1);
  }
  function bed(m, b, seed) {
    const R = new B.Rng(seed); rnd = () => R.next();
    const n = Math.round(b.r * 15.5);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283;
      m.box(b.x + Math.cos(a) * b.r, 0.08, b.z + Math.sin(a) * b.r, 0.34 + rnd() * 0.08, 0.16 + rnd() * 0.05, 0.24, [0, 0, 0], -a + (rnd() - 0.5) * 0.3, 4);
    }
    const plants = Math.round(b.r * 5);
    for (let i = 0; i < plants; i++) { const a = i / plants * 6.283 + 0.3, d = b.r * (0.32 + (i % 2) * 0.32); bush(m, { x: b.x + Math.cos(a) * d, y: 0.16, z: b.z + Math.sin(a) * d, r: 0.26, seed: seed + i }); }
    bush(m, { x: b.x, y: 0.3, z: b.z, r: b.r * 0.29, seed: seed + 99 });
    rnd = () => R.next();
    const fl = [[0.75, 0.33, 0.27], [0.88, 0.84, 0.72], [0.82, 0.66, 0.3], [0.5, 0.42, 0.6]];
    const count = Math.round(b.r * b.r * 17);
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * (b.r - 0.35);
      m.box(b.x + Math.cos(a) * d, 0.34 + rnd() * 0.15, b.z + Math.sin(a) * d, 0.09, 0.09, 0.09, fl[i % 4], rnd(), 0);
    }
  }
  function rock(m, k) {
    const R = new B.Rng(k.seed); rnd = () => R.next();
    m.box(k.x, k.r * 0.45, k.z, k.r * 2, k.r * 0.9, k.r * 1.6, [0, 0, 0], rnd() * 3, 4);
    m.box(k.x + k.r * 0.5, k.r * 0.3, k.z + k.r * 0.4, k.r * 1.1, k.r * 0.6, k.r, [0, 0, 0], rnd() * 3, 4);
  }
  function fence(m, L) {
    const wood = [0, 0, 0], fx = L.lawn.hx + 0.15, fz = L.lawn.hz + 0.15, g = L.gate.w / 2;
    const posts = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.5));
      for (let i = 0; i <= n; i++) { const t = i / n; m.box(lerp(x0, x1, t), 0.36, lerp(z0, z1, t), 0.12, 0.72, 0.12, wood, 0, 3); }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, rot = Math.atan2(x1 - x0, z1 - z0);
      m.box(cx, 0.32, cz, 0.05, 0.07, len, wood, rot, 3);
      m.box(cx, 0.58, cz, 0.05, 0.07, len, wood, rot, 3);
    };
    posts(-fx, -fz, fx, -fz); posts(-fx, -fz, -fx, fz); posts(fx, -fz, fx, fz);
    posts(-fx, fz, L.gate.x - g, fz); posts(L.gate.x + g, fz, fx, fz);
    for (const sx of [-1, 1]) m.box(L.gate.x + sx * g, 0.48, fz, 0.16, 0.96, 0.16, wood, 0, 3);
    for (let i = 0; i < 7; i++) m.box(L.gate.x - g + 0.22 + i * 0.26, 0.4, fz, 0.18, 0.6, 0.05, wood, 0, 3);
    m.box(L.gate.x, 0.62, fz + 0.02, L.gate.w - 0.1, 0.08, 0.05, wood, 0, 3);
  }
  // the home inside: plank floor, three walls (the front one is cut away for the camera),
  // the roll-up door open on the right, and whatever furniture is owned
  function room(m, L) {
    const H = L.home, hx = L.lawn.hx, hz = L.lawn.hz, h = H.wallH, t = 0.18, TI = H.tier || 0, T = HOME_LOOK[TI];
    const wall = T.wall, wallLo = T.lo, skirt = T.skirt, trim = T.trim;
    // floor: planks of slightly different shades (parquet in the house), a concrete patch where the mower stands
    for (let k = 0; k < 14; k++) { const z = -hz + (k + 0.5) * (hz * 2 / 14); m.box(-0.3, -0.04, z, hx * 2 - 0.6 + 0.6, 0.1, hz * 2 / 14 - 0.03, T.floor[k % 2], 0, 6); }
    if (TI === 2) for (let k = 0; k < 14; k++) for (let x = -hx + 0.6 + (k % 2) * 0.6; x < hx - 0.3; x += 1.2) m.box(x, 0.012, -hz + (k + 0.5) * (hz * 2 / 14), 0.04, 0.01, hz * 2 / 14 - 0.03, T.floor[(k + 1) % 2], 0, 6);
    m.box(3.75, 0.02, -1.0, 2.3, 0.04, 4.6, [0.56, 0.55, 0.5]);
    // walls with a wainscot stripe and a skirting board
    const P6 = (x, y, z, sx, sy, sz, c) => m.box(x, y, z, sx, sy, sz, c, 0, 6);
    P6(0, h / 2, -hz - t / 2, hx * 2 + t * 2, h, t, wall);
    P6(0, 0.45, -hz + 0.01, hx * 2, 0.9, 0.02, wallLo); P6(0, 0.06, -hz + 0.03, hx * 2, 0.12, 0.04, skirt);
    P6(-hx - t / 2, h / 2, 0, t, h, hz * 2, wall); P6(-hx + 0.01, 0.45, 0, 0.02, 0.9, hz * 2, wallLo); P6(-hx + 0.03, 0.06, 0, 0.04, 0.12, hz * 2, skirt);
    // wallpaper: soft vertical stripes above the wainscot, a rail between
    for (let x = -hx + 0.2; x < hx; x += 0.4) P6(x, 1.65, -hz + 0.015, T.sw, 1.5, 0.01, T.stripe);
    for (let z = -hz + 0.2; z < hz; z += 0.4) P6(-hx + 0.015, 1.65, z, 0.01, 1.5, T.sw, T.stripe);
    P6(0, 0.92, -hz + 0.03, hx * 2, 0.05, 0.04, skirt); P6(-hx + 0.03, 0.92, 0, 0.04, 0.05, hz * 2, skirt);
    P6(0, h, -hz + 0.02, hx * 2, 0.08, 0.06, skirt); P6(-hx + 0.02, h, 0, 0.06, 0.08, hz * 2, skirt);
    // fairy lights along the top of the walls
    const LC = [[1, 0.82, 0.45], [1, 0.62, 0.42], [0.98, 0.9, 0.62]];
    for (let i = 0, x = -hx + 0.15; x < hx - 0.1; x += 0.3, i++) m.box(x, h - 0.12 - 0.06 * Math.abs(Math.sin(i * 0.9)), -hz + 0.06, 0.06, 0.07, 0.06, LC[i % 3], 0, 5);
    for (let i = 0, z = -hz + 0.15; z < hz - 0.1; z += 0.3, i++) m.box(-hx + 0.06, h - 0.12 - 0.06 * Math.abs(Math.sin(i * 0.9)), z, 0.06, 0.07, 0.06, LC[i % 3], 0, 5);
    // right wall with the big door, rolled up, evening or morning light outside
    const dz0 = H.door.z - H.door.w / 2, dz1 = H.door.z + H.door.w / 2;
    m.box(hx + t / 2, h / 2, (-hz + dz0) / 2, t, h, dz0 + hz, wall); m.box(hx + t / 2, h / 2, (dz1 + hz) / 2, t, h, hz - dz1, wall);
    m.box(hx + t / 2, h - 0.25, H.door.z, t, 0.5, H.door.w, wall);
    const slats = H.doors.garage ? 1 : 13;   // roll-up door: a roll at the top when open, down to the floor when shut
    for (let k = 0; k < slats; k++) m.box(hx + 0.02, h - 0.62 - k * 0.145, H.door.z, 0.06, 0.13, H.door.w - 0.04, k % 2 ? [0.42, 0.56, 0.5] : [0.48, 0.62, 0.55]);
    if (H.doors.garage) m.box(hx + 0.12, h - 0.6, H.door.z, 0.2, 0.2, H.door.w - 0.04, [0.4, 0.52, 0.47]);
    for (const z of [dz0, dz1]) m.box(hx, (h - 0.5) / 2, z, 0.22, h - 0.5, 0.12, trim);
    m.box(hx - 0.9, 0.035, H.door.z, 1.6, 0.02, H.door.w - 0.3, [0.72, 0.7, 0.62]);
    // a window on the back wall over the kitchen, with a little sill plant
    m.box(-0.9, 1.65, -hz + 0.02, 1.3, 0.8, 0.04, trim); m.box(-0.9, 1.65, -hz + 0.04, 1.14, 0.64, 0.04, [0.62, 0.78, 0.86]);
    m.box(-0.9, 1.65, -hz + 0.06, 0.04, 0.64, 0.03, trim);
    for (const sx of [-1, 1]) m.box(-0.9 + sx * 0.72, 1.62, -hz + 0.1, 0.26, 0.95, 0.05, T.curtain);
    // a nicer home: a window in the left wall, more green, and in the house a chandelier and a big rug
    if (TI >= 1) {
      m.box(-hx + 0.02, 1.65, -1.0, 0.04, 0.8, 0.9, trim); m.box(-hx + 0.04, 1.65, -1.0, 0.04, 0.64, 0.76, [0.66, 0.8, 0.88]); m.box(-hx + 0.06, 1.65, -1.0, 0.03, 0.64, 0.04, trim);
      for (const sz of [-1, 1]) m.box(-hx + 0.1, 1.62, -1.0 + sz * 0.52, 0.05, 0.95, 0.2, T.curtain);
      for (const [px, pz, pr, sd] of [[hx - 0.45, hz - 0.45, 0.3, 21], [-2.55, -hz + 0.3, 0.22, 27]]) { m.box(px, 0.17, pz, 0.3, 0.34, 0.3, T.pot); bush(m, { x: px, y: 0.52, z: pz, r: pr, seed: sd }); }
      for (const hxp of [0.35, -2.0]) { m.box(hxp, h - 0.25, -hz + 0.25, 0.02, 0.5, 0.02, skirt); m.box(hxp, h - 0.55, -hz + 0.25, 0.2, 0.14, 0.2, T.pot); bush(m, { x: hxp, y: h - 0.62, z: -hz + 0.25, r: 0.16, seed: 33 }); }
    }
    if (TI === 2) {
      for (const [wx, wz] of [[-hx + 0.25, 0.75], [-hx + 0.25, -1.75], [-1.6 - 0.75, -hz + 0.22], [-0.9 + 0.95, -hz + 0.22]]) { m.box(wx, 1.9, wz, 0.08, 0.14, 0.08, [0.85, 0.7, 0.36]); m.box(wx, 2.0, wz, 0.12, 0.08, 0.12, [1, 0.88, 0.6], 0, 5); }   // brass wall lamps
      m.box(1.6, 0.01, 2.0, 2.6, 0.02, 1.6, [0.5, 0.3, 0.32]); m.box(1.6, 0.018, 2.0, 2.3, 0.02, 1.3, [0.78, 0.62, 0.4]); m.box(1.6, 0.024, 2.0, 1.6, 0.02, 0.7, [0.42, 0.5, 0.62]);
    }
    m.box(-0.9, 2.1, -hz + 0.1, 1.8, 0.05, 0.05, skirt);
    // pictures on the walls, a shelf of books over the bed, plants in pots
    const pic = (x, y, z, w, hh, c, side) => { if (side) { m.box(x, y, z, 0.04, hh, w, skirt); m.box(x + 0.02, y, z, 0.02, hh - 0.1, w - 0.1, c); } else { m.box(x, y, z, w, hh, 0.04, skirt); m.box(x, y, z + 0.02, w - 0.1, hh - 0.1, 0.02, c); } };
    pic(-hx + 0.03, 1.7, 1.6, 0.8, 0.55, [0.55, 0.7, 0.5], true); pic(-hx + 0.03, 1.75, 2.6, 0.45, 0.6, [0.9, 0.7, 0.45], true);
    pic(1.05 + 0.6, 1.75, -hz + 0.03, 0.5, 0.4, [0.5, 0.62, 0.78], false);
    if (TI === 2) pic(-hx + 0.03, 1.75, 0.45, 0.5, 0.4, [0.78, 0.55, 0.45], true);
    m.box(-3.85, 1.45, -hz + 0.12, 1.4, 0.05, 0.22, skirt);
    const BK = [[0.6, 0.3, 0.26], [0.3, 0.45, 0.55], [0.82, 0.7, 0.4], [0.4, 0.55, 0.38], [0.7, 0.5, 0.6]];
    for (let i = 0, x = -4.45; i < 9; i++) { const bw = 0.07 + (i % 3) * 0.02, bh = 0.2 + (i * 7 % 5) * 0.03; m.box(x + bw / 2, 1.475 + bh / 2, -hz + 0.12, bw, bh, 0.16, BK[i % 5]); x += bw + 0.01; }
    m.box(-3.15, 1.56, -hz + 0.12, 0.14, 0.18, 0.14, [0.7, 0.4, 0.28]); bush(m, { x: -3.15, y: 1.72, z: -hz + 0.12, r: 0.13, seed: 3 });
    for (const [px, pz, pr] of [[-hx + 0.35, hz - 0.4, 0.34], [0.55, -hz + 0.45, 0]]) if (pr) { m.box(px, 0.2, pz, 0.36, 0.4, 0.36, [0.68, 0.38, 0.26]); bush(m, { x: px, y: 0.62, z: pz, r: pr, seed: 11 }); }
    // the front door into the house (back wall), doormat, coat hooks with a hat
    const E = H.entry, dw = E.w;
    m.box(E.x, 1.0, -hz + 0.03, dw + 0.16, 2.08, 0.05, trim);
    const doorLeaf = (open) => {   // the leaf: in the frame when shut, swung into the room when open
      if (!open) {
        m.box(E.x, 1.0, -hz + 0.06, dw, 2.0, 0.04, [0.56, 0.36, 0.24]);
        for (const yy of [0.5, 1.15]) m.box(E.x, yy, -hz + 0.085, dw - 0.2, 0.5, 0.02, [0.5, 0.32, 0.21]);
        m.box(E.x, 1.68, -hz + 0.085, dw - 0.3, 0.36, 0.02, [1, 0.86, 0.58], 0, 5);
        m.box(E.x + dw / 2 - 0.12, 1.0, -hz + 0.11, 0.06, 0.06, 0.05, [0.85, 0.72, 0.4]);
      } else {
        m.box(E.x, 0.35, -hz + 0.02, dw, 0.7, 0.02, [0.62, 0.72, 0.44], 0, 6); m.box(E.x, 1.35, -hz + 0.02, dw, 1.3, 0.02, [0.86, 0.88, 0.8], 0, 6);   // the yard and sky outside, lit like the room (no glow)
        m.box(E.x + dw / 2 - 0.02, 1.0, -hz + dw / 2 + 0.04, 0.04, 2.0, dw, [0.56, 0.36, 0.24]);
        m.box(E.x + dw / 2 - 0.05, 1.0, -hz + dw - 0.1, 0.05, 0.06, 0.06, [0.85, 0.72, 0.4]);
      }
    };
    doorLeaf(H.doors.entry);
    m.box(E.x, 0.012, -hz + 0.55, 0.9, 0.02, 0.55, [0.55, 0.42, 0.3]); m.box(E.x, 0.02, -hz + 0.55, 0.76, 0.02, 0.42, [0.72, 0.56, 0.34]);
    m.box(E.x - 0.85, 1.55, -hz + 0.05, 0.5, 0.06, 0.05, skirt);
    m.box(E.x - 0.95, 1.38, -hz + 0.11, 0.24, 0.42, 0.1, [0.36, 0.48, 0.56]);                   // a coat
    m.box(E.x - 0.7, 1.5, -hz + 0.14, 0.3, 0.04, 0.24, [0.76, 0.68, 0.45]); m.box(E.x - 0.7, 1.56, -hz + 0.14, 0.16, 0.08, 0.14, [0.76, 0.68, 0.45]);   // straw hat
    // wall calendar above the bed side, job board over the workbench
    const cs = H.spots[0], bs = H.spots[1];
    m.box(cs.x, 1.5, -hz + 0.03, 0.46, 0.56, 0.04, [0.96, 0.93, 0.84]); m.box(cs.x, 1.71, -hz + 0.05, 0.46, 0.14, 0.04, [0.78, 0.3, 0.24]);
    for (let i = 0; i < 3; i++) m.box(cs.x - 0.12 + i * 0.12, 1.45, -hz + 0.05, 0.08, 0.05, 0.02, [0.4, 0.36, 0.42]);
    m.box(bs.x, 1.5, -hz + 0.03, 0.9, 0.62, 0.05, [0.62, 0.44, 0.28]); m.box(bs.x, 1.5, -hz + 0.05, 0.8, 0.52, 0.04, [0.76, 0.6, 0.4]);
    [[-0.22, 0.08, [0.96, 0.92, 0.8]], [0.05, -0.05, [0.98, 0.86, 0.5]], [0.25, 0.1, [0.8, 0.9, 0.95]]].forEach(([dx, dy, c]) => m.box(bs.x + dx, 1.5 + dy, -hz + 0.08, 0.2, 0.24, 0.02, c));
    m.box(3.85, 0.45, -3.35, 1.5, 0.08, 0.5, [0.55, 0.4, 0.26]);                      // workbench
    for (const sx of [-1, 1]) m.box(3.85 + sx * 0.65, 0.22, -3.35, 0.08, 0.44, 0.44, [0.45, 0.32, 0.22]);
    m.box(3.5, 0.55, -3.35, 0.3, 0.12, 0.2, [0.7, 0.3, 0.24]); m.box(4.2, 0.53, -3.3, 0.28, 0.08, 0.12, [0.5, 0.52, 0.5]);
    STY = H.style || {}; FOOD = H.bowl === 'full' && (H.owned.includes('fancyBowl') ? 'fancyBowl' : 'bowl');
    for (const id of H.owned) { const f = B.furniture.item(id); if (f && ITEMS[id]) ITEMS[id](m, f); }
    // empty places where something can be bought: a light taped outline on the floor
    for (const f of B.furniture.forSale(H.owned)) {
      const c = [0.93, 0.86, 0.66], x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2, y = 0.025;
      for (let x = x0; x < x1 - 0.05; x += 0.2) { m.box(Math.min(x + 0.06, x1), y, z0, 0.12, 0.01, 0.04, c); m.box(Math.min(x + 0.06, x1), y, z1, 0.12, 0.01, 0.04, c); }
      for (let z = z0; z < z1 - 0.05; z += 0.2) { m.box(x0, y, Math.min(z + 0.06, z1), 0.04, 0.01, 0.12, c); m.box(x1, y, Math.min(z + 0.06, z1), 0.04, 0.01, 0.12, c); }
    }
  }
  // the three homes (core/homes.js): walls, wainscot, stripes, floor, curtains, pots
  const HOME_LOOK = [
    { wall: [0.88, 0.8, 0.64], lo: [0.78, 0.68, 0.52], stripe: [0.84, 0.72, 0.56], sw: 0.14, skirt: [0.45, 0.32, 0.24], trim: [0.36, 0.46, 0.4], floor: [[0.74, 0.54, 0.37], [0.69, 0.49, 0.33]], curtain: [0.78, 0.36, 0.3], pot: [0.68, 0.38, 0.26] },
    { wall: [0.78, 0.84, 0.68], lo: [0.6, 0.68, 0.52], stripe: [0.88, 0.86, 0.7], sw: 0.1, skirt: [0.5, 0.38, 0.28], trim: [0.92, 0.88, 0.76], floor: [[0.82, 0.64, 0.42], [0.77, 0.58, 0.37]], curtain: [0.44, 0.56, 0.74], pot: [0.82, 0.56, 0.36] },
    { wall: [0.62, 0.7, 0.8], lo: [0.48, 0.38, 0.46], stripe: [0.86, 0.76, 0.5], sw: 0.06, skirt: [0.36, 0.26, 0.24], trim: [0.94, 0.9, 0.8], floor: [[0.58, 0.4, 0.28], [0.52, 0.35, 0.25]], curtain: [0.84, 0.66, 0.36], pot: [0.36, 0.5, 0.62] },
  ];
  // furniture, each built in its slot (see core/furniture.js)
  let STY = {}, FOOD = false;   // the colourings of the room being built; is there food in the bowl
  const kibble = (m, f) => { if (FOOD === f.id) for (let i = 0; i < 7; i++) m.box(f.x + Math.sin(i * 2.4) * 0.05, 0.1 + (i % 3) * 0.012, f.z + Math.cos(i * 2.4) * 0.05, 0.04, 0.03, 0.04, i % 2 ? [0.55, 0.36, 0.2] : [0.66, 0.46, 0.26], i); };
  const pal = id => B.STYLES[id][STY[id] || 0] || B.STYLES[id][0];
  const ITEMS = {
    bed(m, f) {
      const x = f.x, z = f.z, P = pal('bed');
      m.box(x, 0.18, z, f.w, 0.26, f.d, [0.5, 0.36, 0.25]);
      m.box(x, 0.36, z + 0.1, f.w - 0.1, 0.12, f.d - 0.3, [0.92, 0.9, 0.84]);
      m.box(x, 0.43, z + 0.35, f.w - 0.06, 0.06, f.d - 0.75, P[0]);           // blanket
      m.box(x, 0.465, z - 0.38, f.w - 0.04, 0.02, 0.12, P[1]);                          // its turned-down hem
      m.box(x, 0.45, z - f.d / 2 + 0.3, f.w - 0.5, 0.1, 0.32, P[1]);          // pillow
      m.box(x, 0.55, z - f.d / 2 + 0.04, f.w, 0.6, 0.08, [0.45, 0.32, 0.22]);             // headboard
    },
    kitchen(m, f) {
      const x = f.x, z = f.z;
      m.box(x, 0.43, z, f.w, 0.86, f.d, [0.86, 0.84, 0.78]);
      m.box(x, 0.88, z, f.w + 0.04, 0.05, f.d + 0.04, [0.5, 0.4, 0.32]);
      for (let i = 0; i < 3; i++) m.box(x - f.w / 2 + 0.37 + i * 0.73, 0.45, z + f.d / 2 + 0.01, 0.66, 0.7, 0.02, [0.62, 0.74, 0.66]);
      m.box(x + 0.55, 0.92, z, 0.6, 0.04, 0.5, [0.2, 0.2, 0.22]);                          // stove
      for (const dx of [-0.14, 0.14]) m.box(x + 0.55 + dx, 0.95, z, 0.18, 0.02, 0.18, [0.4, 0.38, 0.4]);
      m.box(x - 0.5, 0.91, z, 0.5, 0.03, 0.38, [0.68, 0.7, 0.72]);                           // sink
      m.box(x + 0.2, 1.6, z - 0.15, 0.9, 0.5, 0.35, [0.8, 0.78, 0.72]);                       // wall cupboard
    },
    fridge(m, f) {
      m.box(f.x, 0.92, f.z, f.w, 1.84, f.d, [0.9, 0.92, 0.9]);
      m.box(f.x, 1.22, f.z + f.d / 2 + 0.01, f.w - 0.06, 0.02, 0.02, [0.6, 0.62, 0.62]);
      m.box(f.x + 0.3, 1.0, f.z + f.d / 2 + 0.02, 0.04, 0.3, 0.03, [0.5, 0.52, 0.52]);
      m.box(f.x - 0.1, 1.55, f.z + f.d / 2 + 0.02, 0.18, 0.14, 0.01, [0.95, 0.75, 0.4]);       // a note on the door
    },
    table(m, f) {
      m.box(f.x, 0.74, f.z, f.w, 0.06, f.d, [0.62, 0.45, 0.3]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(f.x + sx * (f.w / 2 - 0.08), 0.36, f.z + sz * (f.d / 2 - 0.08), 0.07, 0.72, 0.07, [0.5, 0.36, 0.24]);
      for (const sx of [-1, 1]) { m.box(f.x + sx * 0.4, 0.45, f.z + f.d / 2 + 0.25, 0.4, 0.05, 0.4, [0.55, 0.4, 0.27]); m.box(f.x + sx * 0.4, 0.22, f.z + f.d / 2 + 0.25, 0.32, 0.44, 0.32, [0.5, 0.36, 0.24]); }
      m.box(f.x + 0.2, 0.81, f.z, 0.16, 0.08, 0.16, [0.9, 0.88, 0.82]);
      m.box(f.x + 0.38, 0.775, f.z + 0.2, 0.36, 0.012, 0.26, [0.92, 0.9, 0.84], 0.2); for (let i = 0; i < 3; i++) m.box(f.x + 0.38, 0.782, f.z + 0.12 + i * 0.07, 0.26, 0.004, 0.025, [0.4, 0.38, 0.42], 0.2);   // the classifieds
      m.box(f.x - 0.25, 0.8, f.z - 0.05, 0.42, 0.05, 0.42, [0.86, 0.74, 0.52]); m.box(f.x - 0.25, 0.83, f.z - 0.05, 0.2, 0.01, 0.12, [0.8, 0.3, 0.24]);   // a delivery box
    },
    stove(m, f) {
      const iron = [0.2, 0.19, 0.22], x = f.x, z = f.z;
      m.box(x, 0.03, z, f.w + 0.3, 0.06, f.d + 0.3, [0, 0, 0], 0, 4);                        // hearth stones
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(x + sx * 0.24, 0.12, z + sz * 0.24, 0.07, 0.16, 0.07, iron);
      m.box(x, 0.5, z, 0.62, 0.62, 0.62, iron);
      m.box(x, 0.84, z, 0.68, 0.06, 0.68, [0.28, 0.27, 0.3]);
      m.box(x + 0.32, 0.48, z, 0.02, 0.36, 0.42, [0.3, 0.28, 0.3]);
      m.box(x + 0.335, 0.46, z, 0.02, 0.26, 0.32, [1, 0.62, 0.25], 0, 5);                   // the fire behind the glass
      m.box(x + 0.34, 0.4, z, 0.02, 0.1, 0.24, [1, 0.85, 0.4], 0, 5);
      m.box(x - 0.05, 1.6, z, 0.16, 1.5, 0.16, iron);                                           // stove pipe
      for (let i = 0; i < 4; i++) m.box(x + 0.05 + (i % 2) * 0.12, 0.08 + Math.floor(i / 2) * 0.12, z + 0.62, 0.11, 0.11, 0.42, [0.55, 0.38, 0.24], 0.1 * i);   // logs
      m.box(x + 0.15, 0.89, z + 0.1, 0.2, 0.08, 0.2, [0.6, 0.62, 0.6]);                        // kettle
    },
    catBed(m, f) {
      const c = [0.7, 0.52, 0.3];
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; m.box(f.x + Math.cos(a) * 0.26, 0.08, f.z + Math.sin(a) * 0.26, 0.12, 0.16, 0.08, c, -a); }
      m.box(f.x, 0.05, f.z, 0.46, 0.06, 0.46, [0.86, 0.5, 0.46]);
    },
    bowl(m, f) { const P = pal('bowl'); m.box(f.x, 0.04, f.z, 0.24, 0.07, 0.24, P[0]); m.box(f.x, 0.08, f.z, 0.16, 0.02, 0.16, P[1]); kibble(m, f); },
    fancyBowl(m, f) { m.box(f.x, 0.05, f.z, 0.3, 0.09, 0.3, [0.3, 0.5, 0.72]); m.box(f.x, 0.1, f.z, 0.22, 0.02, 0.22, [0.85, 0.78, 0.6]); m.box(f.x, 0.06, f.z + 0.16, 0.08, 0.04, 0.02, [0.95, 0.85, 0.4]); kibble(m, f); },
    rug(m, f) {
      const P = pal('rug');
      m.box(f.x, 0.015, f.z, f.w, 0.02, f.d, P[0]);
      m.box(f.x, 0.022, f.z, f.w - 0.3, 0.02, f.d - 0.3, P[1]);
      m.box(f.x, 0.028, f.z, f.w - 0.7, 0.02, f.d - 0.7, P[2]);
    },
    ball(m, f) { m.box(f.x, 0.07, f.z, 0.14, 0.14, 0.14, [0.9, 0.3, 0.3], 0.6); m.box(f.x, 0.07, f.z, 0.15, 0.04, 0.15, [0.98, 0.85, 0.35], 0.6); },
    lamp(m, f) { m.box(f.x, 0.03, f.z, 0.3, 0.06, 0.3, [0.3, 0.28, 0.3]); m.box(f.x, 0.75, f.z, 0.05, 1.45, 0.05, [0.3, 0.28, 0.3]); m.box(f.x, 1.5, f.z, 0.42, 0.3, 0.42, [1, 0.84, 0.52], 0, 5); },
    tv(m, f) {
      m.box(f.x, 0.25, f.z, f.w, 0.5, f.d, [0.45, 0.32, 0.22]);
      m.box(f.x - 0.08, 0.92, f.z, 0.08, 0.72, 1.2, [0.12, 0.12, 0.14]);
      m.box(f.x - 0.03, 0.92, f.z, 0.02, 0.62, 1.1, [0.45, 0.62, 0.78], 0, 5);
    },
    console(m, f) { m.box(f.x, 0.25, f.z, f.w, 0.5, f.d, [0.45, 0.32, 0.22]); m.box(f.x, 0.55, f.z, 0.34, 0.1, 0.4, [0.9, 0.9, 0.92]); m.box(f.x + 0.1, 0.62, f.z + 0.1, 0.12, 0.04, 0.08, [0.2, 0.2, 0.24]); },
    sofa(m, f) {
      const P = pal('sofa'), c = P[0], cl = P[1];
      m.box(f.x, 0.22, f.z, f.w, 0.3, f.d, c);
      m.box(f.x + f.w / 2 - 0.12, 0.55, f.z, 0.24, 0.5, f.d, c);                              // back (faces the TV)
      for (const sz of [-1, 1]) m.box(f.x, 0.42, f.z + sz * (f.d / 2 - 0.1), f.w, 0.24, 0.2, c);
      for (const sz of [-0.42, 0.42]) m.box(f.x - 0.05, 0.4, f.z + sz, f.w - 0.3, 0.1, 0.78, cl);
    },
    scratcher(m, f) {
      m.box(f.x, 0.05, f.z, f.w, 0.1, f.d, [0.76, 0.66, 0.5]);
      m.box(f.x, 0.5, f.z, 0.16, 0.9, 0.16, [0.82, 0.72, 0.5]);
      m.box(f.x, 0.97, f.z, 0.5, 0.06, 0.5, [0.76, 0.66, 0.5]);
      m.box(f.x + 0.15, 0.8, f.z + 0.15, 0.06, 0.12, 0.06, [0.9, 0.3, 0.4]);
    },
    pc(m, f) {
      m.box(f.x, 0.72, f.z, f.w, 0.05, f.d, [0.58, 0.42, 0.28]);
      for (const sx of [-1, 1]) m.box(f.x + sx * (f.w / 2 - 0.05), 0.36, f.z, 0.06, 0.72, f.d - 0.06, [0.48, 0.34, 0.22]);
      m.box(f.x, 1.0, f.z - 0.15, 0.6, 0.4, 0.05, [0.14, 0.14, 0.16]); m.box(f.x, 1.0, f.z - 0.12, 0.54, 0.34, 0.02, [0.45, 0.78, 0.66], 0, 5);
      m.box(f.x, 0.76, f.z + 0.1, 0.45, 0.02, 0.15, [0.2, 0.2, 0.22]);
      m.box(f.x + f.w / 2 - 0.18, 0.25, f.z, 0.2, 0.45, 0.45, [0.2, 0.2, 0.22]);
      m.box(f.x, 0.45, f.z + f.d / 2 + 0.3, 0.42, 0.06, 0.42, [0.3, 0.3, 0.34]); m.box(f.x, 0.22, f.z + f.d / 2 + 0.3, 0.06, 0.44, 0.06, [0.3, 0.3, 0.34]);
    },
  };
  // the house seen from the yard: plastered front, gabled tile roof, the front door and
  // the roll-up garage door (each open or shut), windows with warm light, a lamp, pots
  function house(m, Y) {
    const G = Y.house, x0 = G.x - G.w / 2, x1 = G.x + G.w / 2, z0 = G.z - G.d / 2, z1 = Y.front, h = G.h;
    const wall = [0.86, 0.76, 0.58], wallLo = [0.74, 0.62, 0.46], trim = [0.36, 0.46, 0.4], dark = [0.16, 0.13, 0.14], warm = [1, 0.84, 0.55];
    const roof = [0.62, 0.3, 0.22], roofHi = [0.72, 0.38, 0.27];
    const E = Y.entry, D = Y.garage, DH = 2.0, EH = 2.0;
    m.box(G.x, h / 2, z0 + 0.08, G.w, h, 0.16, wallLo);
    for (const sx of [-1, 1]) m.box(G.x + sx * (G.w / 2 - 0.08), h / 2, G.z, 0.16, h, G.d, wallLo);
    // the front wall in pieces around the two doors
    const cuts = [[E.x - E.w / 2, E.x + E.w / 2, EH], [D.x - D.w / 2, D.x + D.w / 2, DH]].sort((a, b) => a[0] - b[0]);
    let cx = x0;
    for (const [a, b, dh] of cuts) { m.box((cx + a) / 2, h / 2, z1 - 0.08, a - cx, h, 0.16, wall); m.box((a + b) / 2, (h + dh) / 2, z1 - 0.08, b - a, h - dh, 0.16, wall); cx = b; }
    m.box((cx + x1) / 2, h / 2, z1 - 0.08, x1 - cx, h, 0.16, wall);
    m.box(G.x, 0.25, z1 + 0.01, G.w, 0.5, 0.04, wallLo);
    // front door: frame, leaf shut, or open on a warm lit hall
    for (const sx of [-1, 1]) m.box(E.x + sx * (E.w / 2 + 0.04), EH / 2, z1 + 0.02, 0.08, EH, 0.06, trim);
    m.box(E.x, EH + 0.04, z1 + 0.02, E.w + 0.16, 0.08, 0.06, trim);
    if (Y.doors.entry) { m.box(E.x, EH / 2, z1 - 0.3, E.w, EH, 0.04, [0.36, 0.27, 0.22], 0, 6); m.box(E.x - E.w / 2 + 0.02, EH / 2, z1 - E.w / 2, 0.04, EH, E.w, [0.56, 0.36, 0.24]); }
    else { m.box(E.x, EH / 2, z1 - 0.02, E.w, EH, 0.05, [0.56, 0.36, 0.24]); m.box(E.x, 1.68, z1 + 0.01, E.w - 0.3, 0.36, 0.02, warm, 0, 5); m.box(E.x + E.w / 2 - 0.12, 1.0, z1 + 0.02, 0.06, 0.06, 0.05, [0.85, 0.72, 0.4]); }
    m.box(E.x, 0.012, z1 + 0.45, 0.9, 0.02, 0.5, [0.55, 0.42, 0.3]);
    // garage door: rolled up into the box when open (dark inside, lamp glow), slats when shut
    for (const sx of [-1, 1]) m.box(D.x + sx * (D.w / 2 + 0.05), DH / 2, z1 + 0.02, 0.1, DH, 0.08, trim);
    m.box(D.x, DH + 0.12, z1 + 0.04, D.w + 0.2, 0.24, 0.12, [0.4, 0.52, 0.47]);
    if (Y.doors.garage) { m.box(D.x, DH / 2, z1 - 0.6, D.w, DH, 0.04, dark, 0, 6); m.box(D.x, 0.012, z1 - 0.3, D.w, 0.02, 0.6, [0.45, 0.44, 0.4]); }
    else for (let k = 0; k < 14; k++) m.box(D.x, DH - 0.07 - k * 0.143, z1 + 0.01, D.w, 0.13, 0.04, k % 2 ? [0.42, 0.56, 0.5] : [0.48, 0.62, 0.55]);
    m.box(D.x, 0.015, z1 + 1.2, D.w + 0.2, 0.02, 2.4, [0.66, 0.62, 0.54]);                        // the drive
    // two windows with curtains and warm light
    for (const wx of [-4.0, 0.0]) { m.box(wx, 1.45, z1 + 0.02, 1.0, 0.8, 0.04, trim); m.box(wx, 1.45, z1 + 0.04, 0.84, 0.64, 0.02, warm, 0, 5);
      m.box(wx, 1.45, z1 + 0.06, 0.04, 0.64, 0.02, trim); for (const sx of [-1, 1]) m.box(wx + sx * 0.32, 1.48, z1 + 0.07, 0.2, 0.6, 0.02, [0.78, 0.36, 0.3]);
      m.box(wx, 1.02, z1 + 0.12, 1.1, 0.06, 0.18, trim); bush(m, { x: wx, y: 1.14, z: z1 + 0.14, r: 0.18, seed: 5 + wx }); }
    m.box(E.x + 0.75, 1.95, z1 + 0.1, 0.14, 0.18, 0.12, warm, 0, 5);                               // lamp by the door
    // gabled roof along the house, tile courses, a chimney
    const rh = 1.2, ov = 0.3, ry = h + rh;
    for (const sz of [-1, 1]) {
      const a = [x0 - ov, h - 0.1, G.z + sz * (G.d / 2 + ov)], b = [x1 + ov, h - 0.1, G.z + sz * (G.d / 2 + ov)], c = [x1 + ov, ry, G.z], d = [x0 - ov, ry, G.z];
      if (sz > 0) m.quad(a, b, c, d, roofHi); else m.quad(b, a, d, c, roof);
      for (let k = 1; k < 5; k++) { const t = k / 5; m.box(G.x, lerp(h - 0.1, ry, t) + 0.02, G.z + sz * (G.d / 2 + ov) * (1 - t), G.w + ov * 2, 0.04, 0.06, sz > 0 ? [0.6, 0.3, 0.22] : [0.5, 0.24, 0.18]); }
    }
    for (const sx of [-1, 1]) m.tri([G.x + sx * G.w / 2, h, z0], [G.x + sx * G.w / 2, h, z1], [G.x + sx * G.w / 2, ry - 0.05, G.z], [sx, 0, 0], wall, 0);
    m.box(G.x, ry, G.z, G.w + ov * 2, 0.12, 0.16, [0.45, 0.2, 0.16]);
    m.box(-3.4, ry + 0.1, G.z - 0.4, 0.45, 0.9, 0.45, [0.6, 0.4, 0.32]);
    for (const sx of [-1, 1]) { m.box(E.x + sx * 0.8, 0.18, z1 + 0.35, 0.34, 0.36, 0.34, [0.68, 0.38, 0.26]); bush(m, { x: E.x + sx * 0.8, y: 0.52, z: z1 + 0.35, r: 0.3, seed: 9 + sx }); }
  }
  // the whole static scene of a level as one vertex array
  function world(L) {
    const m = new Mesh();
    if (L.home) { room(m, L); return m.v; }
    fence(m, L);
    if (L.yard) house(m, L.yard);
    L.beds.forEach((b, i) => bed(m, b, L.seed * 31 + i));
    for (const t of L.trees) tree(m, t);
    for (const k of L.rocks) rock(m, k);
    for (const b of L.bushes) bush(m, b);
    if (L.pond) {
      const R = new B.Rng(L.seed + 5);
      for (const sx of [-1, 1]) m.box(L.pond.x + sx * (L.pond.rx - 0.6), 0.1, L.pond.z + 1.6, 0.5, 0.22, 0.4, [0, 0, 0], R.next(), 4);
    }
    return m.v;
  }
  // octagonal wheel along the x axis: tyre, side wall and a hub cap
  Mesh.prototype.wheel = function (cx, cy, cz, r, w, tyre, hub) {
    const n = 10, P = (a, x, rr) => [cx + x, cy + Math.sin(a) * rr, cz + Math.cos(a) * rr];
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.283, a1 = (i + 1) / n * 6.283, tread = i % 2 ? tyre : tyre.map(v => v * 0.8);
      this.quad(P(a0, -w / 2, r), P(a0, w / 2, r), P(a1, w / 2, r), P(a1, -w / 2, r), tread, 0);
      for (const sx of [-1, 1]) {
        const x = sx * w / 2, A = P(a0, x, r), Bp = P(a1, x, r), C = [cx + x, cy, cz];
        if (sx > 0) this.tri(C, Bp, A, [1, 0, 0], tyre, 0); else this.tri(C, A, Bp, [-1, 0, 0], tyre, 0);
      }
    }
    for (const sx of [-1, 1]) this.box(cx + sx * (w / 2 + 0.005), cy, cz, 0.012, r * 0.9, r * 0.9, hub);
  };
  // the starter mower: small, boxy, a bit worn
  function mower(P = B.PAINTS[0]) {
    const m = new Mesh();
    const red = P[0], dark = [0.16, 0.17, 0.17], deck = [0.3, 0.33, 0.31];
    m.box(0, 0.2, 0.12, 0.98, 0.14, 1.1, deck);
    m.box(0, 0.44, 0.38, 0.78, 0.3, 0.58, red);
    m.box(0, 0.41, -0.3, 0.86, 0.24, 0.62, red);
    m.box(0, 0.6, 0.38, 0.6, 0.06, 0.4, P[1]);
    m.box(0, 0.5, 0.68, 0.3, 0.09, 0.04, [0.83, 0.75, 0.5]);
    m.box(0, 0.6, -0.3, 0.46, 0.1, 0.42, [0.27, 0.22, 0.18]);
    m.box(0, 0.8, -0.52, 0.46, 0.34, 0.08, [0.27, 0.22, 0.18]);
    m.box(0, 0.72, 0.16, 0.06, 0.34, 0.06, dark);
    m.box(0, 0.88, 0.12, 0.3, 0.04, 0.2, dark);
    for (const s of [-1, 1]) {
      m.box(s * 0.46, 0.16, 0.44, 0.12, 0.32, 0.32, dark);
      m.box(s * 0.48, 0.21, -0.38, 0.16, 0.42, 0.42, dark);
      m.box(s * 0.49, 0.21, -0.38, 0.17, 0.14, 0.14, [0.66, 0.6, 0.46]);
    }
    return m.v;
  }
  // upgrade (bought later): ride-on mower, forward = +z. Hood and engine in front, seat over the rear
  // wheels, grass catcher behind. Built from simple parts, painted by the shader.
  function mowerDeluxe(P = B.PAINTS[0]) {
    const m = new Mesh();
    const red = P[0], redHi = P[1], redLo = P[2];
    const dark = [0.15, 0.15, 0.16], steel = [0.42, 0.44, 0.43], cream = [0.88, 0.8, 0.58], tyre = [0.13, 0.13, 0.14];
    const khaki = [0.5, 0.52, 0.36], khakiLo = [0.38, 0.4, 0.28], seat = [0.22, 0.19, 0.17];
    // chassis and cutting deck with side chute
    m.box(0, 0.24, 0.05, 0.7, 0.1, 1.4, dark);
    m.box(0, 0.14, 0.12, 1.12, 0.1, 0.72, steel);
    m.box(0, 0.19, 0.12, 1.04, 0.04, 0.64, [0.5, 0.52, 0.5]);
    m.box(0.62, 0.15, 0.1, 0.18, 0.08, 0.3, steel, 0.3);
    // engine hood, stepped so it reads as rounded, with grille and headlights
    m.box(0, 0.42, 0.5, 0.66, 0.28, 0.62, red);
    m.box(0, 0.58, 0.46, 0.56, 0.06, 0.52, redHi);
    m.box(0, 0.4, 0.82, 0.58, 0.22, 0.06, redLo);
    for (let i = 0; i < 4; i++) m.box(0, 0.33 + i * 0.05, 0.855, 0.38, 0.018, 0.02, dark);
    for (const sx of [-1, 1]) m.box(sx * 0.22, 0.52, 0.84, 0.1, 0.07, 0.04, [0.98, 0.92, 0.64]);
    m.box(0.14, 0.63, 0.34, 0.07, 0.04, 0.07, cream);           // fuel cap
    m.box(0, 0.3, 0.86, 0.72, 0.06, 0.05, steel);                // bumper
    // dashboard, steering column and a ring-shaped wheel
    m.box(0, 0.58, 0.17, 0.6, 0.18, 0.12, red);
    m.box(0, 0.74, 0.12, 0.05, 0.3, 0.05, dark);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283, a2 = a + 6.283 / 16;
      m.box(Math.sin(a2) * 0.13, 0.9, 0.1 + Math.cos(a2) * 0.13, 0.11, 0.035, 0.035, dark, a2 + Math.PI / 2);
    }
    // rear body with fenders over the big wheels, seat with backrest
    m.box(0, 0.42, -0.36, 0.78, 0.2, 0.66, red);
    for (const sx of [-1, 1]) { m.box(sx * 0.44, 0.52, -0.36, 0.14, 0.06, 0.6, redHi); m.box(sx * 0.44, 0.42, -0.36, 0.14, 0.16, 0.08, redLo); }
    m.box(0, 0.6, -0.32, 0.48, 0.1, 0.44, seat);
    m.box(0, 0.66, -0.32, 0.4, 0.03, 0.36, [0.3, 0.26, 0.22]);
    m.box(0, 0.84, -0.55, 0.46, 0.36, 0.08, seat);
    // wheels: small in front, big at the back
    for (const sx of [-1, 1]) {
      m.wheel(sx * 0.44, 0.17, 0.56, 0.17, 0.14, tyre, cream);
      m.wheel(sx * 0.46, 0.24, -0.38, 0.24, 0.2, tyre, cream);
    }
    // grass catcher bag on a frame behind the seat
    m.box(0, 0.5, -0.86, 0.72, 0.4, 0.42, khaki);
    m.box(0, 0.72, -0.86, 0.74, 0.05, 0.44, khakiLo);
    m.box(0, 0.5, -1.08, 0.66, 0.34, 0.03, khakiLo);
    m.box(0, 0.55, -0.66, 0.5, 0.06, 0.04, steel);
    // exhaust
    m.box(-0.26, 0.7, 0.26, 0.05, 0.16, 0.05, dark);
    // the gardener
    return m.v;
  }
  // walk-behind mowers: a deck on four small wheels, the motor (petrol) or a battery pack
  // (electric) on top, and a long handle back to the gardener's hands
  function pushMower(id, P = B.PAINTS[0]) {
    const m = new Mesh(), dark = [0.16, 0.17, 0.17], steel = [0.5, 0.52, 0.5], tyre = [0.13, 0.13, 0.14], cream = [0.88, 0.8, 0.58];
    m.box(0, 0.16, 0.08, 0.66, 0.14, 0.72, P[0]);
    m.box(0, 0.24, 0.08, 0.56, 0.04, 0.6, P[1]);
    m.box(0, 0.1, 0.08, 0.7, 0.04, 0.76, P[2]);
    if (id === 'electric') { m.box(0, 0.32, 0.08, 0.34, 0.14, 0.34, [0.22, 0.24, 0.26]); m.box(0, 0.4, 0.08, 0.3, 0.03, 0.3, P[1]); m.box(0.1, 0.42, 0.18, 0.05, 0.02, 0.05, [0.6, 0.95, 0.55], 0, 5); }
    else { m.box(0, 0.34, 0.12, 0.3, 0.2, 0.3, dark); m.box(0, 0.46, 0.12, 0.22, 0.05, 0.22, steel); m.box(0.12, 0.4, -0.04, 0.06, 0.06, 0.06, cream); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.wheel(sx * 0.35, 0.1, 0.08 + sz * 0.27, 0.1, 0.06, tyre, cream);
    m.box(0, 0.24, -0.38, 0.4, 0.18, 0.18, [0.5, 0.52, 0.36]);                  // grass bag
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) m.box(sx * 0.2, 0.3 + i * 0.13, -0.32 - i * 0.1, 0.035, 0.16, 0.035, dark);
    m.box(0, 0.92, -0.78, 0.46, 0.04, 0.04, dark); m.box(0, 0.92, -0.78, 0.3, 0.05, 0.05, [0.24, 0.2, 0.18]);
    return m.v;
  }
  // a machine's body with its paint, stickers, spoiler and dirt (look = core/mowers lookOf)
  function mowerBody(id, look = {}) {
    const P = B.PAINTS[look.paint || 0], kind = B.mowers.spec(id).kind;
    const v = kind === 'push' ? pushMower(id, P) : id === 'deluxe' ? mowerDeluxe(P) : mower(P);
    const m = new Mesh(); m.v = v;
    const ride = kind === 'ride', hy = ride ? 0.6 : 0.255, hz = ride ? 0.4 : 0.08, hw = ride ? 0.4 : 0.34;
    if (look.sticker === 1) for (const dx of [-0.1, 0.1]) m.box(dx, hy + 0.012, hz, 0.06, 0.012, ride ? 0.5 : 0.62, [0.97, 0.95, 0.9]);           // racing stripes
    if (look.sticker === 2) for (const sx of [-1, 1]) { m.box(sx * hw, hy - 0.1, hz + 0.1, 0.012, 0.08, 0.2, [0.98, 0.62, 0.2]); m.box(sx * hw, hy - 0.08, hz - 0.06, 0.012, 0.05, 0.16, [0.98, 0.86, 0.3]); }   // flames on the sides
    if (look.sticker === 3) for (const sx of [-1, 1]) { m.box(sx * hw, hy - 0.08, hz, 0.012, 0.12, 0.12, [0.97, 0.95, 0.9], 0.78); m.box(sx * (hw + 0.004), hy - 0.08, hz, 0.012, 0.05, 0.05, [0.98, 0.8, 0.25]); }   // daisies
    if (look.spoiler) {   // a little wing on two posts over the back
      const sz = ride ? (id === 'deluxe' ? -1.12 : -0.62) : -0.5, sy = ride ? 0.98 : 0.5;
      for (const sx of [-0.22, 0.22]) m.box(sx, sy - 0.1, sz, 0.04, 0.2, 0.04, [0.16, 0.17, 0.17]);
      m.box(0, sy, sz, ride ? 0.8 : 0.6, 0.04, 0.16, P[1]); m.box(0, sy + 0.025, sz - 0.07, ride ? 0.8 : 0.6, 0.03, 0.03, P[2]);
    }
    // dirt: colours pulled towards mud, most at the bottom
    const d = Math.round((look.dirt || 0) * 4) / 4;
    if (d > 0) for (let i = 0; i < m.v.length; i += 10) {
      const k = d * (0.25 + 0.5 * Math.max(0, 1 - m.v[i + 1] / 0.7));
      m.v[i + 6] = lerp(m.v[i + 6], 0.36, k); m.v[i + 7] = lerp(m.v[i + 7], 0.3, k); m.v[i + 8] = lerp(m.v[i + 8], 0.2, k);
    }
    return m.v;
  }
  // the gardener seated on each mower model (drawn only while driving)
  function rider(model) {
    const m = new Mesh();
    if (model === 'deluxe') {
    const blue = [0.22, 0.38, 0.44], skin = [0.82, 0.66, 0.52], straw = [0.76, 0.68, 0.45], shirt = [0.8, 0.77, 0.66];
      m.box(0, 0.76, -0.12, 0.34, 0.13, 0.36, blue);
      m.box(0, 1.02, -0.32, 0.38, 0.38, 0.24, blue);
      for (const sx of [-1, 1]) { m.box(sx * 0.22, 0.98, -0.1, 0.1, 0.1, 0.36, shirt); m.box(sx * 0.12, 0.5, 0.05, 0.1, 0.36, 0.1, blue); }
      m.box(0, 1.33, -0.31, 0.26, 0.26, 0.26, skin);
      m.box(0, 1.47, -0.31, 0.54, 0.04, 0.54, straw);
      m.box(0, 1.54, -0.31, 0.28, 0.12, 0.28, straw);
      m.box(0, 1.51, -0.31, 0.3, 0.04, 0.3, [0.55, 0.3, 0.26]);
      } else {
    const blue = [0.22, 0.38, 0.44], skin = [0.82, 0.66, 0.52], straw = [0.76, 0.68, 0.45], shirt = [0.8, 0.77, 0.66];
      m.box(0, 0.72, -0.08, 0.34, 0.13, 0.36, blue);
      m.box(0, 0.98, -0.28, 0.38, 0.38, 0.24, blue);
      for (const s of [-1, 1]) m.box(s * 0.22, 0.95, -0.06, 0.1, 0.1, 0.36, shirt);
      m.box(0, 1.29, -0.27, 0.26, 0.26, 0.26, skin);
      m.box(0, 1.43, -0.27, 0.54, 0.04, 0.54, straw);
      m.box(0, 1.5, -0.27, 0.28, 0.12, 0.28, straw);
      m.box(0, 1.47, -0.27, 0.3, 0.04, 0.3, [0.55, 0.3, 0.26]);
      }
    return m.v;
  }
  // the gardener on foot, facing +z: body and head; legs and arms are separate limbs
  // (walkerLeg, walkerArm, pivoting at hip/shoulder) so they swing while walking
  const WK = { blue: [0.22, 0.38, 0.44], skin: [0.82, 0.66, 0.52], straw: [0.76, 0.68, 0.45], shirt: [0.8, 0.77, 0.66], boot: [0.25, 0.19, 0.15] };
  function walker() {
    const m = new Mesh(), { blue, skin, straw, shirt } = WK;
    m.box(0, 0.86, 0, 0.38, 0.42, 0.24, blue);
    m.box(0, 0.98, 0.01, 0.4, 0.2, 0.25, shirt);
    m.box(0, 1.22, 0, 0.26, 0.26, 0.26, skin);
    m.box(0, 1.36, 0, 0.54, 0.04, 0.54, straw);
    m.box(0, 1.43, 0, 0.28, 0.12, 0.28, straw);
    m.box(0, 1.4, 0, 0.3, 0.04, 0.3, [0.55, 0.3, 0.26]);
    return m.v;
  }
  // one leg hanging from the hip (origin), boot at the bottom
  function walkerLeg() { const m = new Mesh(); m.box(0, -0.31, 0, 0.13, 0.62, 0.15, WK.blue); m.box(0, -0.62, 0.03, 0.14, 0.1, 0.22, WK.boot); return m.v; }
  // one arm hanging from the shoulder (origin): sleeve and hand
  function walkerArm() { const m = new Mesh(); m.box(0, -0.2, 0, 0.1, 0.4, 0.11, WK.shirt); m.box(0, -0.44, 0, 0.09, 0.09, 0.09, WK.skin); return m.v; }
  // both arms held forward on the scythe's grips
  function walkerArmsFwd() { const m = new Mesh(); for (const sx of [-1, 1]) m.box(sx * 0.24, 0.9, 0.14, 0.1, 0.1, 0.34, WK.shirt); return m.v; }
  // the scythe carried across the back, blade up behind the shoulder
  function scytheBack() {
    const m = new Mesh(), wood = [0.55, 0.38, 0.22], steel = [0.72, 0.74, 0.72];
    for (let i = 0; i < 8; i++) m.box(-0.26 + i * 0.075, 0.42 + i * 0.15, -0.17, 0.05, 0.18, 0.05, wood, 0, 0);
    for (let i = 0; i < 5; i++) m.box(0.28 - i * 0.1, 1.52 - i * 0.03 - Math.sin(i * 0.6) * 0.05, -0.18, 0.12, 0.03, 0.05, steel);
    return m.v;
  }
  // the scythe: long wooden snath with a grip, curved steel blade at the bottom
  function scythe() {
    const m = new Mesh(), wood = [0.55, 0.38, 0.22], steel = [0.72, 0.74, 0.72];
    for (let i = 0; i < 6; i++) m.box(0.28 - i * 0.02, 0.95 - i * 0.16, 0.3 + i * 0.03, 0.05, 0.18, 0.05, wood);
    m.box(0.2, 0.75, 0.38, 0.16, 0.04, 0.04, wood);
    for (let i = 0; i < 6; i++) m.box(0.14 - i * 0.13, 0.08, 0.48 + Math.sin(i * 0.5) * 0.1, 0.14, 0.03, 0.06, steel, -0.3 + i * 0.12);
    return m.v;
  }
  // the garage cat: black tuxedo with white chest, paws and muzzle; faces +z, sitting
  function cat() {
    const m = new Mesh(), K = [0.1, 0.09, 0.11], W = [0.95, 0.93, 0.88], P = [0.9, 0.55, 0.58], G = [0.75, 0.85, 0.35];
    m.box(0, 0.17, -0.05, 0.2, 0.2, 0.34, K);                  // body
    m.box(0, 0.22, 0.1, 0.16, 0.2, 0.1, W);                    // white chest
    for (const sx of [-1, 1]) { m.box(sx * 0.06, 0.035, 0.12, 0.06, 0.07, 0.07, W); m.box(sx * 0.07, 0.035, -0.18, 0.07, 0.07, 0.08, W); }
    m.box(0, 0.36, 0.12, 0.19, 0.16, 0.16, K);                 // head
    m.box(0, 0.32, 0.2, 0.1, 0.07, 0.04, W);                   // muzzle
    m.box(0, 0.34, 0.215, 0.03, 0.02, 0.02, P);                // nose
    for (const sx of [-1, 1]) { m.box(sx * 0.055, 0.46, 0.12, 0.05, 0.07, 0.04, K); m.box(sx * 0.05, 0.38, 0.2, 0.035, 0.03, 0.01, G); }
    for (let i = 0; i < 4; i++) m.box(0, 0.1 + i * 0.07, -0.25 - (i < 2 ? i * 0.05 : 0.1 - (i - 2) * 0.02), 0.05, 0.08, 0.05, i === 3 ? W : K);   // tail, white tip
    for (let i = 0; i < m.v.length; i += 10) { m.v[i] *= 1.5; m.v[i + 1] *= 1.5; m.v[i + 2] *= 1.5; }   // a big, well-fed cat
    return m.v;
  }
  // the cat curled up asleep: a low round body, head tucked in, tail around
  function catSleep() {
    const m = new Mesh(), K = [0.1, 0.09, 0.11], W = [0.95, 0.93, 0.88];
    m.box(0, 0.09, 0, 0.36, 0.16, 0.3, K); m.box(0.02, 0.12, 0.02, 0.26, 0.14, 0.22, K);
    m.box(0.14, 0.12, 0.1, 0.16, 0.12, 0.14, K); m.box(0.2, 0.1, 0.15, 0.08, 0.06, 0.06, W);
    for (const sx of [-1, 1]) m.box(0.12 + sx * 0.05, 0.2, 0.08, 0.04, 0.06, 0.04, K);
    for (let i = 0; i < 5; i++) { const a = -1 + i * 0.5; m.box(Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.18 + 0.02, 0.07, 0.06, 0.07, i === 4 ? W : K); }
    for (let i = 0; i < m.v.length; i += 10) { m.v[i] *= 1.5; m.v[i + 1] *= 1.5; m.v[i + 2] *= 1.5; }
    return m.v;
  }
  // the cat's tongue, out while licking (cat space, scaled like the cat)
  function tongue() { const m = new Mesh(); m.box(0, 0.47, 0.335, 0.05, 0.015, 0.07, [0.95, 0.5, 0.56]); m.box(0, 0.465, 0.37, 0.04, 0.015, 0.03, [0.98, 0.6, 0.65]); return m.v; }
  // a little fish-shaped cat treat
  function treat() { const m = new Mesh(), c = [0.92, 0.6, 0.32]; m.box(0, 0.03, 0, 0.12, 0.05, 0.06, c); m.box(-0.08, 0.03, 0, 0.05, 0.06, 0.08, [0.85, 0.5, 0.28]); return m.v; }
  const plane = (x0, z0, x1, z1) => [x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0];
  return { world, cat, catSleep, tongue, treat, mower, mowerDeluxe, mowerBody, rider, walker, walkerLeg, walkerArm, walkerArmsFwd, scythe, scytheBack, plane };
})();
