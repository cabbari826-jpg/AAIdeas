// core/economy.js — the gardener's household: what each evening costs.
// Small, regular and predictable (no surprise bills). Pure data in, pure data out.
// Rust: `fn bill(&Game) -> Bill`.
B.economy = {
  FOOD: 6,          // the gardener's own supper, every day
  CAT_FOOD: 2,      // the cat in the garage, every day
  CAN: 4,           // refilling the petrol can for tomorrow
  RENT: 30,         // the garage, once a week
  RENT_EVERY: 7,
  // the bill for the day that is ending; earned = what today's jobs paid
  bill(g) {
    const lines = [{ id: 'earned', v: g.cal.today }];
    lines.push({ id: 'food', v: -this.FOOD }, { id: 'catFood', v: -this.CAT_FOOD });
    const cans = Math.max(0, 1 - g.inv.cans);
    if (cans) lines.push({ id: 'fuelCan', v: -this.CAN * cans });
    if ((g.cal.day + 1) % this.RENT_EVERY === 0) lines.push({ id: 'rent', v: -this.RENT });
    const day = lines.reduce((s, l) => s + l.v, 0), spent = day - g.cal.today;
    return { lines, day, spent, balance: g.cal.money + spent, cans };
  },
  // pay it: money goes down, the can is full again for the morning
  settle(g, bill) { g.cal.money += bill.spent; g.inv.cans += bill.cans; },
};
