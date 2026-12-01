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
  // the whole static scene of a level as one vertex array
  function world(L) {
    const m = new Mesh();
    fence(m, L);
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
  function mower() {
    const m = new Mesh();
    const red = [0.6, 0.27, 0.22], dark = [0.16, 0.17, 0.17], deck = [0.3, 0.33, 0.31];
    m.box(0, 0.2, 0.12, 0.98, 0.14, 1.1, deck);
    m.box(0, 0.44, 0.38, 0.78, 0.3, 0.58, red);
    m.box(0, 0.41, -0.3, 0.86, 0.24, 0.62, red);
    m.box(0, 0.6, 0.38, 0.6, 0.06, 0.4, [0.68, 0.32, 0.25]);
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
    const blue = [0.22, 0.38, 0.44], skin = [0.82, 0.66, 0.52], straw = [0.76, 0.68, 0.45], shirt = [0.8, 0.77, 0.66];
    m.box(0, 0.72, -0.08, 0.34, 0.13, 0.36, blue);
    m.box(0, 0.98, -0.28, 0.38, 0.38, 0.24, blue);
    for (const s of [-1, 1]) m.box(s * 0.22, 0.95, -0.06, 0.1, 0.1, 0.36, shirt);
    m.box(0, 1.29, -0.27, 0.26, 0.26, 0.26, skin);
    m.box(0, 1.43, -0.27, 0.54, 0.04, 0.54, straw);
    m.box(0, 1.5, -0.27, 0.28, 0.12, 0.28, straw);
    m.box(0, 1.47, -0.27, 0.3, 0.04, 0.3, [0.55, 0.3, 0.26]);
    return m.v;
  }
  const plane = (x0, z0, x1, z1) => [x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0];
  return { world, mower, plane };
})();
