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
  step(dt) {
    if (this.is('calendar')) this.overlay.t += dt;
    const g = this.g, J = g.job;   // the City job is done: Walter is at the fence (core/meeting.js)
    if (!this.overlay && J && J.phase === 'done' && !J.replay && J.doneT > 1.2 && B.meeting.pending(g)) { const c = B.meeting.begin(g); if (c) this.show(c, () => B.meeting.end(g)); }
  }
  newGame() {
    const g = this.g; g.cal = new B.Calendar(); g.cal.money = 50; g.inv = { cans: 1, nitro: 1, treats: 0, catFood: 5 }; g.bowl = 'empty'; g.monthEarned = 0; g.taken = []; g.owned = B.furniture.starter(); g.gear = B.mowers.rental(); g.rep = B.reputation.START; g.style = {}; g.home = 0;
    // the story (core/story.js): you arrive in the yard in the morning, by the uncle's sign
    g.story = B.story.fresh(g.cal.day); g.clients = {}; g.districts = null; g.garden = []; g.album = []; g.helperS = null; g.energy = 1; g.tired = 0; g.rest = false; g.slept = 0; g.pitchRestored = false; g.mowerIn = 'home';
    g.goYard({ walker: [-2.6, 0.8, Math.PI] }); g.day.frac = 0.06;
    this.show(B.story.intro(), () => this.openBoard('morning'));
  }
  // story cards one after another (intro, the uncle's words, letters), then what comes next
  show(cards, then) { if (!cards || !cards.length) { if (then) then(); return; } this.cards = cards.slice(); this.after = then || null; this.overlay = { kind: 'story', card: this.cards.shift() }; }
  storyNext() {
    if (!this.is('story')) return false;
    if (this.cards && this.cards.length) { this.overlay = { kind: 'story', card: this.cards.shift() }; return true; }
    const f = this.after; this.overlay = null; this.after = null; if (f) f(); return true;
  }
  talkUncle() { if (B.story.uncleHere(this.g)) this.show(B.story.chat(this.g)); }
  openBoard(board) { this.overlay = { kind: 'board', board, offers: this.g.offers() }; }
  take(i) { const o = this.is('board') && this.overlay.offers[i]; if (!o || o.locked) return false; this.overlay = null; this.g.startJob(o); return true; }
  // the town map from the board, and back
  openMap() { if (!this.is('board')) return false; this.prev = this.overlay; this.overlay = { kind: 'map' }; return true; }
  closeMap() { if (!this.is('map')) return false; this.overlay = this.prev; this.prev = null; return true; }
  stayHome() { if (this.is('board')) this.overlay = null; }
  // the uncle's word on the day
  goHome() { const stars = this.g.job && this.g.job.stars, J = this.g.job, cl = J && J.phase === 'done' && this.g.opts && this.g.opts.offer && this.g.opts.offer.client, note = cl ? B.clients.visited(this.g, cl) : null; this.overlay = null; this.g.goHome(); const c = B.story.evening(this.g, stars);
    if (this.g.kitten && !this.g.kitten.name) c.unshift({ type: 'name' });
    if (note) c.unshift(note);
    const fin = J && J.phase === 'done' && B.districts.finale(this.g, this.g.opts && this.g.opts.offer); if (fin) c.push(...fin);   // the kitten came home: what to call it
    this.show(c); }
  nameKit(i) { if (!this.is('story') || this.overlay.card.type !== 'name' || !B.story.nameKit(this.g, i)) return false; this.storyNext(); return true; }
  // the classifieds at home: new and used mowers, selling your own
  openMarket(tab = 'mowers') { this.overlay = { kind: 'market', tab, list: B.mowers.listings(this.g) }; }
  // the photo album (core/album.js): pages at home, a replay from a page, a page kept from the result card
  openAlbum() { if (this.overlay) return false; this.overlay = { kind: 'album', page: 0 }; return true; }
  albumPage(d, per = 4) { if (!this.is('album')) return; const n = Math.max(1, Math.ceil((this.g.album || []).length / per)); this.overlay.page = Math.max(0, Math.min(n - 1, this.overlay.page + d)); }
  closeAlbum() { if (this.is('album')) this.overlay = null; }
  playAlbum(i) { const e = this.is('album') && (this.g.album || [])[i]; if (!e) return false; this.overlay = null; this.g.replay(e); return true; }
  buyGarden(id) { return this.is('market') && B.garden.buy(this.g, id); }   // it appears in the yard the next time you go out
  marketTab(tab) { if (this.is('market')) this.overlay.tab = tab; }
  // the property page of the same newspaper: move to a nicer (or cheaper) home
  pickHome(i) { if (this.is('market')) this.overlay.pick = i; }   // the newspaper's homes page: which advert is looked at
  moveHome(i) { if (!this.is('market') || !B.homes.move(this.g, i)) return false; this.g.goHome(this.g.day.frac); this.overlay = { kind: 'market', tab: 'homes', list: this.overlay.list }; return true; }
  buyMower(i) { const l = this.is('market') && this.overlay.list[i]; if (!l || !B.mowers.buy(this.g, l)) return false; this.overlay.list.splice(i, 1); this.g.goHome(this.g.day.frac); return true; }
  sellMower() { if (!this.is('market') || !B.mowers.sell(this.g)) return false; this.g.goHome(this.g.day.frac); return true; }
  closeMarket() { if (this.is('market')) this.overlay = null; }
  endDay() { const g = this.g; this.overlay = { kind: 'bill', bill: g.endDay(), day: g.cal.day, season: g.cal.season }; }
  billSheet(list) { if (this.is('bill')) this.overlay.sheet = list ? 'list' : null; }   // a narrow screen shows the receipt and the list one at a time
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
  startDay() { if (!this.canStartDay) return false; this.overlay = null; B.story.overnight(this.g); this.g.nextMorning(); const mc = B.story.morning(this.g), on = B.overtime.note(this.g); if (on) mc.unshift(on); const dn = B.districts.unlock(this.g); if (dn) mc.push(dn); const hn = B.helper.unlock(this.g); if (hn) mc.push(hn); this.show(mc, () => this.openBoard('morning')); return true; }
};
