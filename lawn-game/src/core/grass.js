// core/grass.js — the lawn as a grid of cells (CELL metres). Pure data, no GPU.
// cells: RGBA bytes per cell so the renderer can upload it directly:
//   R = cut, G = stripe direction (light/dark), B = no grass (bed, trunk, rock),
//   A = grass height, 0..255 = 0..HMAX metres (from LevelData.growth).
B.GRASS_HMAX = 1.8;
B.GrassField = class {
  constructor(level, cell = 0.1) {
    this.cell = cell; this.hx = level.lawn.hx; this.hz = level.lawn.hz;
    this.nx = Math.round(this.hx * 2 / cell); this.nz = Math.round(this.hz * 2 / cell);
    this.cells = new Uint8Array(this.nx * this.nz * 4);
    this.pass = new Uint8Array(this.nx * this.nz);   // which way the last passes rolled the grass (see shade)
    this.level = level; this.reset();
  }
  center(i, j) { return [-this.hx + (i + 0.5) * this.cell, -this.hz + (j + 0.5) * this.cell]; }
  reset() {
    const L = this.level; this.pass.fill(0); this.cuttable = 0; this.cut = 0; this.baseMax = 0; this.tallMax = 0; this.tallLeft = 0;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const k = (j * this.nx + i) * 4, [x, z] = this.center(i, j);
      let blocked = !!L.noGrass;
      for (const b of L.beds) if (Math.hypot(x - b.x, z - b.z) < b.r + 0.12) blocked = true;
      for (const t of L.trees) if (t.inLawn && Math.hypot(x - t.x, z - t.z) < 0.28) blocked = true;
      for (const r of L.rocks) if (Math.hypot(x - r.x, z - r.z) < r.r + 0.05) blocked = true;
      if (L.pool && Math.abs(x - L.pool.x) < L.pool.hx + 0.3 && Math.abs(z - L.pool.z) < L.pool.hz + 0.3) blocked = true;
      for (const q of L.rects || []) if (x > q.x0 - 0.05 && x < q.x1 + 0.05 && z > q.z0 - 0.05 && z < q.z1 + 0.05) blocked = true;
      this.cells[k] = 0; this.cells[k + 1] = 0; this.cells[k + 2] = blocked ? 255 : 0; const h = this.heightFor(x, z); this.cells[k + 3] = Math.round(Math.min(1, h / B.GRASS_HMAX) * 255);
      if (!blocked && h > B.MOWER_MAX_H) this.tallLeft++;
      if (!blocked) { this.baseMax = Math.max(this.baseMax, this._base); this.tallMax = Math.max(this.tallMax, Math.min(h, B.GRASS_HMAX)); }
      if (!blocked) this.cuttable++;
    }
    this.dirty = true;
  }
  // the uncut height at a point, by style: different overgrown lawns look different
  heightFor(x, z) {
    const G = this.level.growth, n = B.math.noise2, sd = this.level.seed;
    let h = G.base;
    if (G.style === 'tussock') {          // round clumps with low grass between
      const c = n(x * 1.6, z * 1.6, sd); h *= c > 0.55 ? 1.2 + (c - 0.55) * 0.8 : 0.55 + c * 0.5;
    } else if (G.style === 'patchy') {    // bald, trodden spots among thick grass
      const c = n(x * 0.55, z * 0.55, sd + 7); h *= c < 0.3 ? 0.25 + c : 0.95 + n(x * 3, z * 3, sd) * 0.25;
    } else if (G.style === 'laid') {      // wind-laid streaks along one direction
      const L = G.lean, a = x * L[0] + z * L[1], b = -x * L[1] + z * L[0];
      h *= 0.75 + 0.5 * n(a * 0.35, b * 3.2, sd + 3);
    } else if (G.style === 'meadow') {    // uneven, seedy, a touch taller
      h *= 1.05 + 0.35 * n(x * 0.8, z * 0.8, sd + 5);
    } else h *= 0.9 + 0.2 * n(x * 0.7, z * 0.7, sd + 9);
    this._base = h;
    for (const p of G.patches) {          // knee-high patches nobody cut for a while
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      if (d < 1) h = Math.max(h, B.math.lerp(h, p.h * (0.85 + 0.3 * n(x * 2.2, z * 2.2, sd + 11)), Math.min(1, (1 - d) * 2.5)));
    }
    return h;
  }
  heightAt(x, z) {
    const i = Math.floor((x + this.hx) / this.cell), j = Math.floor((z + this.hz) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return 0;
    const k = (j * this.nx + i) * 4;
    return this.cells[k] || this.cells[k + 2] ? 0 : this.cells[k + 3] / 255 * B.GRASS_HMAX;
  }
  get maxHeight() { let m = 0; for (let k = 3; k < this.cells.length; k += 4) if (!this.cells[k - 1] && this.cells[k] > m) m = this.cells[k]; return m / 255 * B.GRASS_HMAX; }
  // scythe: lower tall grass in a half-disc in front of (x, z) down to toH; returns cells lowered
  scythe(x, z, rad, fx, fz, toH, onCut) {
    const c = this.cell, toA = Math.round(toH / B.GRASS_HMAX * 255), tallA = B.MOWER_MAX_H / B.GRASS_HMAX * 255;
    const i0 = Math.max(0, Math.floor((x - rad + this.hx) / c)), i1 = Math.min(this.nx - 1, Math.floor((x + rad + this.hx) / c));
    const j0 = Math.max(0, Math.floor((z - rad + this.hz) / c)), j1 = Math.min(this.nz - 1, Math.floor((z + rad + this.hz) / c));
    let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = (j * this.nx + i) * 4;
      if (this.cells[k] || this.cells[k + 2] || this.cells[k + 3] <= toA) continue;
      const [cx, cz] = this.center(i, j), dx = cx - x, dz = cz - z;
      if (dx * dx + dz * dz > rad * rad || dx * fx + dz * fz < -0.1) continue;
      if (this.cells[k + 3] > tallA) this.tallLeft--;
      this.cells[k + 3] = toA; n++;
      if (onCut && n % 3 === 0) onCut(cx, cz);
    }
    if (n) this.dirty = true;
    return n;
  }
  // after loading saved cells: recount what is cut and what is still too tall
  recount() {
    const tallA = B.MOWER_MAX_H / B.GRASS_HMAX * 255; this.cut = 0; this.tallLeft = 0;
    for (let k = 0; k < this.cells.length; k += 4) {
      if (this.cells[k + 2]) continue;
      if (this.cells[k]) this.cut++; else if (this.cells[k + 3] > tallA) this.tallLeft++;
    }
    this.dirty = true;
  }
  get progress() { return this.cut / this.cuttable; }
  // cut every grass cell within radius; calls onCut(x, z) for clipping effects.
  // Every pass also lays the grass the way the mower drives, cut or not: that is what
  // makes stripes. A pass along z and one along x cross into checks (see shade).
  cutCircle(x, z, rad, fx, fz, onCut, maxH = 99, lay = true) {
    const maxA = maxH / B.GRASS_HMAX * 255;
    const c = this.cell, i0 = Math.max(0, Math.floor((x - rad + this.hx) / c)), i1 = Math.min(this.nx - 1, Math.floor((x + rad + this.hx) / c));
    const j0 = Math.max(0, Math.floor((z - rad + this.hz) / c)), j1 = Math.min(this.nz - 1, Math.floor((z + rad + this.hz) / c));
    const alongZ = Math.abs(fz) >= Math.abs(fx), light = alongZ ? fz < 0 : fx > 0;
    const bits = alongZ ? (1 | (light ? 2 : 0)) : (4 | (light ? 8 : 0)), keep = alongZ ? 12 : 3;
    let n = 0, laid = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const q = j * this.nx + i, k = q * 4;
      if (this.cells[k + 2]) continue;
      const [cx, cz] = this.center(i, j);
      if ((cx - x) ** 2 + (cz - z) ** 2 > rad * rad) continue;
      if (this.cells[k]) {   // already short: only the direction it lies in changes
        if (!lay) continue;
        const p = (this.pass[q] & keep) | bits; if (p !== this.pass[q]) { this.pass[q] = p; this.cells[k + 1] = B.GrassField.shade(p); laid++; }
        continue;
      }
      if (this.cells[k + 3] > maxA) continue;
      if (this.cells[k + 3] > B.MOWER_MAX_H / B.GRASS_HMAX * 255) this.tallLeft--;   // the mower took tall grass itself
      this.pass[q] = (this.pass[q] & keep) | bits;
      this.cells[k] = 255; this.cells[k + 1] = B.GrassField.shade(this.pass[q]); n++;
      if (onCut && n % 2 === 0) onCut(cx, cz);
    }
    if (n) this.cut += n;
    if (n || laid) this.dirty = true;
    return n;
  }
  // how a patch of short grass looks from the pass bits: 1 = rolled along z, 2 = away from
  // the camera (light); 4 = rolled along x, 8 = to the right (light). Both ways: the
  // crossing reads light where exactly one pass was light, dark where they agree.
  static shade(p) {
    const z = p & 1, x = p & 4, zl = (p & 2) ? 1 : 0, xl = (p & 8) ? 1 : 0;
    return (z && x ? zl ^ xl : z ? zl : xl) ? 255 : 0;
  }
  // how well the cut lawn shows the client's pattern: share of cells in the right shade,
  // in whichever phase the gardener started (light or dark first)
  patternScore(P) {
    if (!P) return 1;
    let a = 0, b = 0, n = 0;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const k = (j * this.nx + i) * 4; if (this.cells[k + 2]) continue;
      n++; if (!this.cells[k]) continue;
      const [x, z] = this.center(i, j), want = B.GrassField.target(P, x + this.hx, z + this.hz), got = this.cells[k + 1] > 127 ? 1 : 0;
      if (want === got) a++; else b++;
    }
    return n ? Math.max(a, b) / n : 1;
  }
  // the client's drawing: 1 = light at (u, v) metres from the lawn's corner
  static target(P, u, v) {
    const a = Math.floor(u / P.w) & 1;
    return P.kind === 'checks' ? a ^ (Math.floor(v / P.wz) & 1) : a;
  }
  // cut up to `count` remaining cells (gentle auto-finish); returns cells left before this step
  finishStep(count, onCut) {
    let left = 0, n = 0;
    for (let k = 0; k < this.cells.length && n < count; k += 4) {
      if (this.cells[k] || this.cells[k + 2]) continue;
      left++;
      const c = k / 4, j = (c / this.nx) | 0, [x, z] = this.center(c % this.nx, j);
      this.cells[k] = 255; this.cells[k + 1] = this.level.pattern ? B.GrassField.target(this.level.pattern, x + this.hx, z + this.hz) * 255 : (j >> 4) & 1 ? 255 : 0; this.cut++; n++; this.dirty = true;
      if (onCut && n % 3 === 0) onCut(x, z);
    }
    return left;
  }
};
