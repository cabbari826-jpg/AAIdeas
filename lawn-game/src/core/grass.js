// core/grass.js — the lawn as a grid of cells (CELL metres). Pure data, no GPU.
// cells: RGBA bytes per cell so the renderer can upload it directly:
//   R = cut, G = stripe direction (light/dark), B = no grass (bed, trunk, rock).
B.GrassField = class {
  constructor(level, cell = 0.1) {
    this.cell = cell; this.hx = level.lawn.hx; this.hz = level.lawn.hz;
    this.nx = Math.round(this.hx * 2 / cell); this.nz = Math.round(this.hz * 2 / cell);
    this.cells = new Uint8Array(this.nx * this.nz * 4);
    this.level = level; this.reset();
  }
  center(i, j) { return [-this.hx + (i + 0.5) * this.cell, -this.hz + (j + 0.5) * this.cell]; }
  reset() {
    const L = this.level; this.cuttable = 0; this.cut = 0;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const k = (j * this.nx + i) * 4, [x, z] = this.center(i, j);
      let blocked = false;
      for (const b of L.beds) if (Math.hypot(x - b.x, z - b.z) < b.r + 0.12) blocked = true;
      for (const t of L.trees) if (t.inLawn && Math.hypot(x - t.x, z - t.z) < 0.28) blocked = true;
      for (const r of L.rocks) if (Math.hypot(x - r.x, z - r.z) < r.r + 0.05) blocked = true;
      this.cells[k] = 0; this.cells[k + 1] = 0; this.cells[k + 2] = blocked ? 255 : 0; this.cells[k + 3] = 255;
      if (!blocked) this.cuttable++;
    }
    this.dirty = true;
  }
  get progress() { return this.cut / this.cuttable; }
  // cut every grass cell within radius; calls onCut(x, z) for clipping effects
  cutCircle(x, z, rad, fx, fz, onCut) {
    const c = this.cell, i0 = Math.max(0, Math.floor((x - rad + this.hx) / c)), i1 = Math.min(this.nx - 1, Math.floor((x + rad + this.hx) / c));
    const j0 = Math.max(0, Math.floor((z - rad + this.hz) / c)), j1 = Math.min(this.nz - 1, Math.floor((z + rad + this.hz) / c));
    const stripe = Math.abs(fz) >= Math.abs(fx) ? (fz < 0 ? 255 : 0) : (fx > 0 ? 255 : 0);
    let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = (j * this.nx + i) * 4;
      if (this.cells[k] || this.cells[k + 2]) continue;
      const [cx, cz] = this.center(i, j);
      if ((cx - x) ** 2 + (cz - z) ** 2 > rad * rad) continue;
      this.cells[k] = 255; this.cells[k + 1] = stripe; n++;
      if (onCut && n % 2 === 0) onCut(cx, cz);
    }
    if (n) { this.cut += n; this.dirty = true; }
    return n;
  }
  // cut up to `count` remaining cells (gentle auto-finish); returns cells left before this step
  finishStep(count, onCut) {
    let left = 0, n = 0;
    for (let k = 0; k < this.cells.length && n < count; k += 4) {
      if (this.cells[k] || this.cells[k + 2]) continue;
      left++;
      const c = k / 4, j = (c / this.nx) | 0, [x, z] = this.center(c % this.nx, j);
      this.cells[k] = 255; this.cells[k + 1] = (j >> 4) & 1 ? 255 : 0; this.cut++; n++; this.dirty = true;
      if (onCut && n % 3 === 0) onCut(x, z);
    }
    return left;
  }
};
