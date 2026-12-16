// core/sun.js — time of day is the sun. No clock is ever shown: the sun's height,
// the colour of the light and the length of the shadows tell the time.
// frac 0 = sunrise, 0.5 = noon, 1 = sunset. Winter days are shorter and lower.
// Rust: `struct DayClock` + `fn sun_state(frac, season) -> SunState`.
B.SEASONS = {
  //          daylight in play-seconds, highest sun (radians)
  spring: { dayLen: 360, maxEl: 0.95 },
  summer: { dayLen: 420, maxEl: 1.10 },
  autumn: { dayLen: 330, maxEl: 0.80 },
  winter: { dayLen: 260, maxEl: 0.52 },
};
B.DayClock = class {
  // night: a night job's clock runs from dusk to dawn under the moon (B.nightState)
  constructor(season = 'summer', startFrac = 0.06, night = false) {
    this.season = B.SEASONS[season] ? season : 'summer'; this.night = night;
    this.frac = startFrac; this.running = true; this.limit = 1;   // core/overtime.js moves the limit into the dusk
    this.state = this.night ? B.nightState(this.frac) : B.sunState(this.frac, this.season);
    this.cloud = 0;   // core/weather.js: a grey day softens the light
  }
  // the lamps: on all night; after sunset they come on as the light goes
  get lamp() { return this.night ? 1 : B.math.clamp((this.frac - 0.98) / 0.07, 0, 1); }
  get dayLen() { return this.night ? 360 : B.SEASONS[this.season].dayLen; }
  step(dt) {
    if (this.running) this.frac = Math.min(this.limit, this.frac + dt / this.dayLen);
    this.state = this.night ? B.nightState(this.frac) : B.weather.shade(this.frac > 1 ? B.duskState(this.frac, this.season) : B.sunState(this.frac, this.season), this.cloud);
  }
};
// moonlight: cool blue-violet, a little dusk glow at the start, the first grey of dawn at the end;
// the moon crosses high, so shadows stay short and soft
B.nightState = function (frac) {
  const M = B.math, f = M.clamp(frac, 0, 1), az = Math.PI * (0.2 + 0.6 * f), el = 0.95;
  const dir = M.norm3([Math.cos(az) * Math.cos(el), Math.sin(el), -(0.4 + 0.5 * Math.sin(az)) * Math.cos(el)]);
  const dusk = M.clamp(1 - f / 0.08, 0, 1), dawn = M.clamp((f - 0.9) / 0.1, 0, 1);
  const base = [0.24, 0.29, 0.54], tint = base.map((v, k) => v + dusk * ([0.95, 0.66, 0.6][k] - v) * 0.6 + dawn * ([0.78, 0.72, 0.8][k] - v) * 0.7);
  const sky = [0.05 + 0.2 * dusk + 0.15 * dawn, 0.06 + 0.1 * dusk + 0.14 * dawn, 0.14 + 0.1 * dusk + 0.16 * dawn];
  return { frac, el, dir, light: M.norm3([dir[0], 1.3, dir[2]]), tint, sky };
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
// after sunset (only when you stay late, core/overtime.js): the glow fades from the sky and the
// light turns to the cool blue of the night by B.DUSK; shadows keep the sunset's direction
B.duskState = function (frac, season) {
  const M = B.math, t = M.clamp((frac - 1) / (B.DUSK - 1), 0, 1), a = B.sunState(1, season), n = B.nightState(0.5);
  const mix = (x, y, k) => x.map((v, i) => M.lerp(v, y[i], k)), e = t * (2 - t);
  const d = M.norm3(mix(a.dir, n.dir, e)), l = M.norm3(mix(a.light, n.light, e));   // no sun now: the shadows shorten and soften
  return { frac, el: M.lerp(a.el, n.el, e), dir: d, light: l, tint: mix(a.tint, n.tint.map(v => v * 0.9), e), sky: mix(a.sky, n.sky, e) };
};
