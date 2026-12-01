// core/sun.js — time of day is the sun. No clock is ever shown: the sun's height,
// the colour of the light and the length of the shadows tell the time.
// frac 0 = sunrise, 0.5 = noon, 1 = sunset. Winter days are shorter and lower.
// Rust: `struct DayClock` + `fn sun_state(frac, season) -> SunState`.
B.SEASONS = {
  //          daylight in play-seconds, highest sun (radians)
  spring: { dayLen: 720, maxEl: 0.95 },
  summer: { dayLen: 900, maxEl: 1.10 },
  autumn: { dayLen: 660, maxEl: 0.80 },
  winter: { dayLen: 480, maxEl: 0.52 },
};
B.DayClock = class {
  constructor(season = 'summer', startFrac = 0.06) {
    this.season = B.SEASONS[season] ? season : 'summer';
    this.frac = startFrac; this.running = true;
    this.state = B.sunState(this.frac, this.season);
  }
  get dayLen() { return B.SEASONS[this.season].dayLen; }
  step(dt) {
    if (this.running) this.frac = Math.min(1, this.frac + dt / this.dayLen);
    this.state = B.sunState(this.frac, this.season);
  }
};
// Light grade by sun height: warm gold low in the sky, clear butter-white at noon.
B.SUN_GRADES = [
  // height 0..1,  light tint (multiplies the painted colour), sky colour
  [0.00, [1.08, 0.86, 0.72], [0.42, 0.36, 0.46]],
  [0.18, [1.08, 0.94, 0.80], [0.44, 0.44, 0.54]],
  [0.45, [1.03, 0.98, 0.90], [0.36, 0.44, 0.55]],
  [1.00, [1.00, 1.00, 0.98], [0.30, 0.40, 0.52]],
];
B.sunState = function (frac, season) {
  const S = B.SEASONS[season] || B.SEASONS.summer, M = B.math;
  const arc = Math.sin(Math.PI * M.clamp(frac, 0, 1));               // 0 at the horizon, 1 at noon
  const el = 0.3 + (S.maxEl - 0.3) * arc;                           // never fully flat: keeps shadows readable
  const az = Math.PI * (0.12 + 0.76 * frac);                          // rises on the right, sets on the left
  const dir = M.norm3([Math.cos(az) * Math.cos(el), Math.sin(el), -(0.35 + 0.65 * Math.sin(az)) * Math.cos(el)]);
  const h = M.clamp((el - 0.3) / (1.10 - 0.3), 0, 1);
  const G = B.SUN_GRADES; let i = 0; while (i < G.length - 2 && h > G[i + 1][0]) i++;
  const t = M.clamp((h - G[i][0]) / (G[i + 1][0] - G[i][0]), 0, 1);
  const mix = (a, b) => a.map((v, k) => M.lerp(v, b[k], t));
  // shading uses a gentler height so the painted ramps stay rich all day;
  // the real height drives the shadows and the light colour
  const le = M.clamp(el, 0.5, 0.72);
  const light = M.norm3([dir[0], Math.tan(le) * Math.hypot(dir[0], dir[2]), dir[2]]);
  return { frac, el, dir, light, tint: mix(G[i][1], G[i + 1][1]), sky: mix(G[i][2], G[i + 1][2]) };
};
