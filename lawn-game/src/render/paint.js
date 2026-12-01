// render/paint.js — the painted mark maps (CPU only, deterministic).
// marks: RGBA 512x512, brushstrokes along a swirling flow field
//   r,g = tone strokes, b = broken-colour dabs, a = grass tuft height
// regions: RGBA 128x128 covering the ground: r = soil, g = detail density, b = dry/lily
B.paint = (() => {
  function paintMarks(N, seedv) {
    // Brushstrokes laid along a swirling flow field (wrapping, so tiles meet):
    // each stroke is a short curved band of one tone, 1-2 marks wide.
    let s = seedv;
    const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const TAU = Math.PI * 2, k = TAU / N;
    const vort = [];
    for (let i = 0; i < 14; i++) vort.push([r() * N, r() * N, (r() < 0.5 ? -1 : 1) * (0.6 + r()), 18 + r() * 40]);
    const flow = (x, y) => {
      let a = 0.9 * Math.sin(x * k * 2 + 1.3) + 0.7 * Math.cos(y * k * 3 + Math.sin(x * k * 2) * 1.5);
      let dx = Math.cos(a), dy = Math.sin(a);
      for (const [vx, vy, w, rad] of vort) {
        let ex = x - vx, ey = y - vy;
        ex -= Math.round(ex / N) * N; ey -= Math.round(ey / N) * N;
        const d2 = ex * ex + ey * ey, f = w * Math.exp(-d2 / (rad * rad)) * 1.6;
        const d = Math.sqrt(d2) + 1e-3;
        dx += -ey / d * f; dy += ex / d * f;
      }
      const l = Math.hypot(dx, dy) + 1e-6; return [dx / l, dy / l];
    };
    const out = new Uint8Array(N * N * 4);
    for (let ch = 0; ch < 4; ch++) {
      const f = new Float32Array(N * N).fill(ch === 3 ? 0.0 : 0.5);
      const strokes = N * N * (ch === 3 ? 0.11 : ch === 2 ? 0.05 : 0.085);
      for (let i = 0; i < strokes; i++) {
        let x = r() * N, y = r() * N;
        const zone = 0.5 + 0.5 * Math.sin(x * 0.045 + ch) * Math.cos(y * 0.037 - ch * 2);
        if (ch !== 3 && r() > 0.4 + 0.6 * zone) continue;
        let v;
        if (ch === 3) v = 0.45 + r() * 0.55;
        else { const t = r(); v = t < 0.16 ? 0.02 : t < 0.4 ? 0.27 : t < 0.68 ? 0.73 : t < 0.9 ? 0.92 : 0.99; }
        const len = 5 + (r() * 11 | 0), wide = r() < 0.55, dirS = r() < 0.5 ? 1 : -1;
        for (let st = 0; st < len; st++) {
          const [dx, dy] = flow(x, y);
          const put = (px, py, val) => {
            const id = ((Math.floor(py) % N + N) % N) * N + ((Math.floor(px) % N + N) % N);
            f[id] = ch === 3 ? Math.max(f[id], val) : val;
          };
          const tv = ch === 3 ? v - st * 0.015 : v;
          put(x, y, tv);
          if (wide) put(x - dy, y + dx, tv);
          x += dx * dirS; y += dy * dirS;
        }
      }
      for (let i = 0; i < N * N; i++) out[i * 4 + ch] = Math.round(Math.min(1, f[i]) * 255);
    }
    return out;
  }
  function paintRegions(N, seed) {
    const r = new B.Rng(seed);
    const f = [new Float32Array(N * N), new Float32Array(N * N).fill(0.35), new Float32Array(N * N)];
    for (let ch = 0; ch < 3; ch++) for (let i = 0; i < 90; i++) {
      const cx = r.next() * N, cy = r.next() * N, rx = 2 + r.next() * 7, ry = 2 + r.next() * 6, v = r.next(), a = r.next() * 3;
      for (let y = Math.floor(cy - 9); y < cy + 9; y++) for (let x = Math.floor(cx - 9); x < cx + 9; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) continue;
        const dx = x - cx, dy = y - cy, u = (dx * Math.cos(a) + dy * Math.sin(a)) / rx, w = (-dx * Math.sin(a) + dy * Math.cos(a)) / ry;
        const q = 1 - (u * u + w * w); if (q > 0) f[ch][y * N + x] = Math.max(f[ch][y * N + x], v * Math.min(1, q * 2));
      }
    }
    const out = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) { out[i * 4] = f[0][i] * 255; out[i * 4 + 1] = f[1][i] * 255; out[i * 4 + 2] = f[2][i] * 255; out[i * 4 + 3] = 255; }
    return out;
  }
  return { paintMarks, paintRegions };
})();
