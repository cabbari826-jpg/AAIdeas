// core/contract.js — a paid job: what the client pays, when they want it done
// (told by the sun, never a countdown) and how the pay is worked out at the end.
// Pure data in, pure data out. Rust: `struct Contract`, `struct Payout`.
B.DEADLINES = [   // sun positions a client can name (see core/sun.js)
  { id: 'lateMorning', frac: 0.3 }, { id: 'noon', frac: 0.5 },
  { id: 'evening', frac: 0.75 }, { id: 'sunset', frac: 1.0 },
];
B.contract = {
  RATE: 1.5,        // m² a beginner mows per second, on average
  SLACK: 1.25,      // generous: the deadline allows 60% more than the average time
  make(level, grass, day) {
    const area = grass.cuttable * grass.cell * grass.cell;
    const tall = level.growth.patches.some(p => p.h > 1.3);   // scythe work first: paid extra
    const base = Math.round((20 + area * 0.12) / 5) * 5 + (tall ? 15 : 0);
    const need = day.frac + area / this.RATE * this.SLACK / day.dayLen;
    const dl = B.DEADLINES.find(d => d.frac >= need) || B.DEADLINES[B.DEADLINES.length - 1];
    return { base, deadline: dl.frac, deadlineId: dl.id, flowerCost: 3 };
  },
  // job = { flowers: touches of flower beds, endFrac: sun position at the finish }
  payout(c, job) {
    if (job.done !== undefined && job.done < 1) {          // unfinished at sunset: pay for the share done
      const lines = [{ id: 'partPay', v: Math.round(c.base * job.done), pct: Math.round(job.done * 100) }];
      if (job.flowers > 0) lines.push({ id: 'flowers', v: -Math.min(Math.round(c.base * 0.4), job.flowers * c.flowerCost) });
      const total = Math.max(0, lines.reduce((s, l) => s + l.v, 0));
      return { lines, total };
    }
    const lines = [{ id: 'pay', v: c.base }];
    if (job.endFrac <= c.deadline) lines.push({ id: 'onTime', v: Math.round(c.base * 0.25) });
    else lines.push({ id: 'late', v: -Math.round(c.base * 0.2) });
    if (job.flowers > 0) lines.push({ id: 'flowers', v: -Math.min(Math.round(c.base * 0.4), job.flowers * c.flowerCost) });
    if (job.borrowed > 0) lines.push({ id: 'borrowLine', v: -10 * job.borrowed });
    if (job.spills > 0) lines.push({ id: 'spill', v: -2 * job.spills });
    const total = Math.max(Math.round(c.base * 0.5), lines.reduce((s, l) => s + l.v, 0));   // never below half
    return { lines, total };
  },
};
