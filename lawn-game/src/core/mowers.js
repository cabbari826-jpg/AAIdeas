// core/mowers.js — the machines: what kinds exist, which one the gardener uses today,
// how they wear, get dirty, are rented, bought, sold and tuned (DESIGN 8b).
// The gardener has one machine of their own at a time (g.gear); until they buy one it is
// a rented garden tractor with a daily fee. Some clients hand over their own mower for the
// job instead: damage to a mower that is not yours is fined and lowers the rating.
// Rust: `struct Spec`, `struct Gear { id, rented, cond, dirt, paint, sticker, spoiler, engine }`.
B.MOWERS = [
  { id: 'push',     kind: 'push', petrol: true,  price: 70,  maxSpeed: 1.45, cutRadius: 0.42, turnRate: 6, radius: 0.42, burn: 0.55, heat: 1.25 },
  { id: 'electric', kind: 'push', petrol: false, price: 140, maxSpeed: 1.45, cutRadius: 0.44, turnRate: 6, radius: 0.42, burn: 0.8,  heat: 0.9 },
  { id: 'starter',  kind: 'ride', petrol: true,  price: 260, maxSpeed: 2.4,  cutRadius: 0.62, turnRate: 5, radius: 0.62, burn: 1,    heat: 1 },
  { id: 'deluxe',   kind: 'ride', petrol: true,  price: 480, maxSpeed: 2.8,  cutRadius: 0.72, turnRate: 5, radius: 0.66, burn: 1.1,  heat: 0.8 },
];
// paint jobs: multi-colour palettes [body, highlight, shadow]
B.PAINTS = [
  [[0.6, 0.27, 0.22], [0.74, 0.36, 0.27], [0.44, 0.18, 0.16]],    // tomato red
  [[0.3, 0.46, 0.34], [0.42, 0.58, 0.4], [0.2, 0.32, 0.24]],      // garden green
  [[0.27, 0.38, 0.6], [0.4, 0.52, 0.72], [0.18, 0.25, 0.42]],     // cornflower blue
  [[0.86, 0.66, 0.26], [0.95, 0.8, 0.42], [0.62, 0.44, 0.16]],    // mustard
  [[0.88, 0.86, 0.8], [0.97, 0.95, 0.9], [0.62, 0.6, 0.56]],      // cream
];
B.mowers = {
  RENT: 12,          // the hire shop's daily fee for a garden tractor
  ELECTRIC: 3,       // charging the electric mower overnight
  PARTS: { sticker: 15, spoiler: 40, engine: [90, 180] },
  spec(id) { return B.MOWERS.find(s => s.id === id) || B.MOWERS[2]; },
  rental() { return { id: 'starter', rented: true, cond: 1, sharp: 1, dirt: 0, paint: 0, sticker: 0, spoiler: 0, engine: 0, bought: {} }; },
  fresh(id, cond = 1) { return { id, rented: false, cond, sharp: 1, dirt: 0, paint: 0, sticker: 0, spoiler: 0, engine: 0, bought: {} }; },
  rentPrice(g) { return (g.rep || 0) >= 4.5 ? Math.round(this.RENT * 0.9) : this.RENT; },   // good name: 10% off
  // what the own machine fetches second-hand
  value(gear) { return gear.rented ? 0 : Math.max(5, Math.round(this.spec(gear.id).price * (0.25 + 0.5 * gear.cond) - gear.dirt * 10)); },
  // which mower the client expects you to use, fixed per job seed
  tool(seed) { const r = new B.Rng(seed * 17 + 3).next(); return r < 0.25 ? 'clientPush' : r < 0.42 ? 'clientRide' : 'own'; },
  // set a Mower's numbers from what is used: { id, cond, engine, look }
  apply(m, use) {
    const s = this.spec(use.id), e = use.engine || 0;
    m.model = s.id; m.kind = s.kind; m.petrol = s.petrol; m.burn = s.burn; m.heatK = s.heat * (1 - 0.15 * e);
    m.baseSpeed = s.maxSpeed * (1 + 0.08 * e); m.baseCut = s.cutRadius; m.baseHeat = m.heatK; m.turnRate = s.turnRate; m.radius = s.radius;
    m.look = use.look || { paint: 0, sticker: 0, spoiler: 0, dirt: 0 };
    this.condition(m, use.cond == null ? 1 : use.cond);
    this.blade(m, use.sharp == null ? 1 : use.sharp);
  },
  // a dull blade tears instead of cutting: a narrower clean cut (uncut strips between passes)
  // and harder work for the engine
  blade(m, s) { m.sharp = s; m.cutRadius = m.baseCut * (0.72 + 0.28 * s); m.heatK = m.baseHeat * (1 + 0.3 * (1 - s)); },
  // how much lawn it takes per second against the same machine new and sharp: cut width x top speed
  eff(m) { return m.baseCut ? B.math.clamp((m.cutRadius / m.baseCut) * (m.maxSpeed / m.baseSpeed), 0, 1) : 1; },
  // a worn machine is slower: 75% of its speed at zero condition
  condition(m, c) { m.cond = c; m.maxSpeed = m.baseSpeed * (0.75 + 0.25 * c); },
  lookOf(gear) { return { paint: gear.paint, sticker: gear.sticker, spoiler: gear.spoiler, dirt: gear.dirt }; },
  // today's machine for a job: the gardener's own (or rented), or the client's
  forJob(g, seed, tool) {
    const r = new B.Rng(seed * 29 + 11);
    if (tool === 'clientPush' || tool === 'clientRide') {
      const id = tool === 'clientPush' ? 'push' : (r.next() < 0.7 ? 'starter' : 'deluxe');
      const u = { tool, own: false, id, cond: 0.6 + 0.35 * r.next(), engine: 0, look: { paint: (r.next() * B.PAINTS.length) | 0, sticker: 0, spoiler: 0, dirt: 0.2 + 0.3 * r.next() } };
      u.sharp = 0.6 + 0.4 * r.next(); return u;
    }
    const G = g.gear;
    return { tool: 'own', own: !G.rented, rented: G.rented, id: G.id, cond: G.cond, sharp: G.rented ? 1 : G.sharp, engine: G.engine, look: this.lookOf(G) };
  },
  // a walk-behind mower: the gardener walks at the handle
  behind(g) { const m = g.mower, w = g.walker; if (m.kind !== 'push' || g.control !== 'mower' || !w) return; w.x = m.x - m.fx * 0.95; w.z = m.z - m.fz * 0.95; w.a = m.a; w.v = Math.abs(m.v) / m.maxSpeed * w.speed; },
  // wear during a job: thick grass, stalls, knocks at speed
  wear(m, dt, band, knock) {
    let c = m.cond - dt * [0, 0.0012, 0.005][band] - (knock ? 0.02 : 0);
    this.condition(m, Math.max(0, c));
    if (m.baseCut && (dt > 0 || knock)) this.blade(m, Math.max(0, m.sharp - dt * [0.0008, 0.002, 0.005][band] - (knock ? 0.03 : 0)));
  },
  // repairs at home (core/repair.js): an engine overhaul brings the machine back to 90% at
  // most (never like new) and the parts cost a share of its price; the whetstone is free
  REPAIR_MAX: 0.9,
  partsCost(g) { const G = g.gear; return G.rented || G.cond >= this.REPAIR_MAX - 0.01 ? 0 : Math.max(4, Math.round(this.spec(G.id).price * 0.2 * (this.REPAIR_MAX - G.cond))); },
  // the market: used machines listed today (fixed per day), and the shop's new ones
  listings(g) {
    const r = new B.Rng(g.cal.day * 31 + 7), out = B.MOWERS.map(s => ({ id: s.id, cond: 1, price: s.price, used: false }));
    for (let i = 0; i < 2; i++) {
      const s = B.MOWERS[(r.next() * B.MOWERS.length) | 0], cond = 0.45 + 0.4 * r.next();
      out.push({ id: s.id, cond, price: Math.round(s.price * (0.3 + 0.5 * cond)), used: true });
    }
    return out;
  },
  // buying trades in the machine you own (if any); the rental simply goes back
  cost(g, l) { return B.sale.price(g, l.price) - this.value(g.gear); },
  buy(g, l) {
    const c = this.cost(g, l); if (g.cal.money < c) return false;
    g.cal.money -= c; g.gear = this.fresh(l.id, l.cond); g.gear.dirt = l.used ? 0.35 : 0; g.emit('mowerBought', l.id); return true;
  },
  sell(g) { if (g.gear.rented) return false; g.cal.money += this.value(g.gear); g.gear = this.rental(); g.emit('mowerSold'); return true; },
  // tuning in the garage: paint and stickers cycle (stickers bought once), spoiler on/off
  // (bought once), engine upgrades in two steps
  tune(g, what) {
    const G = g.gear, P = this.PARTS; if (G.rented) return false;
    const pay = n => { n = B.sale.price(g, n); if (g.cal.money < n) return false; g.cal.money -= n; return true; };
    if (what === 'paint') G.paint = (G.paint + 1) % B.PAINTS.length;
    else if (what === 'sticker') { if (!G.bought.sticker) { if (!pay(P.sticker)) return false; G.bought.sticker = true; } G.sticker = (G.sticker + 1) % 4; }
    else if (what === 'spoiler') { if (!G.bought.spoiler) { if (!pay(P.spoiler)) return false; G.bought.spoiler = true; } G.spoiler = G.spoiler ? 0 : 1; }
    else if (what === 'engine') { if (G.engine >= 2 || !pay(P.engine[G.engine])) return false; G.engine++; }
    else return false;
    g.emit('tuned', what); return true;
  },
  // what the next tap on a tuning row costs (0 = free)
  price(g, what) {
    const G = g.gear, P = this.PARTS;
    return B.sale.price(g, what === 'sticker' ? (G.bought.sticker ? 0 : P.sticker) : what === 'spoiler' ? (G.bought.spoiler ? 0 : P.spoiler) : what === 'engine' ? (G.engine >= 2 ? -1 : P.engine[G.engine]) : 0);
  },
};
