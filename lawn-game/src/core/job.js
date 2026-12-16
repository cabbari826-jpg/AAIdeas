// core/job.js — a job is a mode with phases. MowJob: play -> finishing -> done.
// New minigames (refuel, sharpen, repair) and job types (leaves, snow) plug in
// as further modes registered in B.modes with the same shape:
//   { enter(game), update(game, dt, input), overview(game), exit(game) }
B.modes = {};
B.modes.mow = {
  FINISH_AT: 0.985,
  enter(g) {
    g.grass.reset(); g.particles.clear(); g.mower.place(g.level.start);
    const night = g.level.time === 'night';
    g.day = new B.DayClock(g.level.season, night ? (g.opts.nightAt || 0.01) : g.opts.sunStart, night); g.day.cloud = night ? 0 : g.level.cloud || 0;   // each job starts early in the morning; a night job at dusk
    g.walker = g.walker || new B.Walker(); g.control = 'mower'; g.near = null;
    g.job = { tallHint: 0, phase: 'play', t: 0, doneT: 0, milestone: 0, grow: 0, flowers: 0, spills: 0, borrowed: 0, turbo: 0, touching: null, payout: null };
    g.job.poolLeaves = g.level.pool ? B.pool.leaves(g.level) : null;   // a pool to skim (core/pool.js)
    g.contract = B.contract.make(g.level, g.grass, g.day);
    const o = g.opts.offer;   // the job was picked on the board: keep the terms it showed
    if (o) { g.contract.base = o.base; g.contract.deadlineId = o.deadlineId; g.contract.deadline = B.DEADLINES.find(d => d.id === o.deadlineId).frac; }
    // today's machine: your own (or the rented one), or the client's (core/mowers.js)
    let tool = o ? o.tool : 'own';
    if (g.level.kind === 'snow' && tool === 'own' && B.mowers.spec(g.gear.id).kind === 'push') tool = 'clientRide';   // a walk-behind mower has no plough: the client lends the tractor
    const use = B.mowers.forJob(g, g.seed, tool); g.job.use = use; g.job.cond0 = use.cond;
    B.mowers.apply(g.mower, use); B.intro.mower(g, use);   // a wide deck (core/intro.js)
    // the can is refilled (and paid for) in the evening; an electric one was charged overnight;
    // a client's mower comes with a tank nearly full
    if (g.level.kind === 'leaves' || g.level.kind === 'snow') B.drift.init(g);   // core/drift.js
    if (g.level.kitten && g.job.drift && !g.kitten) { g.job.drift.kitten = { x: g.level.kitten.x, z: g.level.kitten.z, found: false }; g.obstacles.push({ x: g.level.kitten.x, z: g.level.kitten.z, r: 0.5, kind: 'kitten' }); }
    g.mower.fuel = !g.mower.petrol ? 1 : use.own || use.rented ? 0.55 + 0.35 * new B.Rng(g.seed * 13 + 5).next() : 0.85;
    if (B.story.uncleHere(g) && g.mower.petrol) { g.mower.fuel = 1; g.job.uncleFuel = true; }   // the uncle's week: he fills it up before every job
    if (g.opts.replay) B.album.start(g, g.opts.replay);   // opened from the album: only the replay
  },
  update(g, dt, input) {
    input = B.comfort.apply(g, dt, input);   // cold hands in winter, sleep at night (core/story.js)
    if (g.job.replay) { g.job.grow = 1; B.album.step(g, dt); return; }
    if (B.overtime.check(g)) return;   // the client's time has come and the lawn isn't done: stay late or stop (core/overtime.js)   // core/album.js: the lawn mowed again along the saved path
    if (g.job.drift) { g.job.grow = 1; B.drift.update(g, dt, input); return; }   // leaves and snow jobs
    if (g.job.phase === 'water') { B.water.update(g, dt, input); return; }   // watering after the mowing (core/water.js)
    const j = g.job, m = g.mower, grass = g.grass;
    j.grow = Math.min(1, j.grow + dt * 0.8);
    if (j.phase === 'play') j.t += dt;
    const pw = j.phase === 'play' ? B.machine.power(m) : 1;
    const onFoot = g.control === 'foot', none = { x: 0, y: 0, mag: 0 };
    // long grass is heavy work: slower, thirstier
    // sample just beyond the blade's reach (closer in it is already cut), across the deck
    const ra = m.cutRadius + 0.3; let hh = 0;
    for (const s of [-0.35, 0, 0.35]) hh = Math.max(hh, grass.heightAt(m.x + m.fx * ra + m.fz * s, m.z + m.fz * ra - m.fx * s));
    j.load = B.math.lerp(j.load || 1, Math.max(1, Math.min(3.5, hh / 0.45)), 1 - Math.exp(-dt * 5));
    // engine heat by grass height (DESIGN 8c): low grass none, medium warms, tall warms fast;
    // the turbo adds to it; low grass and idling cool it. At the top it stalls until half cooled.
    const busy = !onFoot && j.phase === 'play' && Math.abs(m.v) > 0.3, band = B.grassBand(hh);
    j.band = busy ? band : 0;
    const warm = busy ? ([0, 0.12, 0.25][band] + (j.turbo > 0 ? 0.08 : 0)) * (m.heatK || 1) : 0;
    j.heat = B.math.clamp((j.heat || 0) + dt * warm - dt * (warm > 0 ? 0 : busy ? 0.02 : 0.08), 0, 1);
    if (j.heat >= 1 && !j.stall) { j.stall = true; j.stalls = (j.stalls || 0) + 1; B.mowers.condition(m, Math.max(0, m.cond - 0.05)); g.emit('stall'); }
    if (j.stall && j.heat < 0.5) j.stall = false;
    const hot = j.stall ? 0 : j.heat > 0.8 ? 0.6 : 1;
    const steer = onFoot ? none : { x: input.steer.x, y: input.steer.y, mag: input.steer.mag * pw * hot / (1 + 0.7 * (j.load - 1)) };
    const px = m.x, pz = m.z;
    const hit = m.step(dt, steer, g.level.lawn, g.obstacles, j.phase === 'play' && pw > 0 && !onFoot);
    // tall grass: the mower pushes through it, slowly and hot; a gentle hint that the scythe is easier
    if (!onFoot && band === 2 && j.phase === 'play') { if (j.tallHint <= 0 && !j.tallTold) { g.emit('tooTall'); j.tallTold = true; } j.tallHint = 3; }
    j.tallHint = Math.max(0, j.tallHint - dt);
    // at night fireflies drift over the lawn (many more on the Starry Night)
    if (g.day.night && g.rng.chance(g.level.starry ? 0.25 : 0.06)) { const L = g.level.lawn; g.particles.spawn(g.rng.range(-L.hx, L.hx), g.rng.range(-L.hz, L.hz), g.rng.range(-0.3, 0.3), g.rng.range(-0.3, 0.3), g.rng.chance(0.7) ? [1, 0.92, 0.45] : [0.75, 0.95, 0.6], 2); }
    // nitro: a short turbo; drinks fuel twice as fast
    j.turbo = Math.max(0, j.turbo - dt); m.boost = j.turbo > 0 ? 1.6 : 1;
    if (j.turbo > 0 && Math.abs(m.v) > 0.5 && g.rng.chance(0.5))
      g.particles.spawn(m.x - m.fx * 0.9, m.z - m.fz * 0.9, -m.fx * 2, -m.fz * 2, g.rng.chance(0.5) ? [0.55, 0.7, 0.95] : [0.95, 0.75, 0.45], 2);
    if (j.phase === 'play' && !onFoot) B.machine.step(g, m, dt, j.load * (j.turbo > 0 ? 2 : 1) * (m.burn || 1));
    // wear: thick grass, and knocking into things at speed (once per knock)
    if (j.phase === 'play' && !onFoot) { const knock = !!hit && !j.touching && Math.abs(m.v) > 1; B.mowers.wear(m, busy ? dt : 0, busy ? band : 0, knock); if (knock) g.emit('knock'); }
    // your own machine gets dirty while it cuts (the client's is their business)
    if (busy && j.use && j.use.tool === 'own') g.gear.dirt = Math.min(1, g.gear.dirt + dt * 0.0015);
    if (onFoot) this.stepFoot(g, dt, input);
    j.touching = hit; B.mowers.behind(g);
    const clip = (x, z) => g.particles.spawn(x, z, -m.fx * 1.5 + m.fz * 1.2, -m.fz * 1.5 - m.fx * 1.2, B.CLIP_COLORS[(g.rng.next() * 4) | 0], g.rng.chance(0.25) ? 2 : 1);
    if (j.phase === 'play') {
      if (!onFoot) { const sg = m.v < -0.1 ? -1 : 1; grass.cutCircle(m.x + m.fx * 0.15, m.z + m.fz * 0.15, m.cutRadius, m.fx * sg, m.fz * sg, clip, 99, Math.abs(m.v) > 0.4); }   // the roller lays the grass the way it drives
      if (!onFoot) B.feel.step(g, j, dt, grass.progress, Math.abs(m.v) * dt);
      if (!onFoot) B.album.note(g, j, m, dt);
      const ms = Math.floor(grass.progress * 4);
      if (ms > j.milestone && ms < 4) { j.milestone = ms; g.emit('milestone', ms); }
      // the sun has set (or, staying late, it is dark): the day ends here, the client pays for what was done
      if (B.overtime.over(g)) {
        j.phase = 'done'; j.doneT = 0; j.sunset = true; j.dark = j.ot === 'stay';
        this.settle(g, g.day.frac, Math.min(0.99, grass.progress)); g.emit('done', { time: j.t, payout: j.payout, sunset: true });
      } else if (grass.progress >= this.FINISH_AT && grass.tallLeft <= 0 && !onFoot) { j.phase = 'finishing'; B.feel.burst(g, m); g.emit('finishing'); }
    } else if (j.phase === 'finishing') {
      const left = grass.finishStep(Math.max(12, Math.ceil(grass.cuttable / 150)),
        (x, z) => g.particles.spawn(x, z, 0, 0, g.rng.chance(0.35) ? B.SPARKLE_COLOR : B.CLIP_COLORS[(g.rng.next() * 4) | 0], 1));
      if (!left && g.level.water && !j.water && (g.opts.offer || g.opts.water)) B.water.start(g, false);   // ordered watering comes first
      else if (!left) {
        j.phase = 'done'; j.doneT = 0;
        this.settle(g, g.day.frac);
        g.emit('done', { time: j.t, payout: j.payout });
      }
    } else j.doneT += dt;
  },
  overview(g) { return g.job.phase !== 'play' && g.job.phase !== 'water'; },
  // the client pays: the contract, then a fine for damage to a mower that is not yours,
  // a little extra for turning up with a clean shiny machine; the rating; your machine's state
  settle(g, endFrac, done) {
    const j = g.job, m = g.mower, u = j.use || { tool: 'own', own: true };
    if (g.level.pattern) j.pattern = g.grass.patternScore(g.level.pattern);   // how well the client's drawing came out
    const P = B.contract.payout(g.contract, { stayed: j.ot === 'stay', flowers: j.flowers, spills: j.spills, borrowed: j.borrowed, endFrac, done, pool: !!(g.level.pool && g.level.pool.clean), pattern: j.pattern, water: j.watered || 0 });
    j.damage = Math.max(0, (j.cond0 == null ? m.cond : j.cond0) - m.cond);
    if (!u.own && j.damage > 0.005) { const f = Math.round(j.damage * B.mowers.spec(u.id).price * 0.6); if (f) { P.lines.push({ id: 'damage', v: -f }); P.total -= f; } }
    if (u.own && g.gear.dirt < 0.15) { const b = Math.max(1, Math.round(g.contract.base * 0.05)); P.lines.push({ id: 'shine', v: b }); P.total += b; }
    j.payout = P;
    j.unfinished = done !== undefined && done < 1;
    j.stars = B.reputation.rate(j, (endFrac <= g.contract.deadline && j.ot !== 'stop') || j.ot === 'stay'); B.overtime.settled(g, endFrac); B.reputation.add(g, j.stars); B.album.settled(g); B.intro.settled(g);   // five stars: into the album
    if (u.own) { g.gear.cond = m.cond; g.gear.sharp = m.sharp; }   // the rental is repaired by the hire shop (you paid the fine)
    g.cal.money += P.total; g.cal.today += P.total; g.monthEarned = (g.monthEarned || 0) + Math.max(0, P.total);
  },
  // on foot: walk; walking into tall grass swings the scythe and lays it down
  stepFoot(g, dt, input) {
    const w = g.walker, grass = g.grass;
    const ahead = grass.heightAt(w.x + w.fx * 0.5, w.z + w.fz * 0.5) > B.MOWER_MAX_H;
    w.step(dt, input.steer, g.level.lawn, g.obstacles.concat([{ x: g.mower.x, z: g.mower.z, r: 0.55 }]), ahead);
    w.swingT = Math.max(0, w.swingT - dt);
    if (ahead && w.v > 0.2 && w.swingT <= 0) {
      w.swingT = 0.55; w.swing = 1;
      const hay = [[0.62, 0.6, 0.36], [0.72, 0.66, 0.4], [0.5, 0.55, 0.3]];
      const n = grass.scythe(w.x, w.z, 1.0, w.fx, w.fz, B.SCYTHE_TO_H,
        (x, z) => g.particles.spawn(x, z, w.fz * 1.2, -w.fx * 1.2, hay[(g.rng.next() * 3) | 0], 2));
      if (n) g.emit('scythe', n);
    }
    w.swing = Math.max(0, w.swing - dt / 0.55);
  },
  // get off / on the mower (offered by the HUD as a context button)
  canDismount(g) {
    const m = g.mower;
    // any time the mower (nearly) stands still: walk off to look around, use the scythe, stretch
    return g.control === 'mower' && g.job.phase === 'play' && Math.abs(m.v) <= 0.6 && !(g.job.drift && g.job.drift.kind === 'leaves');
  },
  canMount(g) { return g.control === 'foot' && !(g.job.drift && g.job.drift.kind === 'leaves') && Math.hypot(g.walker.x - g.mower.x, g.walker.z - g.mower.z) < 1.8; },
  dismount(g) {
    const m = g.mower, s = -1;   // step off to the mower's left
    g.walker.place(m.x + m.fz * 0.9 * s * -1, m.z - m.fx * 0.9 * s * -1, m.a); g.control = 'foot'; g.emit('dismount');
  },
  mount(g) { g.control = 'mower'; g.emit('mount'); },
  // fuel is limited: cans you brought, then (gently) the client's own can for a fee
  canRefuel(g) { return g.modeName === 'mow' && g.job.phase === 'play' && g.mower.petrol !== false && g.mower.fuel < 0.95 && g.inv.cans > 0; },
  canBorrow(g) { return g.modeName === 'mow' && g.job.phase === 'play' && g.mower.fuel <= 0 && (g.inv.cans <= 0 || g.mower.petrol === false); },
  // petrol: the client's can (then the pouring minigame); electric: the client's socket, charged at once
  borrow(g) {
    g.job.borrowed++; g.emit('borrow');
    if (g.mower.petrol === false) { g.mower.fuel = 0.7; return false; }
    g.inv.cans++; return true;
  },
  // nitro is for a petrol ride-on: a walk-behind goes at walking pace, an electric one has no engine to boost
  canNitro(g) { const m = g.mower; return g.inv.nitro > 0 && g.control === 'mower' && m.fuel > 0 && m.petrol !== false && m.kind !== 'push' && g.job.phase === 'play'; },
  nitro(g) {
    if (!this.canNitro(g) || g.job.turbo > 0) return false;
    g.inv.nitro--; g.job.turbo = 6; g.emit('turbo'); return true;
  },
  exit() { },
};
B.CLIP_COLORS = [[0.443, 0.525, 0.29], [0.573, 0.588, 0.353], [0.322, 0.42, 0.247], [0.647, 0.541, 0.353]];
B.SPARKLE_COLOR = [0.95, 0.86, 0.55];
