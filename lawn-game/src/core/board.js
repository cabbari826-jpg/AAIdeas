// core/board.js — the morning job board: a few yards to choose from, or none.
// Offers are fixed per calendar day (same day, same offers, also after a reload).
// Rust: `fn offers(day, season, sun) -> Vec<Offer>`.
B.board = {
  COUNT: 3,
  STARRY_DAY: 128,   // 7 July (day 0 is 1 March)
  PITCH_DAY: 4,
  // Offer { seed, size: 'small'|'medium'|'large', base, deadlineId, tall, beds, lawn:{hx,hz}, patches, bedsList }
  // one offer from a generated site (also used for regular clients, core/clients.js)
  card(seed, gen, sunFrac) {
    const season = gen.season, L = B.levelgen.generate(seed, gen), grass = new B.GrassField(L, 0.25);
    const c = B.contract.make(L, grass, new B.DayClock(season, sunFrac));
    return { seed, base: c.base, deadlineId: c.deadlineId, rush: c.rush, tight: c.tight, area: c.area, size: c.area < 230 ? 'small' : c.area < 330 ? 'medium' : 'large',
      tall: L.growth.patches.some(p => p.h > 1.3), lawn: L.lawn, beds: L.beds, trees: L.trees.filter(t => t.inLawn),
      patches: L.growth.patches, style: L.growth.style, tool: L.kind === 'leaves' || L.pattern ? 'own' : L.kind === 'snow' && B.mowers.tool(seed) === 'clientPush' ? 'clientRide' : B.mowers.tool(seed), pool: !!L.pool, water: L.water, waterPay: c.water, kind: L.kind, time: L.time, starry: L.starry, pitch: !!L.pitch, pattern: L.pattern ? L.pattern.kind : null, pat: L.pattern, weather: gen.weather };
  },
  offers(day, season, sunFrac) {
    const out = [];
    for (let i = 0; i < this.COUNT; i++) {
      const seed = 1000 + day * 7 + i;
      // every third day (not in winter) the last card is a night job; one July night a year is the Starry Night
      const night = i === 2 && season !== 'winter' && day % 3 === 2, starry = i === 2 && day % 365 === B.board.STARRY_DAY;
      // every two weeks (not in winter) the town's football club wants its pitch striped for the weekend match
      const pitch = i === 0 && season !== 'winter' && day % 14 === B.board.PITCH_DAY;
      out.push(this.card(seed, { season, time: night || starry ? 'night' : 'day', starry, pitch, weather: B.weather.today(day, season).kind }, sunFrac));
    }
    // the fourth card: a big estate for trusted gardeners only (locked below 4.3 stars)
    { const seed = 1000 + day * 7 + 3, L = B.levelgen.generate(seed, { season, size: 'large' }), grass = new B.GrassField(L, 0.25);
      const c = B.contract.make(L, grass, new B.DayClock(season, sunFrac));
      out.push({ seed, base: Math.round(c.base * B.reputation.PREMIUM), deadlineId: c.deadlineId, rush: c.rush, tight: c.tight, area: c.area, size: 'large', premium: true, water: L.water, waterPay: c.water,
        tall: L.growth.patches.some(p => p.h > 1.3), lawn: L.lawn, beds: L.beds, trees: L.trees.filter(t => t.inLawn), patches: L.growth.patches, style: L.growth.style, tool: 'own', pool: !!L.pool, kind: L.kind, pattern: L.pattern ? L.pattern.kind : null, pat: L.pattern }); }
    return out;
  },
};
