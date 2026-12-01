// core/economy.js — the gardener's household: every day costs something (food for
// the gardener and the cat), the rent is due at the end of each month.
// Small, regular and predictable (no surprise bills). Pure data in, pure data out.
// Rust: `fn bill(&Game) -> Bill`.
B.economy = {
  TAKEOUT: 9,       // supper delivered, every day, while there is no fridge
  FOOD: 5,          // groceries cooked at home once the fridge is bought
  CAT_FOOD: 2,      // the cat in the garage, every day
  CAN: 4,           // refilling the petrol can for tomorrow
  RENT: 120,        // the home, paid on the last day of each month
  // extras the player can tick on the shopping list next to the receipt
  EXTRAS: [{ id: 'treat', price: 5, inv: 'treats' }, { id: 'extraCan', price: 8, inv: 'cans' }, { id: 'nitro', price: 20, inv: 'nitro' }],
  // the receipt for the day that is ending; earned = what today's jobs paid
  bill(g, ticked = []) {
    const lines = [{ id: 'earned', v: g.cal.today }];
    lines.push(g.owned && g.owned.includes('fridge') ? { id: 'food', v: -this.FOOD } : { id: 'takeout', v: -this.TAKEOUT }, { id: 'catFood', v: -this.CAT_FOOD });
    const cans = Math.max(0, 1 - g.inv.cans);
    if (cans) lines.push({ id: 'fuelCan', v: -this.CAN * cans });
    const dt = g.cal.date;
    if (dt.dom === B.MONTH_DAYS[dt.month]) lines.push({ id: 'rent', v: -this.RENT });
    const extra = this.EXTRAS.filter(e => ticked.includes(e.id)).reduce((s, e) => s + e.price, 0);
    if (extra) lines.push({ id: 'extras', v: -extra });
    const day = lines.reduce((s, l) => s + l.v, 0), spent = day - g.cal.today;
    return { lines, day, spent, balance: g.cal.money + spent, cans, ticked: ticked.slice() };
  },
  // an extra can be ticked only while the wallet stays above zero
  canTick(g, bill, id) { const e = this.EXTRAS.find(x => x.id === id); return bill.ticked.includes(id) || bill.balance - e.price >= 0; },
  // pay it: money goes down, the can is full again, the ticked extras go home
  settle(g, bill) {
    g.cal.money += bill.spent; g.inv.cans += bill.cans;
    for (const e of this.EXTRAS) if (bill.ticked.includes(e.id)) g.inv[e.inv] = (g.inv[e.inv] || 0) + 1;
  },
};
