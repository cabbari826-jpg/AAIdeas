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
  // a client's pool: a stone coping round it, tiled sides, the water (murky until skimmed),
  // a steel ladder at one end and the bucket for the leaves on the edge
  function pool(m, P) {
    const e = 0.28, tile = [0.86, 0.84, 0.78], side = [0.55, 0.74, 0.8];
    m.box(P.x, 0.07, P.z - P.hz - e / 2, P.hx * 2 + e * 2, 0.14, e, tile, 0, 4); m.box(P.x, 0.07, P.z + P.hz + e / 2, P.hx * 2 + e * 2, 0.14, e, tile, 0, 4);
    m.box(P.x - P.hx - e / 2, 0.07, P.z, e, 0.14, P.hz * 2, tile, 0, 4); m.box(P.x + P.hx + e / 2, 0.07, P.z, e, 0.14, P.hz * 2, tile, 0, 4);
    m.box(P.x, 0.03, P.z, P.hx * 2, 0.06, P.hz * 2, side);   // the tiled shell just below the surface shows round the edge
    m.box(P.x, B.POOL_Y, P.z, P.hx * 2 - 0.04, 0.012, P.hz * 2 - 0.04, P.clean ? [0.42, 0.78, 0.86] : [0.42, 0.52, 0.3], 0, 7);
    for (const s of [-0.22, 0.22]) { m.box(P.x - P.hx + 0.25 + s, 0.32, P.z - P.hz - 0.08, 0.04, 0.5, 0.04, [0.78, 0.8, 0.84]); m.box(P.x - P.hx + 0.25 + s, 0.56, P.z - P.hz + 0.04, 0.04, 0.04, 0.24, [0.78, 0.8, 0.84]); }
    const b = P.bucket; m.box(b.x, 0.14, b.z, 0.3, 0.28, 0.3, [0.36, 0.56, 0.72]); m.box(b.x, 0.285, b.z, 0.26, 0.01, 0.26, [0.2, 0.22, 0.26]); m.box(b.x, 0.36, b.z, 0.32, 0.02, 0.02, [0.7, 0.72, 0.76]);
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
  // the home inside, by the plan of the home you live in (core/homes.js): the shell (floor,
  // back and left walls, the right wall with the mower's door; the front wall is cut away
  // for the camera), its inner walls and built-in things, then what all homes share: the
  // front door, the calendar, the job board over the workbench and the owned furniture.
  let TIER = 0;
  function room(m, L) {
    const H = L.home; TIER = H.tier || 0;
    B.furniture.useHome(TIER);
    if (TIER === 1) cottage(m, L); else if (TIER === 2) townHouse(m, L); else garageRoom(m, L);
    shared(m, L);
  }
  const P6 = (m, x, y, z, sx, sy, sz, c) => m.box(x, y, z, sx, sy, sz, c, 0, 6);
  // the starting home: a converted garage, wallpaper and fairy lights, the mower on concrete
  function garageRoom(m, L) {
    const H = L.home, hx = L.lawn.hx, hz = L.lawn.hz, h = H.wallH, t = 0.18, T = HOME_LOOK[0];
    const wall = T.wall, wallLo = T.lo, skirt = T.skirt, trim = T.trim;
    for (let k = 0; k < 14; k++) { const z = -hz + (k + 0.5) * (hz * 2 / 14); m.box(-0.3, -0.04, z, hx * 2 - 0.6 + 0.6, 0.1, hz * 2 / 14 - 0.03, T.floor[k % 2], 0, 6); }
    m.box(3.75, 0.02, -1.0, 2.3, 0.04, 4.6, [0.56, 0.55, 0.5]);
    P6(m, 0, h / 2, -hz - t / 2, hx * 2 + t * 2, h, t, wall);
    P6(m, 0, 0.45, -hz + 0.01, hx * 2, 0.9, 0.02, wallLo); P6(m, 0, 0.06, -hz + 0.03, hx * 2, 0.12, 0.04, skirt);
    P6(m, -hx - t / 2, h / 2, 0, t, h, hz * 2, wall); P6(m, -hx + 0.01, 0.45, 0, 0.02, 0.9, hz * 2, wallLo); P6(m, -hx + 0.03, 0.06, 0, 0.04, 0.12, hz * 2, skirt);
    for (let x = -hx + 0.2; x < hx; x += 0.4) P6(m, x, 1.65, -hz + 0.015, T.sw, 1.5, 0.01, T.stripe);
    for (let z = -hz + 0.2; z < hz; z += 0.4) P6(m, -hx + 0.015, 1.65, z, 0.01, 1.5, T.sw, T.stripe);
    P6(m, 0, 0.92, -hz + 0.03, hx * 2, 0.05, 0.04, skirt); P6(m, -hx + 0.03, 0.92, 0, 0.04, 0.05, hz * 2, skirt);
    P6(m, 0, h, -hz + 0.02, hx * 2, 0.08, 0.06, skirt); P6(m, -hx + 0.02, h, 0, 0.06, 0.08, hz * 2, skirt);
    const LC = [[1, 0.82, 0.45], [1, 0.62, 0.42], [0.98, 0.9, 0.62]];
    for (let i = 0, x = -hx + 0.15; x < hx - 0.1; x += 0.3, i++) m.box(x, h - 0.12 - 0.06 * Math.abs(Math.sin(i * 0.9)), -hz + 0.06, 0.06, 0.07, 0.06, LC[i % 3], 0, 5);
    for (let i = 0, z = -hz + 0.15; z < hz - 0.1; z += 0.3, i++) m.box(-hx + 0.06, h - 0.12 - 0.06 * Math.abs(Math.sin(i * 0.9)), z, 0.06, 0.07, 0.06, LC[i % 3], 0, 5);
    sideWall(m, L, (x, y, z, sx, sy, sz) => m.box(x, y, z, sx, sy, sz, wall), trim);
    rollDoor(m, L, [[0.42, 0.56, 0.5], [0.48, 0.62, 0.55], [0.4, 0.52, 0.47]]);
    m.box(hx - 0.9, 0.035, H.door.z, 1.6, 0.02, H.door.w - 0.3, [0.72, 0.7, 0.62]);
    m.box(-0.9, 1.65, -hz + 0.02, 1.3, 0.8, 0.04, trim); m.box(-0.9, 1.65, -hz + 0.04, 1.14, 0.64, 0.04, [0.62, 0.78, 0.86]);
    m.box(-0.9, 1.65, -hz + 0.06, 0.04, 0.64, 0.03, trim);
    for (const sx of [-1, 1]) m.box(-0.9 + sx * 0.72, 1.62, -hz + 0.1, 0.26, 0.95, 0.05, T.curtain);
    m.box(-0.9, 2.1, -hz + 0.1, 1.8, 0.05, 0.05, skirt);
    const pic = (x, y, z, w, hh, c, side) => { if (side) { m.box(x, y, z, 0.04, hh, w, skirt); m.box(x + 0.02, y, z, 0.02, hh - 0.1, w - 0.1, c); } else { m.box(x, y, z, w, hh, 0.04, skirt); m.box(x, y, z + 0.02, w - 0.1, hh - 0.1, 0.02, c); } };
    pic(-hx + 0.03, 1.7, 1.6, 0.8, 0.55, [0.55, 0.7, 0.5], true); pic(-hx + 0.03, 1.75, 2.6, 0.45, 0.6, [0.9, 0.7, 0.45], true);
    pic(1.05 + 0.6, 1.75, -hz + 0.03, 0.5, 0.4, [0.5, 0.62, 0.78], false);
    m.box(-3.85, 1.45, -hz + 0.12, 1.4, 0.05, 0.22, skirt);
    const BK = [[0.6, 0.3, 0.26], [0.3, 0.45, 0.55], [0.82, 0.7, 0.4], [0.4, 0.55, 0.38], [0.7, 0.5, 0.6]];
    for (let i = 0, x = -4.45; i < 9; i++) { const bw = 0.07 + (i % 3) * 0.02, bh = 0.2 + (i * 7 % 5) * 0.03; m.box(x + bw / 2, 1.475 + bh / 2, -hz + 0.12, bw, bh, 0.16, BK[i % 5]); x += bw + 0.01; }
    m.box(-3.15, 1.56, -hz + 0.12, 0.14, 0.18, 0.14, [0.7, 0.4, 0.28]); bush(m, { x: -3.15, y: 1.72, z: -hz + 0.12, r: 0.13, seed: 3 });
    m.box(-hx + 0.35, 0.2, hz - 0.4, 0.36, 0.4, 0.36, [0.68, 0.38, 0.26]); bush(m, { x: -hx + 0.35, y: 0.62, z: hz - 0.4, r: 0.34, seed: 11 });
    // a garage after all: a pegboard with tools and two old tyres by the bench
    m.box(4.55, 1.0, -hz + 0.03, 0.5, 0.5, 0.03, [0.72, 0.6, 0.44]);
    m.box(4.45, 1.05, -hz + 0.06, 0.04, 0.34, 0.03, [0.5, 0.52, 0.55]); m.box(4.62, 1.02, -hz + 0.06, 0.12, 0.05, 0.03, [0.78, 0.3, 0.24]);
    for (let i = 0; i < 2; i++) m.box(hx - 0.35, 0.11 + i * 0.2, -2.55, 0.5, 0.18, 0.5, [0.16, 0.15, 0.16], 0.4 * i);
  }
  // the right wall in two pieces around the mower's door, a lintel over it, a frame
  function sideWall(m, L, seg, trim) {
    const H = L.home, hx = L.lawn.hx, hz = L.lawn.hz, h = H.wallH, t = 0.18, dz0 = H.door.z - H.door.w / 2, dz1 = H.door.z + H.door.w / 2;
    seg(hx + t / 2, h / 2, (-hz + dz0) / 2, t, h, dz0 + hz); seg(hx + t / 2, h / 2, (dz1 + hz) / 2, t, h, hz - dz1);
    seg(hx + t / 2, h - 0.25, H.door.z, t, 0.5, H.door.w);
    for (const z of [dz0, dz1]) m.box(hx, (h - 0.5) / 2, z, 0.22, h - 0.5, 0.12, trim);
  }
  // a roll-up door: a roll at the top when open, slats down to the floor when shut
  function rollDoor(m, L, C) {
    const H = L.home, hx = L.lawn.hx, h = H.wallH, slats = H.doors.garage ? 1 : 13;
    for (let k = 0; k < slats; k++) m.box(hx + 0.02, h - 0.62 - k * 0.145, H.door.z, 0.06, 0.13, H.door.w - 0.04, k % 2 ? C[0] : C[1]);
    if (H.doors.garage) m.box(hx + 0.12, h - 0.6, H.door.z, 0.2, 0.2, H.door.w - 0.04, C[2]);
  }
  // a window in the back wall (side false) or the left wall (side true): frame, panes, curtains
  function windowAt(m, L, side, c, y, w, hh, frame, curtain, glass = [0.64, 0.8, 0.88]) {
    const hx = L.lawn.hx, hz = L.lawn.hz;
    const at = (a, yy, d, sa, sy, sd, col) => side ? m.box(-hx + d, yy, a, sd, sy, sa, col) : m.box(a, yy, -hz + d, sa, sy, sd, col);
    at(c, y, 0.02, w + 0.16, hh + 0.16, 0.04, frame); at(c, y, 0.04, w, hh, 0.04, glass);
    at(c, y, 0.065, 0.04, hh, 0.03, frame); at(c, y, 0.065, w, 0.04, 0.03, frame);
    at(c, y - hh / 2 - 0.1, 0.1, w + 0.3, 0.05, 0.16, frame);   // the sill
    if (curtain) for (const s of [-1, 1]) at(c + s * (w / 2 + 0.06), y - 0.03, 0.11, 0.24, hh + 0.3, 0.05, curtain);
  }
  // a log wall piece: round logs (a fat middle on a thinner core) with light chinking between
  function logs(m, x, z, len, alongX, y0, y1, C) {
    for (let i = 0, y = y0 + 0.11; y < y1 - 0.02; y += 0.22, i++) {
      const c = C[i % 2];
      if (alongX) { m.box(x, y, z, len, 0.2, 0.2, c, 0, 3); m.box(x, y, z + 0.11, len, 0.12, 0.04, c, 0, 3); m.box(x, y + 0.105, z + 0.08, len, 0.02, 0.04, [0.86, 0.8, 0.66]); }
      else { m.box(x, y, z, 0.2, 0.2, len, c, 0, 3); m.box(x + 0.11, y, z, 0.04, 0.12, len, c, 0, 3); m.box(x + 0.08, y + 0.105, z, 0.04, 0.02, len, [0.86, 0.8, 0.66]); }
    }
  }
  // the cottage: log walls, wide pine boards, a bed alcove, a stone hearth, a plank shed for the mower
  function cottage(m, L) {
    const H = L.home, hx = L.lawn.hx, hz = L.lawn.hz, h = H.wallH, R = B.homes.room(1);
    const LOG = [[0.6, 0.4, 0.25], [0.53, 0.35, 0.21]], trim = [0.4, 0.28, 0.19], check = [0.74, 0.3, 0.26], plank = [0.66, 0.48, 0.3];
    // floor: wide pine boards running towards you; flagstones in the shed
    const shed = R.walls[0].x;
    for (let i = 0, x = -hx; x < shed - 0.01; x += 0.42, i++) { const w = Math.min(0.42, shed - x); m.box(x + w / 2, -0.04, 0, w - 0.03, 0.1, hz * 2, i % 3 === 1 ? [0.76, 0.56, 0.35] : i % 3 ? [0.8, 0.6, 0.38] : [0.73, 0.53, 0.32], 0, 6); }
    m.box((shed + hx) / 2, -0.05, 0, hx - shed, 0.1, hz * 2, [0.42, 0.4, 0.36]);
    for (let i = 0, z = -hz + 0.3; z < hz; z += 0.62, i++) for (let x = shed + 0.35 + (i % 2) * 0.3; x < hx - 0.2; x += 0.66) m.box(x, 0.0, z, 0.58, 0.04, 0.54, [0, 0, 0], (i * 7 + x * 3) % 1 * 0.2 - 0.1, 4);
    // log walls, corner posts, a top plate
    logs(m, 0, -hz - 0.1, hx * 2 + 0.4, true, 0, h, LOG);
    logs(m, -hx - 0.1, 0, hz * 2, false, 0, h, LOG);
    sideWall(m, L, (x, y, z, sx, sy, sz) => logs(m, x - 0.09, z, sz, false, y - sy / 2, y + sy / 2, LOG), trim);
    for (const [px, pz] of [[-hx - 0.1, -hz - 0.1], [hx + 0.1, -hz - 0.1], [-hx - 0.1, hz], [hx + 0.1, hz]]) m.box(px, h / 2, pz, 0.3, h, 0.3, [0.48, 0.33, 0.2], 0, 3);
    m.box(0, h - 0.06, -hz + 0.05, hx * 2, 0.12, 0.14, trim); m.box(-hx + 0.05, h - 0.06, 0, 0.14, 0.12, hz * 2, trim);
    // barn doors to the shed: two plank leaves, swung open against the wall or shut
    const D = H.door, lw = D.w / 2;
    for (const s of [-1, 1]) {
      const hingeZ = D.z + s * D.w / 2;
      if (H.doors.garage) { m.box(hx - 0.04 - lw / 2 + lw / 2, 1.0, hingeZ + s * 0.06, 0.06, 2.0, 0.08, plank); m.box(hx + lw / 2 + 0.05, 1.0, hingeZ + s * 0.04, lw, 2.0, 0.06, plank); m.box(hx + lw / 2 + 0.05, 1.0, hingeZ + s * 0.08, lw - 0.2, 0.1, 0.02, trim); }
      else { m.box(hx + 0.02, 1.0, D.z + s * lw / 2, 0.06, 2.0, lw - 0.02, s > 0 ? plank : [0.62, 0.44, 0.27]); for (const yy of [0.5, 1.0, 1.5]) m.box(hx - 0.02, yy, D.z + s * lw / 2, 0.02, 0.1, lw - 0.1, trim); }
    }
    // the inner walls: the shed's plank half-wall, the log side of the bed alcove with a curtain
    const sw = R.walls[0];
    for (let z = sw.z0 + 0.1; z < sw.z1; z += 0.2) m.box(sw.x, sw.h / 2, z, 0.08, sw.h, 0.18, (z * 10 | 0) % 2 ? plank : [0.6, 0.43, 0.27], 0, 3);
    m.box(sw.x, sw.h + 0.03, (sw.z0 + sw.z1) / 2, 0.14, 0.06, sw.z1 - sw.z0, trim);
    const aw = R.walls[1];
    logs(m, aw.x, (aw.z0 + aw.z1) / 2, aw.z1 - aw.z0, false, 0, 2.0, LOG);
    m.box(aw.x, 2.05, aw.z1 + 0.05, 0.22, 0.12, 0.22, trim);
    m.box((aw.x - hx) / 2, 2.1, aw.z1 + 0.02, -hx - aw.x - 0.2 > 0 ? 0.1 : hx + aw.x, 0.05, 0.05, trim);
    m.box(aw.x - 0.22, 1.2, aw.z1 + 0.06, 0.32, 1.85, 0.06, check); m.box(-hx + 0.24, 1.2, aw.z1 + 0.06, 0.32, 1.85, 0.06, check);   // the alcove's curtains, tied back
    // windows with check curtains: over the kitchen, and in the alcove over the bed
    windowAt(m, L, false, -2.0, 1.7, 1.0, 0.7, trim, check);
    windowAt(m, L, true, -2.62, 1.75, 0.8, 0.6, trim, null);
    bush(m, { x: -2.35, y: 1.35, z: -hz + 0.12, r: 0.1, seed: 41 }); bush(m, { x: -1.65, y: 1.35, z: -hz + 0.12, r: 0.1, seed: 43 });   // herbs on the sill
    // dried herbs hanging from the top plate, a lantern on each wall
    for (let i = 0; i < 5; i++) { const x = -3.0 + i * 0.25; m.box(x, h - 0.3, -hz + 0.2, 0.02, 0.3, 0.02, [0.6, 0.55, 0.4]); m.box(x, h - 0.5, -hz + 0.2, 0.1, 0.16, 0.1, i % 2 ? [0.5, 0.6, 0.36] : [0.62, 0.56, 0.4]); }
    for (const [lx, lz, side] of [[-0.75, -hz + 0.12, false], [-hx + 0.12, 1.3, true], [-hx + 0.12, -0.9, true]]) {
      m.box(lx, 1.85, lz, 0.14, 0.2, 0.14, [0.22, 0.2, 0.2]); m.box(lx, 1.85, lz, 0.1, 0.14, 0.1, [1, 0.8, 0.45], 0, 5); m.box(lx, 1.98, lz, 0.06, 0.06, 0.06, [0.22, 0.2, 0.2]);
    }
    // a braided round rug under the table, a rocking chair by the lamp, a quilt on the chair
    const T = B.furniture.item('table');
    for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283, rr = 1.05 - r * 0.22; m.box(T.x + Math.cos(a) * rr, 0.012 + r * 0.004, T.z + Math.sin(a) * rr * 0.8, 0.42 - r * 0.06, 0.02, 0.22, [[0.66, 0.36, 0.3], [0.86, 0.72, 0.46], [0.42, 0.52, 0.42], [0.72, 0.5, 0.34]][r], -a); }
    const rc = R.solid[0], rx = (rc.x0 + rc.x1) / 2, rz = (rc.z0 + rc.z1) / 2;
    for (const s of [-1, 1]) { m.box(rx + s * 0.28, 0.06, rz, 0.05, 0.08, 0.75, trim, 0, 3); m.box(rx + s * 0.28, 0.42, rz + 0.2, 0.05, 0.7, 0.05, trim); m.box(rx + s * 0.28, 0.75, rz - 0.22, 0.05, 1.3, 0.05, trim); }
    m.box(rx, 0.46, rz + 0.02, 0.6, 0.06, 0.5, plank, 0, 3); m.box(rx, 0.95, rz - 0.22, 0.6, 0.7, 0.05, plank, 0, 3);
    m.box(rx, 0.5, rz, 0.5, 0.04, 0.42, check); m.box(rx, 0.85, rz - 0.19, 0.48, 0.5, 0.03, [0.86, 0.72, 0.46]);
    // the shed: tools on the wall, a log pile, a garden hose
    const sx0 = shed + 0.2;
    for (const [tx, c] of [[sx0 + 0.25, [0.5, 0.36, 0.22]], [sx0 + 0.55, [0.5, 0.36, 0.22]]]) { m.box(tx, 1.15, -hz + 0.08, 0.04, 1.5, 0.04, c); }
    m.box(sx0 + 0.25, 0.45, -hz + 0.08, 0.3, 0.06, 0.06, [0.5, 0.52, 0.55]); m.box(sx0 + 0.55, 0.42, -hz + 0.08, 0.2, 0.26, 0.04, [0.5, 0.52, 0.55]);
    for (let i = 0; i < 6; i++) m.box(hx - 0.45, 0.1 + (i % 3) * 0.18, 0.55 + (i / 3 | 0) * 0.2, 0.7, 0.16, 0.16, i % 2 ? [0.55, 0.38, 0.24] : [0.6, 0.42, 0.27], 0, 3);
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; m.box(hx - 0.2, 1.0 + Math.sin(a) * 0.22, -3.0 + Math.cos(a) * 0.22, 0.04, 0.07, 0.07, [0.36, 0.56, 0.36]); }
    // plants in pots by the door and in the front corner
    m.box(hx - 3.25, 0.17, hz - 0.4, 0.3, 0.34, 0.3, [0.66, 0.4, 0.26]); bush(m, { x: hx - 3.25, y: 0.5, z: hz - 0.4, r: 0.3, seed: 21 });
    m.box(-hx + 0.4, 0.17, hz - 0.4, 0.3, 0.34, 0.3, [0.66, 0.4, 0.26]); bush(m, { x: -hx + 0.4, y: 0.5, z: hz - 0.4, r: 0.26, seed: 25 });
  }
  // the town house: plaster and panelled wainscot, parquet, a bedroom behind an inner wall,
  // a kitchen island, a chandelier over the dining table, a real garage with its own wall
  function townHouse(m, L) {
    const H = L.home, hx = L.lawn.hx, hz = L.lawn.hz, h = H.wallH, t = 0.18, R = B.homes.room(2);
    const wall = [0.66, 0.72, 0.8], panel = [0.93, 0.9, 0.82], panelIn = [0.88, 0.85, 0.77], trim = [0.95, 0.92, 0.85], gold = [0.86, 0.7, 0.36];
    const bedWall = [0.82, 0.7, 0.66], gWall = [0.7, 0.71, 0.7], conc = [0.58, 0.58, 0.56];
    const gx = R.walls[1].x, bx = R.walls[0].x;
    // floors: herringbone parquet in the rooms, concrete in the garage
    for (let k = 0, z = -hz; z < hz; z += 0.3, k++) for (let i = 0, x = -hx + (k % 2) * 0.3; x < hx; x += 0.6, i++) {
      if (x > gx - 0.05 && z < 0) continue;
      m.box(Math.min(x + 0.3, hx - 0.15), -0.04, z + 0.15, 0.6, 0.1, 0.3, (i + k) % 2 ? [0.62, 0.43, 0.3] : [0.56, 0.38, 0.26], (i + k) % 2 ? 0.0 : 0.0, 6);
    }
    for (let k = 0, z = -hz; z < hz; z += 0.3, k++) m.box(0, 0.012, z, hx * 2, 0.006, 0.015, [0.42, 0.29, 0.2], 0, 6);
    m.box((gx + hx) / 2, -0.03, -hz / 2, hx - gx, 0.1, hz, conc); m.box(gx + 0.9 + (hx - gx) / 2 - 0.9, 0.022, -1.9, 1.2, 0.01, 0.8, [0.44, 0.44, 0.43]);   // an oil stain
    m.box((gx + hx) / 2, 0.02, 0.02, hx - gx, 0.04, 0.06, [0.4, 0.4, 0.4]);
    // walls: plaster over a panelled wainscot with a chair rail and crown moulding; the bedroom pink, the garage grey
    const zone = x => x < bx ? bedWall : x > gx ? gWall : wall;
    for (const [x0, x1] of [[-hx, bx], [bx, gx], [gx, hx]]) {
      P6(m, (x0 + x1) / 2, h / 2, -hz - t / 2, x1 - x0, h, t, zone((x0 + x1) / 2));
      if (x0 < gx) { P6(m, (x0 + x1) / 2, 0.46, -hz + 0.01, x1 - x0, 0.92, 0.02, panel); for (let x = x0 + 0.35; x < x1 - 0.2; x += 0.6) P6(m, x, 0.48, -hz + 0.025, 0.46, 0.6, 0.01, panelIn); P6(m, (x0 + x1) / 2, 0.95, -hz + 0.035, x1 - x0, 0.05, 0.05, trim); P6(m, (x0 + x1) / 2, h - 0.05, -hz + 0.05, x1 - x0, 0.1, 0.1, trim); }
    }
    P6(m, -hx - t / 2, h / 2, 0, t, h, hz * 2, bedWall); P6(m, -hx + 0.01, 0.46, 0, 0.02, 0.92, hz * 2, panel);
    for (let z = -hz + 0.35; z < hz - 0.2; z += 0.6) P6(m, -hx + 0.025, 0.48, z, 0.01, 0.6, 0.46, panelIn);
    P6(m, -hx + 0.035, 0.95, 0, 0.05, 0.05, hz * 2, trim); P6(m, -hx + 0.05, h - 0.05, 0, 0.1, 0.1, hz * 2, trim);
    sideWall(m, L, (x, y, z, sx, sy, sz) => m.box(x, y, z, sx, sy, sz, z < 0 ? gWall : wall), [0.5, 0.52, 0.5]);
    rollDoor(m, L, [[0.9, 0.9, 0.88], [0.84, 0.85, 0.84], [0.8, 0.8, 0.8]]);
    // the inner walls: plaster with a door-high opening at the front end
    for (const w of R.walls) {
      const len = w.z1 - w.z0, c = w.kind === 'garage' ? wall : bedWall;
      m.box(w.x, h / 2, (w.z0 + w.z1) / 2, 0.16, h, len, c);
      m.box(w.x + 0.09, 0.46, (w.z0 + w.z1) / 2, 0.02, 0.92, len, w.kind === 'garage' ? gWall : panel);
      m.box(w.x - 0.09, 0.46, (w.z0 + w.z1) / 2, 0.02, 0.92, len, w.kind === 'garage' ? panel : panel);
      m.box(w.x, h / 2, w.z1, 0.22, h, 0.08, trim);
    }
    // bedroom: a rug under the bed, two night stands with lamps, a wardrobe, a bookcase, a window
    const bd = B.furniture.item('bed');
    m.box(bd.x, 0.012, bd.z + 0.5, 2.6, 0.02, 2.2, [0.42, 0.48, 0.62]); m.box(bd.x, 0.018, bd.z + 0.5, 2.3, 0.02, 1.9, [0.82, 0.76, 0.62]);
    for (const q of R.solid.slice(2, 4)) { const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2; m.box(x, 0.28, z, 0.46, 0.56, 0.42, [0.5, 0.33, 0.24]); m.box(x, 0.4, z + 0.21, 0.36, 0.14, 0.02, [0.42, 0.28, 0.2]); m.box(x, 0.66, z, 0.06, 0.2, 0.06, gold); m.box(x, 0.84, z, 0.24, 0.2, 0.24, [1, 0.86, 0.6], 0, 5); }
    const wd = R.solid[1], wdx = (wd.x0 + wd.x1) / 2, wdz = (wd.z0 + wd.z1) / 2;
    m.box(wdx, 1.0, wdz, 0.58, 2.0, 1.6, [0.5, 0.33, 0.24]); for (const s of [-1, 1]) { m.box(wdx + 0.3, 1.05, wdz + s * 0.4, 0.02, 1.7, 0.74, [0.56, 0.38, 0.27]); m.box(wdx + 0.32, 1.05, wdz + s * 0.06, 0.03, 0.2, 0.03, gold); }
    const bc = R.solid[5], bcx = (bc.x0 + bc.x1) / 2, bcz = (bc.z0 + bc.z1) / 2;
    m.box(bcx - 0.05, 0.95, bcz, 0.45, 1.9, 1.6, [0.48, 0.32, 0.23]);
    const BK = [[0.6, 0.3, 0.26], [0.3, 0.45, 0.55], [0.82, 0.7, 0.4], [0.4, 0.55, 0.38], [0.7, 0.5, 0.6], [0.9, 0.86, 0.76]];
    for (let s = 0; s < 4; s++) for (let i = 0, z = bc.z0 + 0.08; z < bc.z1 - 0.12; i++) { const bw = 0.06 + ((i + s) % 3) * 0.025, bh = 0.26 + ((i * 7 + s) % 4) * 0.03; m.box(bcx + 0.12, 0.22 + s * 0.45 + bh / 2, z + bw / 2, 0.2, bh, bw, BK[(i + s * 2) % 6]); z += bw + 0.01; }
    windowAt(m, L, true, -3.0, 1.6, 1.0, 1.0, trim, [0.9, 0.8, 0.82]);
    windowAt(m, L, false, -5.1, 1.85, 0.9, 0.5, trim, null);
    // living room: a mirror over the hearth, pictures on the inner wall, a tall plant
    const st = B.furniture.item('stove');
    m.box(st.x, 1.75, -hz + 0.04, 0.8, 0.7, 0.04, gold); m.box(st.x, 1.75, -hz + 0.07, 0.68, 0.58, 0.02, [0.78, 0.86, 0.9]);
    for (const [pz, c] of [[0.0, [0.55, 0.7, 0.5]], [-1.0, [0.9, 0.7, 0.45]]]) { m.box(bx + 0.1, 1.7, pz, 0.04, 0.55, 0.7, gold); m.box(bx + 0.12, 1.7, pz, 0.02, 0.45, 0.6, c); }
    m.box(gx - 0.45, 0.22, hz - 0.5, 0.4, 0.44, 0.4, [0.36, 0.5, 0.62]); bush(m, { x: gx - 0.45, y: 0.8, z: hz - 0.5, r: 0.42, seed: 61 });
    m.box(bx + 0.4, 0.18, -hz + 0.4, 0.34, 0.36, 0.34, [0.36, 0.5, 0.62]); bush(m, { x: bx + 0.4, y: 0.6, z: -hz + 0.4, r: 0.3, seed: 63 });
    // kitchen: a tiled splash-back, a cooker hood, the island with stools and pendant lamps
    const kt = B.furniture.item('kitchen');
    for (let i = 0; i < 11; i++) for (let j = 0; j < 3; j++) m.box(kt.x - 1.0 + i * 0.2, 1.0 + j * 0.16, -hz + 0.02, 0.18, 0.14, 0.02, (i + j) % 2 ? [0.9, 0.92, 0.9] : [0.72, 0.84, 0.82]);
    windowAt(m, L, false, kt.x - 0.5, 1.75, 0.8, 0.5, trim, null);
    const il = R.solid[0], ix = (il.x0 + il.x1) / 2, iz = (il.z0 + il.z1) / 2;
    m.box(ix, 0.45, iz, il.x1 - il.x0, 0.9, il.z1 - il.z0, [0.36, 0.46, 0.56]); m.box(ix, 0.92, iz, il.x1 - il.x0 + 0.08, 0.05, il.z1 - il.z0 + 0.1, [0.92, 0.9, 0.86]);
    m.box(ix - 0.3, 0.98, iz, 0.3, 0.08, 0.3, [0.72, 0.52, 0.32]); m.box(ix + 0.4, 0.97, iz - 0.05, 0.12, 0.06, 0.12, [0.9, 0.5, 0.3]);
    for (const s of [-0.55, 0, 0.55]) { m.box(ix + s, 0.32, iz + 0.6, 0.06, 0.64, 0.06, [0.25, 0.25, 0.27]); m.box(ix + s, 0.66, iz + 0.6, 0.32, 0.05, 0.32, [0.62, 0.43, 0.3]); }
    for (const s of [-0.5, 0.5]) { m.box(ix + s, 2.1, iz, 0.02, 0.5, 0.02, [0.25, 0.25, 0.27]); m.box(ix + s, 1.82, iz, 0.22, 0.14, 0.22, [1, 0.86, 0.58], 0, 5); }
    // a brass chandelier over the dining table
    const tb = B.furniture.item('table');
    m.box(tb.x, 2.2, tb.z, 0.03, 0.4, 0.03, gold); m.box(tb.x, 1.98, tb.z, 0.7, 0.04, 0.04, gold); m.box(tb.x, 1.98, tb.z, 0.04, 0.04, 0.7, gold);
    for (const [dx, dz] of [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) m.box(tb.x + dx, 2.04, tb.z + dz, 0.08, 0.1, 0.08, [1, 0.9, 0.62], 0, 5);
    // the garage: a pegboard with tools, a steel shelf with boxes and cans, a bulb
    const bn = R.bench.x;
    m.box(bn, 1.25, -hz + 0.03, 1.3, 0.8, 0.03, [0.72, 0.6, 0.44]);
    for (let i = 0; i < 5; i++) m.box(bn - 0.5 + i * 0.25, 1.25, -hz + 0.06, 0.05 + (i % 2) * 0.1, 0.36 - (i % 3) * 0.08, 0.03, [[0.5, 0.52, 0.55], [0.78, 0.3, 0.24], [0.36, 0.5, 0.62]][i % 3]);
    const sh = R.solid[4], shx = (sh.x0 + sh.x1) / 2, shz = (sh.z0 + sh.z1) / 2;
    for (const [dx, dz] of [[-0.35, -0.4], [0.35, -0.4], [-0.35, 0.4], [0.35, 0.4]]) m.box(shx + dx, 0.9, shz + dz, 0.04, 1.8, 0.04, [0.45, 0.47, 0.5]);
    for (let s = 0; s < 4; s++) { m.box(shx, 0.2 + s * 0.48, shz, 0.76, 0.03, 0.86, [0.5, 0.52, 0.55]); m.box(shx - 0.15, 0.36 + s * 0.48, shz, 0.34, 0.28, 0.4, [0.74, 0.6, 0.42]); m.box(shx + 0.2, 0.32 + s * 0.48, shz + 0.15, 0.16, 0.22, 0.16, [[0.78, 0.3, 0.24], [0.36, 0.5, 0.62], [0.4, 0.55, 0.38], [0.86, 0.7, 0.36]][s]); }
    m.box((gx + hx) / 2, h - 0.15, -1.9, 0.12, 0.14, 0.12, [1, 0.94, 0.75], 0, 5);
  }
  // what every home has: the front door with its mat and hooks, the wall calendar, the job
  // board over the workbench, the furniture in its places, taped outlines where things can go
  function shared(m, L) {
    const H = L.home, hz = L.lawn.hz, TI = TIER, R = B.homes.room(TI);
    const skirt = TI === 1 ? [0.4, 0.28, 0.19] : TI === 2 ? [0.95, 0.92, 0.85] : HOME_LOOK[0].skirt, trim = TI === 1 ? [0.4, 0.28, 0.19] : TI === 2 ? [0.95, 0.92, 0.85] : HOME_LOOK[0].trim;
    const E = H.entry, dw = E.w, leaf = TI === 2 ? [0.3, 0.38, 0.5] : [0.56, 0.36, 0.24], leafIn = TI === 2 ? [0.26, 0.33, 0.44] : [0.5, 0.32, 0.21];
    m.box(E.x, 1.0, -hz + 0.03, dw + 0.16, 2.08, 0.05, trim);
    if (!H.doors.entry) {
      m.box(E.x, 1.0, -hz + 0.06, dw, 2.0, 0.04, leaf);
      for (const yy of [0.5, 1.15]) m.box(E.x, yy, -hz + 0.085, dw - 0.2, 0.5, 0.02, leafIn);
      m.box(E.x, 1.68, -hz + 0.085, dw - 0.3, 0.36, 0.02, [1, 0.86, 0.58], 0, 5);
      m.box(E.x + dw / 2 - 0.12, 1.0, -hz + 0.11, 0.06, 0.06, 0.05, [0.85, 0.72, 0.4]);
    } else {
      m.box(E.x, 0.35, -hz + 0.02, dw, 0.7, 0.02, [0.62, 0.72, 0.44], 0, 6); m.box(E.x, 1.35, -hz + 0.02, dw, 1.3, 0.02, [0.86, 0.88, 0.8], 0, 6);   // the yard and sky outside, lit like the room (no glow)
      m.box(E.x + dw / 2 - 0.02, 1.0, -hz + dw / 2 + 0.04, 0.04, 2.0, dw, leaf);
      m.box(E.x + dw / 2 - 0.05, 1.0, -hz + dw - 0.1, 0.05, 0.06, 0.06, [0.85, 0.72, 0.4]);
    }
    m.box(E.x, 0.012, -hz + 0.55, 0.9, 0.02, 0.55, [0.55, 0.42, 0.3]); m.box(E.x, 0.02, -hz + 0.55, 0.76, 0.02, 0.42, [0.72, 0.56, 0.34]);
    const hs = TI === 0 ? -1 : 1;   // the coat hooks: beside the door, on whichever side has wall
    m.box(E.x + hs * 0.85, 1.55, -hz + 0.05, 0.5, 0.06, 0.05, skirt);
    m.box(E.x + hs * 0.95, 1.38, -hz + 0.11, 0.24, 0.42, 0.1, [0.36, 0.48, 0.56]);
    m.box(E.x + hs * 0.7, 1.5, -hz + 0.14, 0.3, 0.04, 0.24, [0.76, 0.68, 0.45]); m.box(E.x + hs * 0.7, 1.56, -hz + 0.14, 0.16, 0.08, 0.14, [0.76, 0.68, 0.45]);
    const cs = H.spots[0], bs = H.spots[1];
    m.box(cs.x, 1.5, -hz + 0.03, 0.46, 0.56, 0.04, [0.96, 0.93, 0.84]); m.box(cs.x, 1.71, -hz + 0.05, 0.46, 0.14, 0.04, [0.78, 0.3, 0.24]);
    for (let i = 0; i < 3; i++) m.box(cs.x - 0.12 + i * 0.12, 1.45, -hz + 0.05, 0.08, 0.05, 0.02, [0.4, 0.36, 0.42]);
    const by = TI === 2 ? 1.95 : 1.5;
    m.box(bs.x, by, -hz + 0.03, 0.9, 0.62, 0.05, [0.62, 0.44, 0.28]); m.box(bs.x, by, -hz + 0.05, 0.8, 0.52, 0.04, [0.76, 0.6, 0.4]);
    [[-0.22, 0.08, [0.96, 0.92, 0.8]], [0.05, -0.05, [0.98, 0.86, 0.5]], [0.25, 0.1, [0.8, 0.9, 0.95]]].forEach(([dx, dy, c]) => m.box(bs.x + dx, by + dy, -hz + 0.08, 0.2, 0.24, 0.02, c));
    const wb = R.bench.x, wz = -hz + 0.25;
    m.box(wb, 0.45, wz, 1.5, 0.08, 0.5, [0.55, 0.4, 0.26]);
    for (const sx of [-1, 1]) m.box(wb + sx * 0.65, 0.22, wz, 0.08, 0.44, 0.44, [0.45, 0.32, 0.22]);
    m.box(wb - 0.35, 0.55, wz, 0.3, 0.12, 0.2, [0.7, 0.3, 0.24]); m.box(wb + 0.35, 0.53, wz + 0.05, 0.28, 0.08, 0.12, [0.5, 0.52, 0.5]);
    STY = H.style || {}; FOOD = H.bowl === 'full' && (H.owned.includes('fancyBowl') ? 'fancyBowl' : 'bowl');
    for (const id of H.owned) { const f = B.furniture.item(id); if (f && ITEMS[id]) ITEMS[id](turned(m, f), Object.assign({}, f, { x: 0, z: 0, w: f.w0, d: f.d0, ox: f.x, oz: f.z })); }
    for (const f of B.furniture.forSale(H.owned)) {
      const c = [0.93, 0.86, 0.66], x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2, y = 0.025;
      for (let x = x0; x < x1 - 0.05; x += 0.2) { m.box(Math.min(x + 0.06, x1), y, z0, 0.12, 0.01, 0.04, c); m.box(Math.min(x + 0.06, x1), y, z1, 0.12, 0.01, 0.04, c); }
      for (let z = z0; z < z1 - 0.05; z += 0.2) { m.box(x0, y, Math.min(z + 0.06, z1), 0.04, 0.01, 0.12, c); m.box(x1, y, Math.min(z + 0.06, z1), 0.04, 0.01, 0.12, c); }
    }
  }
  // a piece of furniture is built round its own centre, then turned and moved to its place
  function turned(m, f) {
    const th = f.r * Math.PI / 2, c = Math.round(Math.cos(th)), s = Math.round(Math.sin(th));
    return { raw: m, box: (x, y, z, sx, sy, sz, col, rot = 0, mat = 0) => m.box(f.x + x * c + z * s, y, f.z - x * s + z * c, sx, sy, sz, col, rot + th, mat) };
  }
  const HOME_LOOK = [
    { wall: [0.88, 0.8, 0.64], lo: [0.78, 0.68, 0.52], stripe: [0.84, 0.72, 0.56], sw: 0.14, skirt: [0.45, 0.32, 0.24], trim: [0.36, 0.46, 0.4], floor: [[0.74, 0.54, 0.37], [0.69, 0.49, 0.33]], curtain: [0.78, 0.36, 0.3], pot: [0.68, 0.38, 0.26] },
  ];
  // furniture, each built in its slot (see core/furniture.js)
  let STY = {}, FOOD = false;   // the colourings of the room being built; is there food in the bowl
  const kibble = (m, f) => { if (FOOD === f.id) for (let i = 0; i < 7; i++) m.box(f.x + Math.sin(i * 2.4) * 0.05, 0.1 + (i % 3) * 0.012, f.z + Math.cos(i * 2.4) * 0.05, 0.04, 0.03, 0.04, i % 2 ? [0.55, 0.36, 0.2] : [0.66, 0.46, 0.26], i); };
  const pal = id => B.STYLES[id][STY[id] || 0] || B.STYLES[id][0];
  const ITEMS = {
    bed(m, f) {
      const x = f.x, z = f.z, P = pal('bed');
      if (TIER === 1) {   // a carved wooden bed under a patchwork quilt
        const wood = [0.52, 0.34, 0.2];
        m.box(x, 0.2, z, f.w, 0.24, f.d, wood, 0, 3); m.box(x, 0.38, z + 0.05, f.w - 0.12, 0.12, f.d - 0.2, [0.94, 0.9, 0.82]);
        const Q = [P[0], P[1], [0.74, 0.3, 0.26], [0.86, 0.72, 0.46]];
        for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) m.box(x - f.w / 2 + 0.06 + (i + 0.5) * (f.w - 0.12) / 4, 0.455, z - 0.35 + (j + 0.5) * 0.3, (f.w - 0.12) / 4 - 0.01, 0.04, 0.29, Q[(i + j * 3) % 4]);
        m.box(x, 0.48, z - f.d / 2 + 0.3, f.w - 0.4, 0.12, 0.34, [0.96, 0.94, 0.88]);
        m.box(x, 0.65, z - f.d / 2 + 0.05, f.w + 0.08, 0.95, 0.1, wood, 0, 3); m.box(x, 1.13, z - f.d / 2 + 0.05, f.w - 0.3, 0.1, 0.12, wood, 0, 3);
        for (const sx of [-1, 1]) { m.box(x + sx * (f.w / 2), 0.62, z - f.d / 2 + 0.05, 0.12, 1.24, 0.12, [0.46, 0.3, 0.18], 0, 3); m.box(x + sx * (f.w / 2), 0.42, z + f.d / 2 - 0.05, 0.12, 0.84, 0.12, [0.46, 0.3, 0.18], 0, 3); }
        m.box(x, 0.5, z + f.d / 2 - 0.05, f.w, 0.4, 0.08, wood, 0, 3);
        return;
      }
      if (TIER === 2) {   // a wide upholstered bed: tall buttoned headboard, two pillows, a throw
        m.box(x, 0.2, z, f.w + 0.2, 0.3, f.d, [0.3, 0.28, 0.32]); m.box(x, 0.42, z + 0.05, f.w + 0.1, 0.16, f.d - 0.15, [0.96, 0.95, 0.92]);
        m.box(x, 0.52, z + 0.3, f.w + 0.14, 0.06, f.d - 0.7, P[0]); m.box(x, 0.56, z + 0.75, f.w + 0.16, 0.05, 0.45, P[1]);
        for (const sx of [-0.45, 0.45]) m.box(x + sx, 0.56, z - f.d / 2 + 0.32, 0.7, 0.14, 0.34, [0.98, 0.97, 0.94]);
        m.box(x, 0.85, z - f.d / 2 + 0.06, f.w + 0.3, 1.25, 0.14, P[1]);
        for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) m.box(x - 0.6 + i * 0.4, 0.8 + j * 0.38, z - f.d / 2 + 0.14, 0.05, 0.05, 0.02, [0.5, 0.46, 0.4]);
        return;
      }
      m.box(x, 0.18, z, f.w, 0.26, f.d, [0.5, 0.36, 0.25]);
      m.box(x, 0.36, z + 0.1, f.w - 0.1, 0.12, f.d - 0.3, [0.92, 0.9, 0.84]);
      m.box(x, 0.43, z + 0.35, f.w - 0.06, 0.06, f.d - 0.75, P[0]);           // blanket
      m.box(x, 0.465, z - 0.38, f.w - 0.04, 0.02, 0.12, P[1]);                          // its turned-down hem
      m.box(x, 0.45, z - f.d / 2 + 0.3, f.w - 0.5, 0.1, 0.32, P[1]);          // pillow
      m.box(x, 0.55, z - f.d / 2 + 0.04, f.w, 0.6, 0.08, [0.45, 0.32, 0.22]);             // headboard
    },
    kitchen(m, f) {
      const x = f.x, z = f.z;
      if (TIER) {   // cottage: sage cupboards, a butcher-block top, an enamel range, an open plate shelf;
                    // house: navy cupboards, a stone top, a built-in oven and a hood
        const C = TIER === 1 ? { body: [0.47, 0.6, 0.48], top: [0.74, 0.55, 0.34], door: [0.52, 0.66, 0.53], knob: [0.85, 0.72, 0.4] } : { body: [0.24, 0.32, 0.44], top: [0.93, 0.92, 0.89], door: [0.28, 0.37, 0.5], knob: [0.86, 0.7, 0.36] };
        m.box(x, 0.43, z, f.w, 0.86, f.d, C.body);
        m.box(x, 0.88, z, f.w + 0.04, 0.05, f.d + 0.04, C.top, 0, TIER === 1 ? 3 : 0);
        for (let i = 0; i < 3; i++) { const dx = x - f.w / 2 + 0.37 + i * 0.73; m.box(dx, 0.45, z + f.d / 2 + 0.01, 0.66, 0.7, 0.02, C.door); m.box(dx + 0.24, 0.62, z + f.d / 2 + 0.03, 0.04, 0.12, 0.02, C.knob); }
        m.box(x - 0.5, 0.91, z, 0.5, 0.03, 0.38, [0.7, 0.72, 0.74]); m.box(x - 0.5, 1.02, z - 0.25, 0.04, 0.2, 0.04, [0.7, 0.72, 0.74]);   // sink and tap
        if (TIER === 1) {
          m.box(x + 0.55, 0.47, z + 0.02, 0.62, 0.94, f.d, [0.9, 0.86, 0.76]); m.box(x + 0.55, 0.95, z, 0.62, 0.04, 0.55, [0.24, 0.22, 0.24]);   // the enamel range
          m.box(x + 0.55, 0.45, z + f.d / 2 + 0.03, 0.46, 0.34, 0.02, [0.24, 0.22, 0.24]); m.box(x + 0.55, 0.68, z + f.d / 2 + 0.05, 0.46, 0.03, 0.03, [0.7, 0.62, 0.4]);
          m.box(x + 0.4, 1.0, z, 0.18, 0.12, 0.18, [0.72, 0.4, 0.26]); m.box(x + 0.7, 0.99, z + 0.05, 0.22, 0.08, 0.22, [0.2, 0.2, 0.22]);   // a copper pot and a pan
          for (const y of [1.45, 1.85]) m.box(x + 0.45, y, z - 0.22, 1.2, 0.04, 0.24, [0.6, 0.42, 0.26], 0, 3);   // open shelves with plates and jars
          for (let i = 0; i < 6; i++) m.box(x - 0.05 + i * 0.19, 1.6, z - 0.26, 0.16, 0.26, 0.03, i % 2 ? [0.92, 0.9, 0.84] : [0.42, 0.55, 0.68]);
          for (let i = 0; i < 4; i++) m.box(x + 0.0 + i * 0.3, 1.97, z - 0.22, 0.12, 0.2, 0.12, [[0.86, 0.72, 0.46], [0.7, 0.36, 0.3], [0.5, 0.6, 0.36], [0.9, 0.88, 0.8]][i]);
        } else {
          m.box(x + 0.55, 0.45, z + f.d / 2 + 0.02, 0.6, 0.5, 0.02, [0.12, 0.12, 0.14]); m.box(x + 0.55, 0.45, z + f.d / 2 + 0.03, 0.44, 0.3, 0.02, [0.3, 0.28, 0.3]);   // oven
          m.box(x + 0.55, 0.92, z, 0.6, 0.02, 0.5, [0.12, 0.12, 0.14]);
          m.box(x + 0.55, 1.85, z - 0.12, 0.7, 0.14, 0.45, [0.78, 0.8, 0.82]); m.box(x + 0.55, 2.15, z - 0.2, 0.3, 0.5, 0.25, [0.78, 0.8, 0.82]);   // the hood
          m.box(x - 0.2, 0.98, z - 0.15, 0.3, 0.12, 0.12, [0.5, 0.36, 0.26]); bush(m.raw, { x: f.ox - 0.9, y: 1.05, z: f.oz - 0.15, r: 0.1, seed: 71 });
        }
        return;
      }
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
      if (TIER === 2) {   // a dining table with four chairs, a runner and a vase of flowers
        const w = [0.42, 0.27, 0.19];
        m.box(f.x, 0.74, f.z, f.w + 0.3, 0.06, f.d + 0.1, w);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(f.x + sx * (f.w / 2 + 0.02), 0.36, f.z + sz * (f.d / 2 - 0.05), 0.07, 0.72, 0.07, w);
        m.box(f.x, 0.775, f.z, f.w + 0.3, 0.01, 0.3, [0.86, 0.78, 0.6]);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const cx = f.x + sx * 0.4, cz = f.z + sz * (f.d / 2 + 0.3);
          m.box(cx, 0.46, cz, 0.42, 0.06, 0.42, [0.6, 0.5, 0.56]); m.box(cx, 0.22, cz, 0.36, 0.44, 0.36, w);
          m.box(cx, 0.78, cz + sz * 0.19, 0.42, 0.62, 0.05, w); m.box(cx, 0.8, cz + sz * 0.16, 0.34, 0.46, 0.02, [0.6, 0.5, 0.56]);
        }
        m.box(f.x - 0.2, 0.86, f.z, 0.1, 0.18, 0.1, [0.42, 0.55, 0.68]); bush(m.raw, { x: f.ox - 0.2, y: 1.0, z: f.oz, r: 0.1, seed: 81 });
        m.box(f.x + 0.4, 0.775, f.z + 0.12, 0.36, 0.012, 0.26, [0.92, 0.9, 0.84], 0.2); for (let i = 0; i < 3; i++) m.box(f.x + 0.4, 0.782, f.z + 0.04 + i * 0.07, 0.26, 0.004, 0.025, [0.4, 0.38, 0.42], 0.2);   // the classifieds
        return;
      }
      if (TIER === 1) {   // a farmhouse table with a bench on each side
        const w = [0.6, 0.42, 0.26];
        m.box(f.x, 0.74, f.z, f.w + 0.2, 0.08, f.d, w, 0, 3);
        for (const sx of [-1, 1]) m.box(f.x + sx * (f.w / 2 - 0.1), 0.36, f.z, 0.1, 0.72, f.d - 0.2, [0.52, 0.36, 0.22], 0, 3);
        for (const sz of [-1, 1]) { m.box(f.x, 0.44, f.z + sz * (f.d / 2 + 0.28), f.w + 0.1, 0.06, 0.3, w, 0, 3); for (const sx of [-1, 1]) m.box(f.x + sx * (f.w / 2 - 0.1), 0.21, f.z + sz * (f.d / 2 + 0.28), 0.08, 0.42, 0.24, [0.52, 0.36, 0.22]); }
        m.box(f.x + 0.38, 0.795, f.z + 0.2, 0.36, 0.012, 0.26, [0.92, 0.9, 0.84], 0.2); for (let i = 0; i < 3; i++) m.box(f.x + 0.38, 0.802, f.z + 0.12 + i * 0.07, 0.26, 0.004, 0.025, [0.4, 0.38, 0.42], 0.2);
        m.box(f.x - 0.3, 0.85, f.z - 0.05, 0.3, 0.12, 0.3, [0.7, 0.36, 0.28]); m.box(f.x - 0.3, 0.93, f.z - 0.05, 0.22, 0.06, 0.22, [0.92, 0.72, 0.4]);   // a pie
        return;
      }
      m.box(f.x, 0.74, f.z, f.w, 0.06, f.d, [0.62, 0.45, 0.3]);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(f.x + sx * (f.w / 2 - 0.08), 0.36, f.z + sz * (f.d / 2 - 0.08), 0.07, 0.72, 0.07, [0.5, 0.36, 0.24]);
      for (const sx of [-1, 1]) { m.box(f.x + sx * 0.4, 0.45, f.z + f.d / 2 + 0.25, 0.4, 0.05, 0.4, [0.55, 0.4, 0.27]); m.box(f.x + sx * 0.4, 0.22, f.z + f.d / 2 + 0.25, 0.32, 0.44, 0.32, [0.5, 0.36, 0.24]); }
      m.box(f.x + 0.2, 0.81, f.z, 0.16, 0.08, 0.16, [0.9, 0.88, 0.82]);
      m.box(f.x + 0.38, 0.775, f.z + 0.2, 0.36, 0.012, 0.26, [0.92, 0.9, 0.84], 0.2); for (let i = 0; i < 3; i++) m.box(f.x + 0.38, 0.782, f.z + 0.12 + i * 0.07, 0.26, 0.004, 0.025, [0.4, 0.38, 0.42], 0.2);   // the classifieds
      m.box(f.x - 0.25, 0.8, f.z - 0.05, 0.42, 0.05, 0.42, [0.86, 0.74, 0.52]); m.box(f.x - 0.25, 0.83, f.z - 0.05, 0.2, 0.01, 0.12, [0.8, 0.3, 0.24]);   // a delivery box
    },
    stove(m, f) {
      if (TIER === 1) {   // a stone hearth with a chimney breast up to the ceiling, a log basket
        const x = f.x, z = f.z;
        m.box(x + 0.15, 0.03, z, 1.0, 0.06, 1.5, [0, 0, 0], 0, 4);
        m.box(x - 0.15, 0.6, z, 0.6, 1.2, 1.3, [0, 0, 0], 0, 4); m.box(x - 0.25, 1.8, z, 0.4, 1.2, 0.9, [0, 0, 0], 0, 4);
        m.box(x + 0.16, 0.42, z, 0.02, 0.62, 0.72, [0.12, 0.1, 0.1]);
        m.box(x + 0.17, 0.3, z, 0.02, 0.32, 0.5, [1, 0.6, 0.25], 0, 5); m.box(x + 0.18, 0.2, z, 0.02, 0.1, 0.4, [1, 0.85, 0.4], 0, 5);
        m.box(x + 0.0, 1.26, z, 0.42, 0.1, 1.45, [0.46, 0.3, 0.18], 0, 3);   // the mantel beam
        m.box(x + 0.05, 1.38, z - 0.4, 0.1, 0.14, 0.1, [0.85, 0.72, 0.4]); m.box(x + 0.05, 1.4, z + 0.35, 0.12, 0.18, 0.12, [0.42, 0.55, 0.68]);
        for (let i = 0; i < 5; i++) m.box(x + 0.25 + (i % 2) * 0.1, 0.08 + (i / 2 | 0) * 0.1, z + 0.95, 0.1, 0.1, 0.42, [0.55, 0.38, 0.24], 0.1 * i);
        return;
      }
      if (TIER === 2) {   // a marble fireplace with a mantel shelf, a clock and candlesticks
        const x = f.x, z = f.z, mar = [0.92, 0.9, 0.86];
        m.box(x + 0.35, 0.02, z, 0.6, 0.04, 1.5, [0.5, 0.5, 0.52]);
        m.box(x - 0.18, 0.58, z, 0.36, 1.16, 1.4, mar); m.box(x + 0.02, 0.36, z, 0.04, 0.6, 0.76, [0.12, 0.1, 0.1]);
        m.box(x + 0.04, 0.26, z, 0.02, 0.3, 0.5, [1, 0.6, 0.25], 0, 5); m.box(x + 0.05, 0.16, z, 0.02, 0.1, 0.4, [1, 0.85, 0.4], 0, 5);
        m.box(x + 0.02, 1.2, z, 0.5, 0.06, 1.6, mar);
        m.box(x - 0.05, 1.36, z, 0.12, 0.26, 0.22, [0.5, 0.35, 0.24]); m.box(x + 0.01, 1.38, z, 0.02, 0.14, 0.14, [0.95, 0.92, 0.82]);
        for (const s of [-0.55, 0.55]) { m.box(x, 1.32, z + s, 0.05, 0.18, 0.05, [0.86, 0.7, 0.36]); m.box(x, 1.45, z + s, 0.03, 0.08, 0.03, [1, 0.9, 0.62], 0, 5); }
        for (const s of [-1, 1]) m.box(x + 0.3, 0.3, z + s * 0.62, 0.04, 0.6, 0.04, [0.2, 0.2, 0.22]);   // the fire irons
        return;
      }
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
  // the uncle's old sign over the garage door: weathered board, letters painted in the game font
  function companySign(m, x, z) {
    const wood = [0.5, 0.34, 0.22], board = [0.92, 0.84, 0.66], paint = [0.42, 0.14, 0.1], text = B.STORY.COMPANY, F = (typeof window !== 'undefined' && window.FONT) || null;
    const px = 0.024; let w = 0;
    if (F) for (const ch of text) w += ((F[ch] || F['?'])[0] + 1); w = Math.max(60, w - 1);
    const bw = w * px + 0.24, bh = 0.4, y0 = 1.58, zf = z + 0.1;
    m.box(x, y0 + bh / 2, zf, bw, bh, 0.06, board); m.box(x, y0 + bh + 0.015, zf, bw + 0.06, 0.03, 0.09, wood); m.box(x, y0 - 0.015, zf, bw + 0.06, 0.03, 0.09, wood);
    if (!F) return;
    let cx = x - (w * px) / 2; const top = y0 + bh / 2 + 5 * px, r = new B.Rng(99);
    for (const ch of text) {
      const g = F[ch] || F['?'];
      for (let row = 0; row < g[1].length; row++) for (let i = 0; i < g[0]; i++) if (g[1][row] >> i & 1 && r.next() > 0.06)
        m.box(cx + (i + 0.5) * px, top - row * px, zf + 0.034, px, px, 0.008, paint);
      cx += (g[0] + 1) * px;
    }
  }
  // a regular client's garden things behind the back fence (core/clients.js decor)
  function decor(m, d) {
    const x = d.x, z = d.z, W = [0.5, 0.34, 0.22], D = [0.36, 0.24, 0.16];
    if (d.type === 'bench') { m.box(x, 0.42, z, 1.3, 0.08, 0.4, W); m.box(x, 0.7, z - 0.18, 1.3, 0.3, 0.06, W); for (const s of [-1, 1]) m.box(x + s * 0.55, 0.2, z, 0.08, 0.4, 0.36, D); }
    else if (d.type === 'birdhouse') { m.box(x, 0.7, z, 0.08, 1.4, 0.08, D); m.box(x, 1.5, z, 0.34, 0.3, 0.3, [0.42, 0.6, 0.72]); m.box(x, 1.7, z, 0.42, 0.08, 0.38, [0.7, 0.32, 0.24]); m.box(x, 1.5, z + 0.16, 0.08, 0.08, 0.02, [0.1, 0.08, 0.1]); }
    else if (d.type === 'doghouse') { m.box(x, 0.35, z, 0.9, 0.7, 0.8, [0.66, 0.42, 0.26]); m.box(x, 0.78, z, 1.0, 0.16, 0.9, [0.5, 0.22, 0.18]); m.box(x, 0.28, z + 0.41, 0.34, 0.44, 0.02, [0.12, 0.09, 0.1]);
      m.box(x + 0.75, 0.18, z + 0.35, 0.5, 0.22, 0.24, [0.78, 0.6, 0.38]); m.box(x + 0.98, 0.3, z + 0.35, 0.2, 0.2, 0.2, [0.78, 0.6, 0.38]); }   // Biscuit asleep by his house
    else if (d.type === 'swing') { for (const s of [-1, 1]) m.box(x + s * 0.7, 0.9, z, 0.1, 1.8, 0.1, W); m.box(x, 1.82, z, 1.6, 0.1, 0.1, W); for (const s of [-1, 1]) m.box(x + s * 0.2, 1.2, z, 0.03, 1.2, 0.03, [0.8, 0.78, 0.7]); m.box(x, 0.58, z, 0.55, 0.06, 0.24, [0.82, 0.36, 0.3]); }
    else if (d.type === 'hive') { m.box(x, 0.2, z, 0.5, 0.4, 0.5, D); for (let i = 0; i < 3; i++) m.box(x, 0.5 + i * 0.2, z, 0.56, 0.18, 0.5, i % 2 ? [0.94, 0.82, 0.46] : [0.98, 0.9, 0.62]); m.box(x, 1.12, z, 0.64, 0.06, 0.58, [0.72, 0.72, 0.7]); }
    else if (d.type === 'lantern') { m.box(x, 0.8, z, 0.08, 1.6, 0.08, [0.2, 0.2, 0.22]); m.box(x, 1.66, z, 0.24, 0.26, 0.24, [1, 0.84, 0.5]); m.box(x, 1.82, z, 0.3, 0.06, 0.3, [0.2, 0.2, 0.22]); }
    else if (d.type === 'gnome') { m.box(x, 0.16, z, 0.26, 0.32, 0.22, [0.3, 0.42, 0.7]); m.box(x, 0.38, z, 0.2, 0.14, 0.18, [0.96, 0.8, 0.68]); m.box(x, 0.3, z + 0.09, 0.18, 0.16, 0.06, [0.95, 0.95, 0.92]); m.box(x, 0.56, z, 0.16, 0.24, 0.16, [0.82, 0.24, 0.2]); }
    else if (d.type === 'flowers') { m.box(x, 0.18, z, 1.4, 0.36, 0.5, D); m.box(x, 0.37, z, 1.36, 0.04, 0.46, [0.36, 0.26, 0.18]);
      for (let i = 0; i < 9; i++) { const fx = x - 0.6 + i * 0.15, c = [[0.92, 0.42, 0.46], [0.98, 0.86, 0.42], [0.74, 0.56, 0.9]][i % 3]; m.box(fx, 0.5, z + (i % 2 ? 0.08 : -0.08), 0.04, 0.22, 0.04, [0.36, 0.56, 0.3]); m.box(fx, 0.62, z + (i % 2 ? 0.08 : -0.08), 0.12, 0.1, 0.12, c); } }
    else if (d.type === 'feeder') { m.box(x, 0.3, z, 0.08, 0.6, 0.08, D); m.box(x, 0.62, z, 0.5, 0.06, 0.34, W); m.box(x - 0.12, 0.68, z, 0.18, 0.06, 0.18, [0.82, 0.36, 0.3]); m.box(x + 0.12, 0.68, z, 0.18, 0.06, 0.18, [0.42, 0.6, 0.78]); }   // two bowls for Sir Whiskers
    else if (d.type === 'lights') { for (let i = 0; i <= 24; i++) { const k = i / 24, lx = x - d.w / 2 + 0.2 + k * (d.w - 0.4), ly = 2.06 - Math.sin(k * Math.PI * 6) ** 2 * 0.14; m.box(lx, ly, z + 0.25, 0.13, 0.13, 0.13, [[1, 0.86, 0.5], [1, 0.62, 0.5], [0.7, 0.86, 1]][i % 3]); } }
    else if (d.type === 'pumpkins') { for (const [dx, s] of [[-0.35, 0.42], [0.15, 0.32], [0.5, 0.24]]) { m.box(x + dx, s / 2, z, s, s * 0.8, s, [0.88, 0.5, 0.18]); m.box(x + dx, s * 0.85, z, 0.05, 0.1, 0.05, [0.3, 0.4, 0.2]); } }
  }
  // your own mailbox by the gate, the red flag up (letters come in it)
  function mailbox(m, x, z) {
    m.box(x, 0.5, z, 0.08, 1.0, 0.08, [0.45, 0.32, 0.22]); m.box(x, 1.08, z, 0.26, 0.22, 0.42, [0.32, 0.44, 0.52]);
    m.box(x, 1.2, z, 0.2, 0.04, 0.4, [0.38, 0.5, 0.58]); m.box(x + 0.15, 1.2, z - 0.08, 0.03, 0.2, 0.04, [0.82, 0.26, 0.2]); m.box(x + 0.15, 1.28, z - 0.02, 0.03, 0.06, 0.1, [0.82, 0.26, 0.2]);
  }
  function house(m, Y) {
    const G = Y.house, x0 = G.x - G.w / 2, x1 = G.x + G.w / 2, z0 = G.z - G.d / 2, z1 = Y.front, h = G.h;
    const TI = Y.tier || 0, dark = [0.16, 0.13, 0.14], warm = [1, 0.84, 0.55];   // the outside matches the home you live in
    const wall = [[0.86, 0.76, 0.58], [0.6, 0.41, 0.26], [0.9, 0.88, 0.82]][TI], wallLo = [[0.74, 0.62, 0.46], [0.5, 0.34, 0.21], [0.62, 0.6, 0.58]][TI], trim = [[0.36, 0.46, 0.4], [0.38, 0.52, 0.4], [0.3, 0.38, 0.5]][TI];
    const roof = [[0.62, 0.3, 0.22], [0.36, 0.34, 0.3], [0.32, 0.36, 0.42]][TI], roofHi = [[0.72, 0.38, 0.27], [0.44, 0.4, 0.34], [0.4, 0.44, 0.5]][TI];
    const E = Y.entry, D = Y.garage, DH = 2.0, EH = 2.0;
    m.box(G.x, h / 2, z0 + 0.08, G.w, h, 0.16, wallLo);
    for (const sx of [-1, 1]) m.box(G.x + sx * (G.w / 2 - 0.08), h / 2, G.z, 0.16, h, G.d, wallLo);
    // the front wall in pieces around the two doors
    const cuts = [[E.x - E.w / 2, E.x + E.w / 2, EH], [D.x - D.w / 2, D.x + D.w / 2, DH]].sort((a, b) => a[0] - b[0]);
    let cx = x0;
    for (const [a, b, dh] of cuts) { m.box((cx + a) / 2, h / 2, z1 - 0.08, a - cx, h, 0.16, wall); m.box((a + b) / 2, (h + dh) / 2, z1 - 0.08, b - a, h - dh, 0.16, wall); cx = b; }
    m.box((cx + x1) / 2, h / 2, z1 - 0.08, x1 - cx, h, 0.16, wall);
    m.box(G.x, 0.25, z1 + 0.01, G.w, 0.5, 0.04, wallLo);
    if (TI === 1) for (let y = 0.6; y < h - 0.05; y += 0.22) m.box(G.x, y, z1 + 0.012, G.w, 0.02, 0.03, [0.42, 0.28, 0.17]);   // log courses
    if (TI === 2) for (const sx of [-1, 1]) m.box(G.x + sx * (G.w / 2 - 0.12), h / 2, z1 + 0.03, 0.24, h, 0.06, trim);   // corner pilasters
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
      m.box(wx, 1.45, z1 + 0.06, 0.04, 0.64, 0.02, trim); for (const sx of [-1, 1]) m.box(wx + sx * 0.32, 1.48, z1 + 0.07, 0.2, 0.6, 0.02, [[0.78, 0.36, 0.3], [0.74, 0.3, 0.26], [0.86, 0.7, 0.36]][TI]);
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
    if (L.yard) { house(m, L.yard); companySign(m, L.yard.garage.x, L.yard.front); mailbox(m, 1.7, L.lawn.hz - 0.35); }
    for (const d of L.decor || []) decor(m, d);
    L.beds.forEach((b, i) => bed(m, b, L.seed * 31 + i));
    for (const t of L.trees) tree(m, t);
    for (const k of L.rocks) rock(m, k);
    for (const b of L.bushes) bush(m, b);
    if (L.pool) pool(m, L.pool);
    if (L.cypress) {   // the dark flame of a cypress, stacked and twisting upward
      const c = L.cypress; for (let i = 0; i < 12; i++) { const k = i / 11, w = 0.9 * (1 - k * 0.85) + 0.15; m.box(c.x + Math.sin(i * 0.9) * 0.12, 0.3 + i * 0.42, c.z + Math.cos(i * 0.7) * 0.1, w, 0.5, w * 0.9, i % 2 ? [0.12, 0.2, 0.16] : [0.16, 0.26, 0.2], i * 0.4); }
    }
    for (const G of L.goals || []) {   // small white goals with a grey net sloping back to the fence
      const W = [0.95, 0.95, 0.92], N = [0.72, 0.74, 0.74], x = G.x, bx = G.x + G.sx * 0.38;
      for (const z of [-1.6, 1.6]) { m.box(x, 0.6, z, 0.08, 1.2, 0.08, W); m.box(bx, 0.3, z, 0.05, 0.6, 0.05, N); m.box((x + bx) / 2, 0.02, z, 0.42, 0.04, 0.04, N); }
      m.box(x, 1.2, 0, 0.08, 0.08, 3.28, W); m.box(bx, 0.6, 0, 0.03, 0.05, 3.2, N);
      for (let k = -1.4; k <= 1.41; k += 0.35) m.box(bx, 0.3, k, 0.02, 0.6, 0.02, N);
      for (const y of [0.15, 0.35]) m.box(bx, y, 0, 0.02, 0.02, 3.2, N);
      for (const z of [-1.6, 1.6]) m.box((x + bx) / 2, 0.9, z, 0.38, 0.02, 0.02, N);
    }
    if (L.pitch) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {   // corner flags
      const x = sx * (L.lawn.hx - 0.35), z = sz * (L.lawn.hz - 0.35); m.box(x, 0.4, z, 0.04, 0.8, 0.04, [0.95, 0.95, 0.92]); m.box(x + 0.1, 0.72, z, 0.18, 0.14, 0.015, [0.92, 0.55, 0.2]);
    }
    if (L.pattern) {   // the gardener's pegs: one at each lane boundary, along the edges, to keep lanes straight
      const P = L.pattern, hx = L.lawn.hx, hz = L.lawn.hz, peg = (x, z) => { m.box(x, 0.13, z, 0.05, 0.26, 0.05, [0.92, 0.9, 0.84]); m.box(x, 0.28, z, 0.07, 0.05, 0.07, [0.9, 0.42, 0.24]); };
      for (let a = 1; a < P.n; a++) for (const sz of [-1, 1]) peg(-hx + a * P.w, sz * (hz + 0.07));
      if (P.kind === 'checks') for (let b = 1; b < P.nz; b++) for (const sx of [-1, 1]) peg(sx * (hx + 0.07), -hz + b * P.wz);
    }
    for (const t of L.tarps || []) { m.box(t.x, 0.012, t.z, 1.5, 0.02, 1.2, [0.32, 0.5, 0.56]); for (const s of [-1, 1]) for (const q of [-1, 1]) m.box(t.x + s * 0.72, 0.03, t.z + q * 0.57, 0.06, 0.03, 0.06, [0.78, 0.8, 0.84]); }
    if (L.bin) { const b = L.bin; m.box(b.x, 0.45, b.z, 0.62, 0.9, 0.62, [0.26, 0.48, 0.3]); m.box(b.x, 0.93, b.z + 0.02, 0.66, 0.06, 0.68, [0.22, 0.4, 0.26]); for (const s of [-1, 1]) m.wheel(b.x + s * 0.3, 0.09, b.z + 0.26, 0.09, 0.05, [0.12, 0.12, 0.14], [0.4, 0.4, 0.44]); }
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
  // uncle Walter: a sturdy man of fifty in green overalls over a checked shirt, a grey cap and a
  // grey moustache, arms folded (one static mesh: he stands and turns to whoever is near)
  function uncle() {
    const m = new Mesh(), over = [0.26, 0.36, 0.26], shirt = [0.62, 0.26, 0.2], shirt2 = [0.46, 0.18, 0.16], skin = [0.78, 0.6, 0.47], grey = [0.62, 0.62, 0.6], cap = [0.36, 0.38, 0.42];
    for (const sx of [-1, 1]) { m.box(sx * 0.1, 0.33, 0, 0.14, 0.62, 0.16, over); m.box(sx * 0.1, 0.04, 0.03, 0.15, 0.1, 0.23, [0.25, 0.19, 0.15]); }
    m.box(0, 0.88, 0, 0.44, 0.5, 0.3, over); m.box(0, 0.86, 0.04, 0.46, 0.3, 0.3, over);   // a bit of a belly
    m.box(0, 1.06, 0.01, 0.46, 0.16, 0.29, shirt); for (let i = -2; i <= 2; i++) m.box(i * 0.09, 1.06, 0.16, 0.04, 0.16, 0.01, shirt2);
    for (const sx of [-1, 1]) m.box(sx * 0.12, 1.0, 0.11, 0.06, 0.24, 0.02, over);         // the straps
    m.box(0, 0.94, 0.2, 0.5, 0.1, 0.12, shirt); m.box(0, 0.95, 0.27, 0.16, 0.08, 0.04, skin);  // folded arms
    for (const sx of [-1, 1]) m.box(sx * 0.27, 1.02, 0.08, 0.1, 0.2, 0.14, shirt);
    m.box(0, 1.3, 0, 0.27, 0.27, 0.27, skin); m.box(0, 1.24, 0.14, 0.16, 0.04, 0.02, grey);   // head, moustache
    for (const sx of [-1, 1]) m.box(sx * 0.13, 1.28, 0, 0.02, 0.12, 0.16, grey);            // grey at the temples
    m.box(0, 1.46, -0.01, 0.29, 0.08, 0.29, cap); m.box(0, 1.43, 0.17, 0.26, 0.03, 0.12, cap);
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
  // o: { ginger: the winter kitten's orange tabby coat, size: scale (the tuxedo is 1.5) }
  function cat(o = {}) {
    const m = new Mesh(), K = o.ginger ? [0.84, 0.48, 0.2] : [0.1, 0.09, 0.11], W = o.ginger ? [0.97, 0.88, 0.72] : [0.95, 0.93, 0.88], P = [0.9, 0.55, 0.58], G = o.ginger ? [0.45, 0.7, 0.35] : [0.75, 0.85, 0.35];
    m.box(0, 0.17, -0.05, 0.2, 0.2, 0.34, K);                  // body
    if (o.ginger) for (let i = 0; i < 3; i++) m.box(0, 0.272, -0.15 + i * 0.09, 0.21, 0.01, 0.035, [0.66, 0.34, 0.14]);   // tabby stripes
    m.box(0, 0.22, 0.1, 0.16, 0.2, 0.1, W);                    // white chest
    for (const sx of [-1, 1]) { m.box(sx * 0.06, 0.035, 0.12, 0.06, 0.07, 0.07, W); m.box(sx * 0.07, 0.035, -0.18, 0.07, 0.07, 0.08, W); }
    m.box(0, 0.36, 0.12, 0.19, 0.16, 0.16, K);                 // head
    m.box(0, 0.32, 0.2, 0.1, 0.07, 0.04, W);                   // muzzle
    m.box(0, 0.34, 0.215, 0.03, 0.02, 0.02, P);                // nose
    for (const sx of [-1, 1]) { m.box(sx * 0.055, 0.46, 0.12, 0.05, 0.07, 0.04, K); m.box(sx * 0.05, 0.38, 0.2, 0.035, 0.03, 0.01, G); }
    for (let i = 0; i < 4; i++) m.box(0, 0.1 + i * 0.07, -0.25 - (i < 2 ? i * 0.05 : 0.1 - (i - 2) * 0.02), 0.05, 0.08, 0.05, i === 3 ? W : K);   // tail, white tip
    const sc = o.size || 1.5;
    for (let i = 0; i < m.v.length; i += 10) { m.v[i] *= sc; m.v[i + 1] *= sc; m.v[i + 2] *= sc; }   // a big, well-fed cat
    return m.v;
  }
  // ---- autumn and winter job things (core/drift.js)
  // a heap of leaves on its tarp: a mound of leaf-coloured lumps, bigger with n
  function pile(n) {
    const m = new Mesh(), r = new B.Rng(7 + n), R = [0.35, 0.55, 0.75][n], H = [0.22, 0.38, 0.55][n];
    for (let i = 0; i < 14 + n * 10; i++) { const a = r.range(0, 6.28), d = Math.sqrt(r.next()) * R, h = H * (1 - (d / R) ** 2) * r.range(0.7, 1); const c = B.LEAF_COLORS[(r.next() * B.LEAF_COLORS.length) | 0]; m.box(Math.cos(a) * d, h / 2 + 0.02, Math.sin(a) * d, r.range(0.12, 0.22), Math.max(0.04, h), r.range(0.1, 0.2), c, a); }
    return m.v;
  }
  // a full garden bag, tied at the top
  function bag() { const m = new Mesh(), c = [0.2, 0.24, 0.2]; m.box(0, 0.24, 0, 0.42, 0.44, 0.36, c); m.box(0, 0.5, 0, 0.26, 0.1, 0.22, [0.24, 0.28, 0.24]); m.box(0, 0.58, 0, 0.08, 0.08, 0.08, [0.78, 0.62, 0.3]); return m.v; }
  // tools in the gardener's hands (walker space, facing +z)
  function blower() { const m = new Mesh(); m.box(0.32, 0.86, 0.05, 0.2, 0.2, 0.3, [0.86, 0.46, 0.18]); m.box(0.32, 0.98, 0.05, 0.14, 0.05, 0.16, [0.2, 0.2, 0.22]); for (let i = 0; i < 5; i++) m.box(0.3, 0.8 - i * 0.07, 0.25 + i * 0.12, 0.08, 0.08, 0.13, [0.3, 0.3, 0.32]); return m.v; }
  function rake() { const m = new Mesh(); for (let i = 0; i < 9; i++) m.box(0.12, 1.0 - i * 0.11, 0.22 + i * 0.1, 0.04, 0.04, 0.13, [0.62, 0.44, 0.26]); m.box(0.12, 0.04, 1.08, 0.6, 0.04, 0.06, [0.4, 0.42, 0.46]); for (let i = -3; i <= 3; i++) m.box(0.12 + i * 0.09, 0.02, 1.14, 0.015, 0.03, 0.1, [0.5, 0.52, 0.56]); return m.v; }
  function shovel() { const m = new Mesh(); for (let i = 0; i < 8; i++) m.box(0.1, 1.0 - i * 0.12, 0.22 + i * 0.09, 0.04, 0.04, 0.12, [0.62, 0.44, 0.26]); m.box(0.1, 0.06, 0.98, 0.5, 0.08, 0.32, [0.3, 0.46, 0.66]); return m.v; }
  // the snow plough on the tractor's nose (mower space)
  function plough() { const m = new Mesh(); m.box(0, 0.22, 1.02, 1.5, 0.36, 0.08, [0.86, 0.66, 0.2]); m.box(0, 0.06, 1.06, 1.52, 0.06, 0.1, [0.32, 0.32, 0.36]); for (const s of [-0.4, 0.4]) m.box(s, 0.22, 0.86, 0.06, 0.06, 0.3, [0.3, 0.3, 0.34]); return m.v; }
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
  // one leaf, flat, in a given colour (the renderer keeps one mesh per colour)
  function leaf(c) { const m = new Mesh(); m.box(0, 0, 0, 0.16, 0.012, 0.1, c); m.box(0.02, 0.008, 0, 0.1, 0.006, 0.05, c.map(k => Math.min(1, k * 1.15))); m.box(-0.09, 0.004, 0, 0.04, 0.008, 0.012, c.map(k => k * 0.7)); return m.v; }
  // ---- watering (core/water.js)
  const HOSE = [0.24, 0.5, 0.26], HOSE_D = [0.16, 0.36, 0.18], BRASS = [0.86, 0.68, 0.3], STEEL = [0.62, 0.64, 0.68], DARK = [0.2, 0.2, 0.24];
  // the client's tap: a standpipe with a brass spigot and a green hose reel beside it
  function tap() {
    const m = new Mesh();
    m.box(0, 0.38, 0, 0.1, 0.76, 0.1, [0.42, 0.44, 0.4]); m.box(0, 0.72, 0.08, 0.07, 0.07, 0.16, BRASS); m.box(0, 0.8, 0.06, 0.14, 0.03, 0.03, [0.78, 0.22, 0.18]);
    m.box(0.32, 0.26, 0, 0.06, 0.52, 0.06, DARK); m.box(0.32, 0.3, 0, 0.16, 0.42, 0.42, HOSE_D); m.box(0.32, 0.3, 0, 0.18, 0.3, 0.3, HOSE);
    return m.v;
  }
  // one piece of hose lying on the grass, 1 m along z (stretched per piece)
  function hoseSeg() { const m = new Mesh(); m.box(0, 0.035, 0, 0.07, 0.05, 1.0, HOSE); m.box(0, 0.058, 0, 0.03, 0.01, 1.0, [0.36, 0.62, 0.36]); return m.v; }
  // the hose in the gardener's hands, the brass nozzle forward (walker space)
  function nozzle() { const m = new Mesh(); m.box(0.0, 0.86, 0.3, 0.07, 0.07, 0.28, HOSE); m.box(0.0, 0.9, 0.48, 0.06, 0.06, 0.12, BRASS); m.box(0.0, 0.7, 0.1, 0.07, 0.3, 0.07, HOSE); m.box(0.0, 0.45, 0.0, 0.07, 0.3, 0.07, HOSE_D); return m.v; }
  // a portable impact sprinkler: a sled on two runners, a riser; its head turns (sprinklerHead)
  function sprinkler() {
    const m = new Mesh();
    for (const s of [-1, 1]) m.box(s * 0.16, 0.03, 0, 0.05, 0.05, 0.5, STEEL);
    m.box(0, 0.06, 0, 0.36, 0.03, 0.08, STEEL); m.box(0, 0.06, 0.2, 0.36, 0.03, 0.05, STEEL);
    m.box(0, 0.22, 0, 0.05, 0.32, 0.05, BRASS); m.box(0, 0.1, -0.22, 0.08, 0.08, 0.12, HOSE);
    return m.v;
  }
  function sprinklerHead() { const m = new Mesh(); m.box(0, 0.4, 0, 0.1, 0.06, 0.1, BRASS); m.box(0, 0.44, 0.12, 0.04, 0.04, 0.22, BRASS); m.box(0, 0.47, 0.22, 0.03, 0.06, 0.03, [0.92, 0.78, 0.4]); m.box(0, 0.46, -0.08, 0.05, 0.03, 0.12, STEEL); return m.v; }
  // a self-propelled travelling sprinkler: a little cart with two big wheels and a hose drum;
  // its twin arm turns on top (roverArm)
  function rover() {
    const m = new Mesh(), Y = [0.86, 0.68, 0.22];
    m.box(0, 0.32, 0, 0.5, 0.08, 0.6, Y); m.box(0, 0.36, -0.22, 0.46, 0.3, 0.2, [0.7, 0.54, 0.16]);
    for (const s of [-1, 1]) { m.box(s * 0.32, 0.25, 0.1, 0.08, 0.5, 0.5, DARK); m.box(s * 0.32, 0.25, 0.1, 0.1, 0.2, 0.2, STEEL); }
    m.box(0, 0.5, -0.05, 0.36, 0.3, 0.3, HOSE_D); m.box(0, 0.5, -0.05, 0.38, 0.2, 0.2, HOSE);
    m.box(0, 0.08, 0.38, 0.08, 0.14, 0.08, STEEL); m.box(0, 0.78, 0.1, 0.06, 0.26, 0.06, STEEL);
    return m.v;
  }
  const grow = (v, k) => { for (let i = 0; i < v.length; i += 10) { v[i] *= k; v[i + 1] *= k; v[i + 2] *= k; } return v; };   // big enough to read from the camera
  function roverArm() { const m = new Mesh(); m.box(0, 0.92, 0.1, 0.06, 0.06, 0.06, BRASS); m.box(0, 0.94, 0.1, 0.04, 0.03, 0.9, STEEL); for (const s of [-1, 1]) m.box(0, 0.97, 0.1 + s * 0.45, 0.05, 0.06, 0.05, BRASS); return m.v; }
  return { uncle, tap, hoseSeg, nozzle, sprinkler: () => grow(sprinkler(), 1.4), sprinklerHead: () => grow(sprinklerHead(), 1.4), rover: () => grow(rover(), 1.35), roverArm: () => grow(roverArm(), 1.35), leaf, pile, bag, blower, rake, shovel, plough, world, cat, catSleep, tongue, treat, mower, mowerDeluxe, mowerBody, rider, walker, walkerLeg, walkerArm, walkerArmsFwd, scythe, scytheBack, plane };
})();
