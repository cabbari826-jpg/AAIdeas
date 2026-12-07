// core/dayflow.js — the order of a day, as a small state machine on top of the modes:
//   morning board -> job -> (another job from the board) -> home (garage) ->
//   calendar on the wall -> evening bill -> torn calendar page -> next morning board.
// The platform only forwards taps; screens read `overlay`. Rust: `enum Overlay`.
//   overlay: null
//          | {kind: 'board', board: 'morning'|'more'|'wall', offers}
//          | {kind: 'bill', bill, day, season}
//          | {kind: 'calendar', t, from: {date, season, day}, to: {...}}
B.DayFlow = class {
  constructor(g) { this.g = g; this.overlay = null; }
  get paused() { return !!this.overlay; }
  is(kind) { return !!this.overlay && this.overlay.kind === kind; }
  step(dt) { if (this.is('calendar')) this.overlay.t += dt; }
  newGame() {
    const g = this.g; g.cal = new B.Calendar(); g.cal.money = 50; g.inv = { cans: 1, nitro: 1, treats: 0, catFood: 5 }; g.bowl = 'empty'; g.monthEarned = 0; g.taken = []; g.owned = B.furniture.starter(); g.gear = B.mowers.rental(); g.rep = B.reputation.START; g.style = {}; g.home = 0;
    g.goHome(0.06); this.openBoard('morning');
  }
  openBoard(board) { this.overlay = { kind: 'board', board, offers: this.g.offers() }; }
  take(i) { const o = this.is('board') && this.overlay.offers[i]; if (!o || o.locked) return false; this.overlay = null; this.g.startJob(o); return true; }
  stayHome() { if (this.is('board')) this.overlay = null; }
  goHome() { this.overlay = null; this.g.goHome(); }
  // the classifieds at home: new and used mowers, selling your own
  openMarket(tab = 'mowers') { this.overlay = { kind: 'market', tab, list: B.mowers.listings(this.g) }; }
  marketTab(tab) { if (this.is('market')) this.overlay.tab = tab; }
  // the property page of the same newspaper: move to a nicer (or cheaper) home
  moveHome(i) { if (!this.is('market') || !B.homes.move(this.g, i)) return false; this.g.goHome(this.g.day.frac); this.overlay = { kind: 'market', tab: 'homes', list: this.overlay.list }; return true; }
  buyMower(i) { const l = this.is('market') && this.overlay.list[i]; if (!l || !B.mowers.buy(this.g, l)) return false; this.overlay.list.splice(i, 1); this.g.goHome(this.g.day.frac); return true; }
  sellMower() { if (!this.is('market') || !B.mowers.sell(this.g)) return false; this.g.goHome(this.g.day.frac); return true; }
  closeMarket() { if (this.is('market')) this.overlay = null; }
  endDay() { const g = this.g; this.overlay = { kind: 'bill', bill: g.endDay(), day: g.cal.day, season: g.cal.season }; }
  // tick or untick an extra on the shopping list; the receipt is worked out again
  tick(id) {
    if (!this.is('bill')) return false; const o = this.overlay, b = o.bill;
    if (!B.economy.canTick(this.g, b, id)) return false;
    const t = b.ticked.includes(id) ? b.ticked.filter(x => x !== id) : b.ticked.concat([id]);
    o.bill = this.g.endDay(t); return true;
  }
  tear() {
    if (this.is('bill')) B.economy.settle(this.g, this.overlay.bill);   // paid when the page comes off
    const c = this.g.cal, n = new B.Calendar(c.day + 1);
    this.overlay = { kind: 'calendar', t: 0, from: { date: c.date, season: c.season, day: c.day }, to: { date: n.date, season: n.season, day: n.day } };
  }
  get canStartDay() { return this.is('calendar') && this.overlay.t > 1.9; }
  startDay() { if (!this.canStartDay) return false; this.overlay = null; this.g.nextMorning(); this.openBoard('morning'); return true; }
};
