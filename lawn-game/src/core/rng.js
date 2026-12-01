// core/rng.js — deterministic Park–Miller generator. The same seed gives the
// same level on every platform (port 1:1 to Rust with u64 arithmetic).
B.Rng = class {
  constructor(seed) {
    // scramble small seeds so neighbouring seeds give unrelated sequences
    let h = (Math.floor(seed) >>> 0) ^ 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
    this.s = h % 2147483646 + 1;
    this.next(); this.next();
  }
  next() { this.s = (this.s * 16807) % 2147483647; return (this.s - 1) / 2147483646; }   // [0,1)
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }                      // inclusive
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
};
