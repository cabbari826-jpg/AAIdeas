// core/overtime.js — staying late (user, 0.41). A starter mower can't always finish a big lawn by
// the time the client named. When that time comes and the lawn is not done, the game stops and asks:
//  - stay late: keep working, into the dusk if need be. The client is glad you stayed: no star lost
//    for lateness and no late cut in pay. But you get tired: done before sunset -> you sleep in
//    tomorrow (little of the day left); done after sunset -> tomorrow is a rest day, no work.
//    When it is fully dark the job ends anyway, paid for the share done (one star off, unfinished).
//  - stop: paid for the share done, and the client is not pleased (late and unfinished, two stars off).
// Free practice, replays and night jobs never ask. Rust: `enum Overtime { Ask, Stay, Stop }`.
B.DUSK = 1.2;   // the day clock past sunset: 1 = the sun is down, DUSK = dark (only when you stay late)
B.overtime = {
  SLEEP_IN: 0.3,    // the morning after a late day: you wake at late morning
  REST_WAKE: 0.45,  // the morning after working into the dusk: up at noon, and no work today
  due(g) {
    const j = g.job, c = g.contract;
    return !!(g.opts && g.opts.offer) && !g.opts.replay && !j.replay && !j.ot && j.phase === 'play' && !g.day.night && !!c && g.day.frac >= c.deadline;
  },
  // called every step of a job; true while the question is on screen (the job waits)
  check(g) {
    if (g.job.ot === 'ask') return true;
    if (!this.due(g)) return false;
    g.job.ot = 'ask'; g.control === 'foot' || (g.mower.v = 0); g.emit('overtime'); return true;
  },
  share(g) { const j = g.job; return j.drift ? Math.max(0, Math.min(0.99, j.progress || 0)) : Math.min(0.99, g.grass.progress); },
  stay(g) { if (g.job.ot !== 'ask') return false; g.job.ot = 'stay'; g.day.limit = B.DUSK; return true; },
  stop(g) {
    const j = g.job; if (j.ot !== 'ask') return false;
    j.ot = 'stop'; j.phase = 'done'; j.doneT = 0; j.sunset = true;
    B.modes.mow.settle(g, g.day.frac, this.share(g)); g.emit('done', { time: j.t, payout: j.payout, sunset: true });
    return true;
  },
  // the day clock reached its end (sunset, or dark when staying late)
  over(g) { return g.day.frac >= g.day.limit; },
  // after the job is paid: staying late tires you (kept overnight)
  settled(g, endFrac) {
    if (g.job.ot !== 'stay') return;
    g.tired = Math.max(g.tired || 0, endFrac > 1 ? 2 : 1); g.energy = 0;   // no night job tonight either
  },
  // the next morning: how long you slept, and whether today is a rest day
  morning(g) { g.slept = g.tired || 0; g.rest = g.slept === 2; g.tired = 0; },
  wake(g, w) { return g.slept === 2 ? Math.max(w, this.REST_WAKE) : g.slept === 1 ? Math.max(w, this.SLEEP_IN) : w; },
  note(g) { return g.slept ? { type: 'note', key: g.slept === 2 ? 'restDay' : 'sleptIn', i: 0 } : null; },
  board(g, offers) { return g.rest ? offers.map(o => Object.assign({}, o, { lock: 'rest', locked: true })) : offers; },
};
