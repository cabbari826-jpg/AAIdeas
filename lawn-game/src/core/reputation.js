// core/reputation.js — how clients rate the gardener, and what the town thinks of them.
// Each finished job gets 1..5 stars (late, trampled flowers, spills, a stalled engine cost
// stars); the reputation is a slow running average that raises or lowers what clients
// offer on the board (DESIGN 8b.4). Rust: `fn rate(job) -> u8`, `struct Reputation(f32)`.
B.reputation = {
  START: 4,
  rate(job, onTime) {
    let s = 5;
    if (!onTime) s -= 1;
    if (job.unfinished) s -= 1;   // left before the lawn was done (core/overtime.js)
    if (job.flowers > 0) s -= 1;
    if (job.flowers > 3) s -= 1;
    if (job.spills > 0 || job.borrowed > 0) s -= 1;
    if (job.stalls > 0) s -= 1;
    if (job.damage > 0.04) s -= 1;
    if (job.pattern != null && job.pattern < 0.6) s -= 1;   // the client asked for a pattern and got a plain lawn   // the client's or the hire shop's mower came back hurt
    return Math.max(1, s);
  },
  add(g, stars) { g.rep = (g.rep == null ? this.START : g.rep) * 0.9 + stars * 0.1; return g.rep; },   // slow (user, 0.32): ~7 perfect jobs from 4.0 to 4.5
  // offers scale with reputation: 3 stars = -7.5%, 5 stars = +15%
  // a good name opens doors: one bigger, better paid yard a day is offered only to gardeners
  // with at least TRUSTED stars (shown locked below that); the hire shop takes 10% off at 4.5 (mowers.rentPrice)
  TRUSTED: 4.3, PREMIUM: 1.4,
  trusted(rep) { return (rep == null ? this.START : rep) >= this.TRUSTED; },
  factor(rep) { return B.math.clamp(0.85 + 0.075 * ((rep == null ? this.START : rep) - 3), 0.85, 1.15); },
};
