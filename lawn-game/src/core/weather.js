'use strict';
// core/weather.js — gentle weather (DESIGN 8r, 0.34). Fixed per calendar day (same day, same weather).
// Never a punishment: after a night of rain the grass has grown (lawns pay 10% more), on hot summer
// days more clients ask for watering, grey days are simply softer light. Winter keeps its snow jobs.
// Rust: `fn today(day, season) -> Weather`, `fn shade(state, cloud)`.
B.weather = {
  RAIN: { spring: 0.35, summer: 0.2, autumn: 0.35, winter: 0 },
  today(day, season) {
    const r = new B.Rng(day * 31 + 7);
    if (r.chance(this.RAIN[season] || 0)) return { kind: 'rain', cloud: 0.45 };   // it rained overnight
    if (season === 'summer' && r.chance(0.35)) return { kind: 'hot', cloud: 0 };
    if (season !== 'summer' && r.chance(0.3)) return { kind: 'cloudy', cloud: 0.35 };
    return { kind: 'clear', cloud: 0 };
  },
  // a grey sky: the warm light and the sky drift toward a soft silver
  shade(s, cloud) {
    if (!cloud) return s;
    const M = B.math, grey = [0.86, 0.88, 0.92], sky = [0.7, 0.74, 0.8];
    s.tint = s.tint.map((v, k) => M.lerp(v, grey[k] * (0.85 + 0.15 * v), cloud));
    s.sky = s.sky.map((v, k) => M.lerp(v, sky[k], cloud));
    return s;
  },
};
