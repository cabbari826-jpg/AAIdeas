// core/game.js — owns the world state and runs the active mode at a fixed step.
// Everything here is platform-free: input comes in as plain data, events go out
// as a list the platform layer drains (haptics, sounds, UI).
B.Game = class {
  constructor(seed, opts = {}) {
    this.opts = opts;
    this.time = 0; this.acc = 0; this.STEP = 1 / 60; this.events = [];
    this.rng = new B.Rng(seed * 7 + 1);
    this.mower = new B.Mower();
    // what the gardener carries between jobs (bought in the garage shop later)
    this.inv = { cans: 1, nitro: 1, treats: 0, catFood: 5 };   // catFood: servings in the bag
    this.bowl = 'empty';   // the cat's bowl today: empty -> full (you fill it) -> eaten
    this.home = 0;   // where you live: B.HOMES index (core/homes.js)
    this.monthEarned = 0;  // for the monthly tax
    this.cal = new B.Calendar(); this.cal.money = 50;   // a little to start with
    this.taken = []; this.clients = {}; this.garden = []; this.album = [];   // seeds of today's offers already done
    this.owned = B.furniture.starter();   // what stands in the home
    this.style = {};
    this.rep = B.reputation.START;        // what clients think, 1..5 stars
    this.gear = B.mowers.rental();        // the gardener's machine: rented until one is bought
    this.doors = { entry: false, garage: true }; this.mowerIn = 'home';   // home doors, where the mower is parked
    this.flow = new B.DayFlow(this);
    this.particles = new B.Particles();
    this.camera = new B.FollowCamera();
    this.load(seed);
  }
  load(seed, mode = 'mow') {
    this.seed = seed;
    this.level = mode === 'home' ? B.levelgen.home(seed, this.cal.season, this.owned, this.doors, this.style, this.home) : mode === 'yard' ? B.levelgen.yard(seed, this.cal.season, this.doors, this.home, this.garden) : B.levelgen.generate(seed, Object.assign({ season: this.cal.season, kitten: !this.kitten }, this.opts));
    if (this.level.home) this.level.home.bowl = this.bowl;
    this.obstacles = B.levelgen.obstacles(this.level);
    for (const d of this.level.decor || []) if (d.r && Math.abs(d.x) < this.level.lawn.hx && Math.abs(d.z) < this.level.lawn.hz) this.obstacles.push({ x: d.x, z: d.z, r: d.r });   // garden things block the way
    this.grass = new B.GrassField(this.level);
    this.levelVersion = (this.levelVersion || 0) + 1;   // renderer rebuilds meshes when this changes
    if (mode !== 'mow') B.mowers.apply(this.mower, { id: this.gear.id, cond: this.gear.cond, sharp: this.gear.sharp, engine: this.gear.engine, look: B.mowers.lookOf(this.gear) });   // home and yard: your own machine
    this.setMode(mode);
    const body = this.control === 'foot' ? this.walker : this.mower;
    this.camera.snap(body.x, body.z, this.level.lawn);
  }
  setMode(name) { if (this.mode) this.mode.exit(this); this.stack = []; this.mode = B.modes[name]; this.modeName = name; this.mode.enter(this); }
  // minigames (refuel, repairs) run on top of the job and return to it unchanged
  pushMode(name, arg) { this.stack.push([this.mode, this.modeName]); this.mode = B.modes[name]; this.modeName = name; this.mode.enter(this, arg); }
  popMode() { this.mode.exit(this); [this.mode, this.modeName] = this.stack.pop(); }
  // a save is plain data (cells as raw bytes); the platform decides how to store it
  // the own yard's mown cells as a bitset (1 bit per cell), so stripes survive a restart
  yardSave() {
    const Y = this.yardLawn; if (!Y) return null;
    const n = Y.cells.length / 4, bits = new Uint8Array((n + 7) >> 3);
    for (let i = 0; i < n; i++) if (Y.cells[i * 4]) bits[i >> 3] |= 1 << (i & 7);
    return { day: Y.day, n, bits };
  }
  yardLoad(y) {
    if (!y || !y.bits) return;
    const L = B.levelgen.yard(this.cal.day, this.cal.season, this.doors), G = new B.GrassField(L);
    if (G.cells.length / 4 !== y.n) return;
    for (let i = 0; i < y.n; i++) if (y.bits[i >> 3] >> (i & 7) & 1 && !G.cells[i * 4 + 2]) G.cells[i * 4] = 255;
    this.yardLawn = { day: y.day, cells: G.cells };
  }
  serialize() {
    if (this.modeName === 'home' || this.modeName === 'yard') return { v: 1, mode: 'home', doors: this.doors, yard: this.yardSave(), seed: this.seed, cells: new Uint8Array(0), inv: this.inv, cal: { day: this.cal.day, money: this.cal.money, today: this.cal.today }, sun: this.day.frac, taken: this.taken, owned: this.owned, style: this.style, rep: this.rep, gear: this.gear, bowl: this.bowl, monthEarned: this.monthEarned, home: this.home, kitten: this.kitten, story: this.story, clients: this.clients, districts: this.districts, garden: this.garden, album: this.album, helper: this.helperS, energy: this.energy, tired: this.tired || 0, rest: !!this.rest, pitchRestored: this.pitchRestored };
    const m = this.mower, w = this.walker, j = this.job;
    return { v: 1, seed: this.seed, opts: this.opts, cells: this.grass.cells.slice(), pass: this.level.pattern ? Array.from(this.grass.pass) : undefined,
      mower: { x: m.x, z: m.z, a: m.a, fuel: m.fuel, model: m.model, cond: m.cond }, inv: this.inv, cal: { day: this.cal.day, money: this.cal.money, today: this.cal.today }, taken: this.taken, owned: this.owned, style: this.style, rep: this.rep, gear: this.gear, bowl: this.bowl, monthEarned: this.monthEarned, home: this.home, kitten: this.kitten, story: this.story, clients: this.clients, districts: this.districts, garden: this.garden, album: this.album, helper: this.helperS, energy: this.energy, tired: this.tired || 0, rest: !!this.rest, pitchRestored: this.pitchRestored, doors: this.doors, yard: this.yardSave(), walker: { x: w.x, z: w.z, a: w.a },
      control: this.control, day: this.day.frac, job: { t: j.t, flowers: j.flowers, spills: j.spills, milestone: j.milestone, borrowed: j.borrowed, ot: j.ot === 'stay' ? 'stay' : null } };
  }
  restore(d) {
    if (d.cal) { this.cal.day = d.cal.day; this.cal.money = d.cal.money; this.cal.today = d.cal.today || 0; }
    if (d.inv) this.inv = d.inv; this.taken = d.taken || []; this.style = d.style || {}; this.rep = d.rep == null ? B.reputation.START : d.rep; this.gear = d.gear ? Object.assign(B.mowers.rental(), d.gear) : B.mowers.rental(); this.bowl = d.bowl || 'empty'; this.monthEarned = d.monthEarned || 0; this.home = d.home || 0; this.kitten = d.kitten || null; this.story = d.story || null; this.clients = d.clients || {}; this.districts = d.districts || null; this.garden = d.garden || []; this.album = d.album || []; this.helperS = d.helper || null; this.energy = d.energy == null ? 1 : d.energy; this.pitchRestored = !!d.pitchRestored; this.tired = d.tired || 0; this.rest = !!d.rest; B.story.ensure(this); if (this.inv.catFood == null) this.inv.catFood = 5; if (d.owned) { this.owned = d.owned; for (const id of B.furniture.starter()) if (!this.owned.includes(id)) this.owned.push(id); }
    if (d.doors) this.doors = d.doors;
    this.yardLoad(d.yard);
    if (d.mode === 'home') { this.goHome(d.sun, d.seed); return; }
    this.opts = d.opts || {};
    this.load(d.seed);
    this.grass.cells.set(d.cells); if (d.pass && d.pass.length === this.grass.pass.length) this.grass.pass.set(d.pass); this.grass.recount();
    Object.assign(this.mower, { x: d.mower.x, z: d.mower.z, a: d.mower.a, fuel: d.mower.fuel, v: 0 });
    if (d.inv) this.inv = d.inv;
    this.walker.place(d.walker.x, d.walker.z, d.walker.a); this.control = d.control || 'mower';
    Object.assign(this.job, d.job); if (this.job.ot === 'stay') this.day.limit = B.DUSK; if (this.job.ot === 'ask') this.job.ot = null; this.day.frac = d.day; this.day.step(0);
    this.camera.snap(this.control === 'foot' ? this.walker.x : this.mower.x, this.control === 'foot' ? this.walker.z : this.mower.z);
  }
  // the day: morning at home -> a job from the board (or a day off) -> maybe another
  // job while the sun is high -> home in the evening -> the calendar -> next morning
  offers() { return B.overtime.board(this, B.helper.board(this, B.intro.board(this, this.offersRaw()))); }
  offersRaw() { const k = B.reputation.factor(this.rep); const trusted = B.reputation.trusted(this.rep); return B.districts.board(this, B.clients.board(this, B.board.offers(this.cal.day, this.cal.season, this.day.frac), this.day.frac)).filter(o => !this.taken.includes(o.seed)).map(o => Object.assign(o, { base: Math.round(o.base * k) }, ((lock) => ({ lock, locked: !!lock }))(o.premium && !trusted ? 'trusted' : o.pattern && !this.inv.roller ? 'roller' : null))); }
  startJob(offer) { B.intro.startJob(this, offer); this.taken.push(offer.seed); this.opts = { offer, sunStart: this.day.frac }; this.load(offer.seed); }
  // a page of the album: the same lawn grown again, replayed (core/album.js); then home where you were
  replay(e) { this.back = { sun: this.day.frac, w: this.walker ? { x: this.walker.x, z: this.walker.z, a: this.walker.a } : null }; this.opts = { offer: e.offer, sunStart: 0.3, replay: e }; this.load(e.seed); }
  replayBack() { const b = this.back || {}; this.back = null; this.goHome(b.sun); if (b.w && this.walker) Object.assign(this.walker, b.w); }
  goHome(sun = 0.88, seed = this.cal.day) { this.mowerIn = 'home'; this.opts = { sunStart: sun }; this.load(seed, 'home'); }
  // free time between the house and the yard; the mower goes where you ride it
  goYard(spawn, ride) { if (ride) this.mowerIn = 'yard'; this.opts = { sunStart: this.day.frac, spawn: Object.assign({ ride }, spawn) }; this.load(this.cal.day, 'yard'); }
  enterHome(spawn, ride) { if (ride) this.mowerIn = 'home'; this.opts = { sunStart: this.day.frac, spawn: Object.assign({ ride }, spawn) }; this.load(this.cal.day, 'home'); }
  // the evening bill: food, the cat, the petrol can, rent once a week
  endDay(ticked) { return B.economy.bill(this, ticked); }
  nextMorning() { this.energy = 1; B.overtime.morning(this); this.cal.advance(); this.taken = []; this.bowl = 'empty'; this.goHome(B.overtime.wake(this, B.homes.wake(this))); }
  get canTakeAnother() { return this.day.frac < 0.55; }
  emit(type, data) { this.events.push({ type, data }); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  update(dt, input) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= this.STEP) {
      this.acc -= this.STEP; this.time += this.STEP;
      this.mode.update(this, this.STEP, input);
      this.day.running = !this.mode.overview(this) && !this.mode.stillSun && !(this.job && this.job.ot === 'ask');   // the sun moves while you work
      this.day.step(this.STEP);
      this.particles.step(this.STEP);
      const body = this.focus || (this.control === 'foot' ? this.walker : this.mower);   // a minigame can point the camera
      this.camera.update(this.STEP, body.x, body.z, this.mode.overview(this), this.focus ? { hx: 99, hz: 99 } : this.level.lawn);
    }
  }
};
