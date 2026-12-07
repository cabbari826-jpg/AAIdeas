// core/furniture.js — what can stand in the gardener's home, where, and what it costs.
// Starter things come with the house; the rest is bought with money from jobs.
// Each item has a fixed place (a slot) in the room; some come in several colourings,
// changed for free at the item itself (B.STYLES; g.style holds the chosen index).
// Rust: `struct Item { id, price, slot: Rect, starter, needs }`.
// slot: centre x/z, size w (along x) by d (along z), in metres, as placed in the starting garage;
// the other homes put each item in their own place (B.HOMES[i].room.place, may turn it)
B.FURNITURE = [
  { id: 'bed',       price: 0,   starter: true, x: -3.85, z: -2.25, w: 1.6, d: 2.3 },
  { id: 'kitchen',   price: 0,   starter: true, x: -0.9,  z: -3.05, w: 2.2, d: 0.7 },
  { id: 'table',     price: 0,   starter: true, x: -0.5,  z: -0.9,  w: 1.3, d: 0.9 },
  { id: 'bowl',      price: 0,   starter: true, x: 1.55,  z: -2.75, w: 0.3, d: 0.3, low: true },
  { id: 'stove',     price: 0,   starter: true, x: -4.5,  z: -0.35, w: 0.8, d: 0.8 },
  { id: 'catBed',    price: 0,   starter: true, x: -3.75, z: -0.2,  w: 0.6, d: 0.6, low: true },
  { id: 'fridge',    price: 90,  x: 0.75,  z: -3.0,  w: 0.8, d: 0.75 },   // until then supper is delivered
  { id: 'rug',       price: 20,  x: -2.6, z: 1.2,  w: 2.6, d: 1.8, low: true },
  { id: 'ball',      price: 10,  x: -1.7, z: 1.6,  w: 0.2, d: 0.2, low: true, cat: true },
  { id: 'fancyBowl', price: 15,  x: 1.55, z: -2.3, w: 0.34, d: 0.34, low: true, cat: true },
  { id: 'lamp',      price: 25,  x: -0.8, z: 2.6, w: 0.4, d: 0.4 },
  { id: 'tv',        price: 70,  x: -4.55, z: 1.2, w: 0.5, d: 1.5 },
  { id: 'console',   price: 120, x: -4.55, z: 2.3, w: 0.45, d: 0.5, needs: 'tv' },
  { id: 'sofa',      price: 80,  x: -1.7, z: 1.2, w: 0.85, d: 2.0 },
  { id: 'scratcher', price: 45,  x: 1.9,  z: 1.9, w: 0.6, d: 0.6, cat: true },
  { id: 'pc',        price: 150, x: 0.9,  z: 0.9, w: 1.2, d: 0.6 },
];
// colourings: each variant is a small palette [main, accent, (third)] read by the mesh builder
B.STYLES = {
  bed:  [[[0.42, 0.55, 0.7], [0.98, 0.96, 0.9]], [[0.78, 0.42, 0.32], [0.96, 0.88, 0.72]], [[0.5, 0.64, 0.46], [0.94, 0.92, 0.8]], [[0.86, 0.68, 0.32], [0.62, 0.42, 0.5]]],
  sofa: [[[0.36, 0.5, 0.42], [0.42, 0.58, 0.48]], [[0.72, 0.52, 0.3], [0.8, 0.62, 0.38]], [[0.5, 0.36, 0.5], [0.6, 0.44, 0.58]], [[0.4, 0.48, 0.6], [0.86, 0.7, 0.42]]],
  rug:  [[[0.66, 0.3, 0.26], [0.86, 0.66, 0.36], [0.4, 0.5, 0.62]], [[0.36, 0.48, 0.38], [0.9, 0.84, 0.66], [0.72, 0.42, 0.3]], [[0.32, 0.38, 0.56], [0.82, 0.72, 0.5], [0.66, 0.36, 0.42]], [[0.6, 0.5, 0.36], [0.94, 0.9, 0.8], [0.46, 0.6, 0.66]]],
  bowl: [[[0.6, 0.6, 0.62], [0.6, 0.42, 0.28]], [[0.78, 0.34, 0.3], [0.96, 0.86, 0.6]], [[0.36, 0.52, 0.72], [0.98, 0.94, 0.86]], [[0.88, 0.72, 0.32], [0.5, 0.36, 0.3]]],
};
B.furniture = {
  // which home's plan the slots come from (core/homes.js); set when a home is built
  tier: 0,
  useHome(tier) { this.tier = tier || 0; this.cache = null; },
  // an item where it stands in the current home: x, z, the footprint w by d as placed,
  // and for the mesh its own size w0 by d0 and quarter turns r
  item(id) {
    if (!this.cache) this.cache = {};
    if (this.cache[id]) return this.cache[id];
    const f = B.FURNITURE.find(q => q.id === id); if (!f) return f;
    const p = (B.HOMES[this.tier] && B.HOMES[this.tier].room.place[id]) || [f.x, f.z, 0], r = p[2] & 3;
    return (this.cache[id] = Object.assign({}, f, { x: p[0], z: p[1], r, w0: f.w, d0: f.d, w: r % 2 ? f.d : f.w, d: r % 2 ? f.w : f.d }));
  },
  starter() { return B.FURNITURE.filter(f => f.starter).map(f => f.id); },
  // can be bought now: not owned, and whatever it needs is already there
  forSale(owned) { return B.FURNITURE.filter(f => !owned.includes(f.id) && (!f.needs || owned.includes(f.needs))).map(f => this.item(f.id)); },
  // the chosen colouring of an item, and the next one round
  style(g, id) { return (g.style && g.style[id]) || 0; },
  restyle(g, id) {
    const n = B.STYLES[id] ? B.STYLES[id].length : 0;
    if (!n || !g.owned.includes(id)) return false;
    g.style[id] = (this.style(g, id) + 1) % n; g.emit('restyled', id); return true;
  },
  rect(f) { return { x0: f.x - f.w / 2, z0: f.z - f.d / 2, x1: f.x + f.w / 2, z1: f.z + f.d / 2 }; },
  buy(g, id) {
    const f = this.item(id);
    const p = f ? B.sale.price(g, f.price) : 0;
    if (!f || g.owned.includes(id) || g.cal.money < p) return false;
    g.cal.money -= p; g.owned.push(id); g.emit('bought', id); return true;
  },
};
