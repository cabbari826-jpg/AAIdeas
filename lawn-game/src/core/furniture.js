// core/furniture.js — what can stand in the gardener's home, where, and what it costs.
// Starter things come with the house; the rest is bought with money from jobs.
// Each item has a fixed place (a slot) in the room; looks/variants come later.
// Rust: `struct Item { id, price, slot: Rect, starter, needs }`.
// slot: centre x/z, size w (along x) by d (along z), in metres; rot: 0 faces +z (the camera)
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
B.furniture = {
  item(id) { return B.FURNITURE.find(f => f.id === id); },
  starter() { return B.FURNITURE.filter(f => f.starter).map(f => f.id); },
  // can be bought now: not owned, and whatever it needs is already there
  forSale(owned) { return B.FURNITURE.filter(f => !owned.includes(f.id) && (!f.needs || owned.includes(f.needs))); },
  rect(f) { return { x0: f.x - f.w / 2, z0: f.z - f.d / 2, x1: f.x + f.w / 2, z1: f.z + f.d / 2 }; },
  buy(g, id) {
    const f = this.item(id);
    if (!f || g.owned.includes(id) || g.cal.money < f.price) return false;
    g.cal.money -= f.price; g.owned.push(id); g.emit('bought', id); return true;
  },
};
