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
      const c = B.contract.make(L, grass, clock);
      out.push({ seed, base: c.base, deadlineId: c.deadlineId, rush: c.rush, tight: c.tight, area: c.area, size: c.area < 230 ? 'small' : c.area < 330 ? 'medium' : 'large',
        tall: L.growth.patches.some(p => p.h > 1.3), lawn: L.lawn, beds: L.beds, trees: L.trees.filter(t => t.inLawn),
        patches: L.growth.patches, style: L.growth.style, tool: L.kind === 'leaves' ? 'own' : L.kind === 'snow' && B.mowers.tool(seed) === 'clientPush' ? 'clientRide' : B.mowers.tool(seed), pool: !!L.pool, kind: L.kind });
    }
    // the fourth card: a big estate for trusted gardeners only (locked below 4.3 stars)
    { const seed = 1000 + day * 7 + 3, L = B.levelgen.generate(seed, { season, size: 'large' }), grass = new B.GrassField(L, 0.25);
      const c = B.contract.make(L, grass, new B.DayClock(season, sunFrac));
      out.push({ seed, base: Math.round(c.base * B.reputation.PREMIUM), deadlineId: c.deadlineId, rush: c.rush, tight: c.tight, area: c.area, size: 'large', premium: true,
        tall: L.growth.patches.some(p => p.h > 1.3), lawn: L.lawn, beds: L.beds, trees: L.trees.filter(t => t.inLawn), patches: L.growth.patches, style: L.growth.style, tool: 'own', pool: !!L.pool, kind: L.kind }); }
    return out;
  },
};
