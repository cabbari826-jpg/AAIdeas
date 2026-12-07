// core/economy.js — the gardener's household: every day costs something (food for
// the gardener and the cat), the rent is due at the end of each month.
// Small, regular and predictable (no surprise bills). Pure data in, pure data out.
// Rust: `fn bill(&Game) -> Bill`.
// Sale day (user idea, 2026-12-07): one day a week the shops take 10% off supplies and
// things (furniture, mowers, tuning parts, the shopping-list extras), but only for a gardener
// who stays home that day: taking any job from the board forfeits it.
B.sale = {
  EVERY: 7, ON: 6, RATE: 0.9,
  isDay(day) { return day % this.EVERY === this.ON; },
  active(g) { return this.isDay(g.cal.day) && !(g.taken && g.taken.length); },
  cut(p) { return Math.round(p * this.RATE); },
  price(g, p) { return p > 0 && this.active(g) ? this.cut(p) : p; },
};
B.economy = {
  TAKEOUT: 9,       // supper delivered, every day, while there is no fridge
  FOOD: 5,          // groceries cooked at home once the fridge is bought
  TAX: 0.1,         // a tenth of the month's earnings, on the last day of the month
  CAN: 4,           // refilling the petrol can for tomorrow
  RENT: 120,        // the home, paid on the last day of each month
  // extras the player can tick on the shopping list next to the receipt
  EXTRAS: [{ id: 'catFood', price: 12, inv: 'catFood', n: 7 }, { id: 'treat', price: 5, inv: 'treats' }, { id: 'extraCan', price: 8, inv: 'cans' }, { id: 'nitro', price: 20, inv: 'nitro' }, { id: 'roller', price: 45, inv: 'roller', once: true },
    { id: 'tea', price: 3, inv: 'tea', seasons: ['autumn', 'winter'] }, { id: 'energy', price: 5, inv: 'energy' }, { id: 'deck', price: 60, inv: 'deck', once: true, needs: 'deluxe' }],   // the thermos for snow jobs, a can for night jobs (core/story.js B.comfort)
  // what the list offers tonight: a tool bought once (the striping roller) drops off it
  extras(inv, season, gear) { return this.EXTRAS.filter(e => (!e.once || !(inv || {})[e.inv]) && (!e.seasons || !season || e.seasons.includes(season)) && (!e.needs || gear && gear.id === e.needs && !gear.rented)); },   // the wide deck only for your own deluxe
  // the receipt for the day that is ending; earned = what today's jobs paid
  bill(g, ticked = []) {
    const lines = [{ id: 'earned', v: g.cal.today }];
    lines.push(B.story.uncleHere(g) ? { id: 'uncleFood', v: 0 } : g.owned && g.owned.includes('fridge') ? { id: 'food', v: -this.FOOD } : { id: 'takeout', v: -this.TAKEOUT });   // the uncle's week: he cooks
    const cans = Math.max(0, 1 - g.inv.cans);
    if (cans) lines.push({ id: 'fuelCan', v: -this.CAN * cans });
    const dt = g.cal.date;
    const monthEnd = dt.dom === B.MONTH_DAYS[dt.month];
    if (monthEnd) lines.push({ id: 'rent', v: -B.homes.rent(g) });
    const tax = monthEnd ? Math.round(this.TAX * (g.monthEarned || 0)) : 0;
    if (tax) lines.push({ id: 'tax', v: -tax });
    if (g.gear && g.gear.rented) lines.push({ id: 'mowerRent', v: -B.mowers.rentPrice(g) });   // the hire shop's tractor
    else if (g.gear && g.gear.id === 'electric') lines.push({ id: 'power', v: -B.mowers.ELECTRIC });   // charging overnight
    const hp = B.helper.bill(g); if (hp) lines.push(hp);   // Sam's lawn: your share (core/helper.js)
    const extra = this.EXTRAS.filter(e => ticked.includes(e.id)).reduce((s, e) => s + B.sale.price(g, e.price), 0);
    if (extra) lines.push({ id: 'extras', v: -extra });
    const day = lines.reduce((s, l) => s + l.v, 0), spent = day - g.cal.today;
    return { lines, day, spent, balance: g.cal.money + spent, cans, ticked: ticked.slice(), monthEnd };
  },
  // an extra can be ticked only while the wallet stays above zero
  canTick(g, bill, id) { const e = this.EXTRAS.find(x => x.id === id); return bill.ticked.includes(id) || bill.balance - B.sale.price(g, e.price) >= 0; },
  // pay it: money goes down, the can is full again, the ticked extras go home
  settle(g, bill) {
    g.cal.money += bill.spent; g.inv.cans += bill.cans;
    for (const e of this.EXTRAS) if (bill.ticked.includes(e.id)) g.inv[e.inv] = e.once ? 1 : (g.inv[e.inv] || 0) + (e.n || 1);
    if (bill.monthEnd) g.monthEarned = 0;
  },
};
