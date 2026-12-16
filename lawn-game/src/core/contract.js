// core/contract.js — a paid job: what the client pays, when they want it done
// (told by the sun, never a countdown) and how the pay is worked out at the end.
// Pure data in, pure data out. Rust: `struct Contract`, `struct Payout`.
B.DEADLINES = [   // sun positions a client can name (see core/sun.js)
  { id: 'lateMorning', frac: 0.3 }, { id: 'noon', frac: 0.5 },
  { id: 'evening', frac: 0.75 }, { id: 'sunset', frac: 1.0 },
];
B.contract = {
  RATE: 1.5,        // m² a beginner mows per second, on average
  SLACK: 1.25,      // generous: the deadline allows 25% more than the average time
  // the price list, the same for every client (so pay always makes sense):
  PER_M2: 0.16,     // mowing, per square metre
  TALL: 15,         // each patch of grass as tall as a person (scythe work first)
  TRIM: 3,          // each bed, tree or rock to mow around carefully
  RUSH: 0.3,        // +30% when the client wants it by noon or earlier
  POOL: 20,         // skimming the pool, paid on top when it is done
  LATE_STAY: 0.1,  // late, but you stayed to finish: -10% instead of -20% (user, 0.41)
  NIGHT: 1.25,      // +25% for working by the headlamp (a football club pays ×1.3 for its pitch)
  PATTERN: 0.35,    // a pattern order: up to +35% for a clean drawing (full from FULL_AT of the lawn right)
  FULL_AT: 0.85, NONE_AT: 0.55,
  make(level, grass, day) {
    const area = grass.cuttable * grass.cell * grass.cell;
    const tall = level.growth.patches.filter(p => p.h > 1.3).length;
    const trim = level.beds.length + level.trees.filter(t => t.inLawn).length + level.rocks.length;
    // when the client wants it: one of the times that can still be made, by the client's own whim
    const rate = { leaves: 0.9, snow: 1.6 }[level.kind] || this.RATE;   // m² a second: leaves are slow work
    const need = day.frac + area / rate * this.SLACK / day.dayLen + tall * 25 / day.dayLen + (level.water ? area / B.water.RATE[level.water] * this.SLACK / day.dayLen : 0);
    const ok = B.DEADLINES.filter(d => d.frac >= need);
    const r = new B.Rng(level.seed * 31 + 7), night = level.time === 'night';
    const dl = night ? { id: 'dawn', frac: 1 } : ok.length ? ok[Math.min(ok.length - 1, Math.floor(r.next() * r.next() * ok.length))] : B.DEADLINES[B.DEADLINES.length - 1];
    const rush = !night && dl.frac <= 0.5;
    const kind = level.kind || 'mow', per = { mow: this.PER_M2, leaves: 0.15, snow: 0.13 }[kind];
    const parts = { mow: Math.round(area * per), tall: tall * this.TALL, trim: kind === 'snow' ? 0 : trim * this.TRIM };
    const sum = parts.mow + parts.tall + parts.trim;
    const base = Math.round(sum * (rush ? 1 + this.RUSH : 1) * (night ? this.NIGHT : 1) * (level.starry ? 1.5 : 1) * (level.pitch ? 1.3 : 1) * (level.rainy ? 1.1 : 1) / 5) * 5;   // night work pays more; the Starry Night most
    return { base, deadline: dl.frac, deadlineId: dl.id, flowerCost: 3, rush, tight: !night && !ok.length, area: Math.round(area), water: level.water ? B.water.price(area) : 0, waterTool: level.water || null, parts, pattern: level.pattern ? level.pattern.kind : null, pitch: !!level.pitch };
  },
  patternBonus(c, score) { return Math.round(c.base * this.PATTERN * B.math.clamp((score - this.NONE_AT) / (this.FULL_AT - this.NONE_AT), 0, 1)); },
  // job = { flowers: touches of flower beds, endFrac: sun position at the finish }
  payout(c, job) {
    if (job.done !== undefined && job.done < 1) {          // unfinished at sunset: pay for the share done
      const lines = [{ id: 'partPay', v: Math.round(c.base * job.done), pct: Math.round(job.done * 100) }];
      if (job.pool) lines.push({ id: 'poolLine', v: this.POOL });
      if (c.water && job.water > 0) lines.push({ id: 'waterLine', v: Math.round(c.water * job.water) });
      if (job.flowers > 0) lines.push({ id: 'flowers', v: -Math.min(Math.round(c.base * 0.4), job.flowers * c.flowerCost) });
      const total = Math.max(0, lines.reduce((s, l) => s + l.v, 0));
      return { lines, total };
    }
    const lines = [{ id: 'pay', v: c.base }];
    if (job.endFrac <= c.deadline) lines.push({ id: 'onTime', v: Math.round(c.base * 0.25) });
    else if (job.stayed) lines.push({ id: 'lateStay', v: -Math.round(c.base * this.LATE_STAY) });   // stayed late to finish: a smaller cut, and no star off (core/overtime.js)
    else lines.push({ id: 'late', v: -Math.round(c.base * 0.2) });
    if (job.flowers > 0) lines.push({ id: 'flowers', v: -Math.min(Math.round(c.base * 0.4), job.flowers * c.flowerCost) });
    if (job.pool) lines.push({ id: 'poolLine', v: this.POOL });
    if (c.water && job.water > 0) lines.push({ id: 'waterLine', v: Math.round(c.water * job.water) });   // watering, by the share that got wet
    if (job.pattern != null) lines.push({ id: 'patternLine', v: this.patternBonus(c, job.pattern), pct: Math.round(job.pattern * 100) });
    if (job.borrowed > 0) lines.push({ id: 'borrowLine', v: -10 * job.borrowed });
    if (job.spills > 0) lines.push({ id: 'spill', v: -2 * job.spills });
    const total = Math.max(Math.round(c.base * 0.5), lines.reduce((s, l) => s + l.v, 0));   // never below half
    return { lines, total };
  },
};
