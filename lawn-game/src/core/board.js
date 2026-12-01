// core/board.js — the morning job board: a few yards to choose from, or none.
// Offers are fixed per calendar day (same day, same offers, also after a reload).
// Rust: `fn offers(day, season, sun) -> Vec<Offer>`.
B.board = {
  COUNT: 3,
  // Offer { seed, size: 'small'|'medium'|'large', base, deadlineId, tall, beds, lawn:{hx,hz}, patches, bedsList }
  offers(day, season, sunFrac) {
    const out = [];
    for (let i = 0; i < this.COUNT; i++) {
      const seed = 1000 + day * 7 + i;
      const L = B.levelgen.generate(seed, { season }), grass = new B.GrassField(L, 0.25);
      const clock = new B.DayClock(season, sunFrac);
      const c = B.contract.make(L, grass, clock), area = L.lawn.hx * L.lawn.hz * 4;
      out.push({ seed, base: c.base, deadlineId: c.deadlineId, size: area < 280 ? 'small' : area < 340 ? 'medium' : 'large',
        tall: L.growth.patches.some(p => p.h > 1.3), lawn: L.lawn, beds: L.beds, trees: L.trees.filter(t => t.inLawn),
        patches: L.growth.patches, style: L.growth.style });
    }
    return out;
  },
};
