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
    this.inv = { cans: 1, nitro: 1 };
    this.cal = new B.Calendar();
    this.particles = new B.Particles();
    this.camera = new B.FollowCamera();
    this.load(seed);
  }
  load(seed) {
    this.seed = seed;
    this.level = B.levelgen.generate(seed, Object.assign({ season: this.cal.season }, this.opts));
    this.obstacles = B.levelgen.obstacles(this.level);
    this.grass = new B.GrassField(this.level);
    this.levelVersion = (this.levelVersion || 0) + 1;   // renderer rebuilds meshes when this changes
    this.setMode('mow');
    this.camera.snap(this.mower.x, this.mower.z);
  }
  setMode(name) { if (this.mode) this.mode.exit(this); this.stack = []; this.mode = B.modes[name]; this.modeName = name; this.mode.enter(this); }
  // minigames (refuel, repairs) run on top of the job and return to it unchanged
  pushMode(name) { this.stack.push([this.mode, this.modeName]); this.mode = B.modes[name]; this.modeName = name; this.mode.enter(this); }
  popMode() { this.mode.exit(this); [this.mode, this.modeName] = this.stack.pop(); }
  // a save is plain data (cells as raw bytes); the platform decides how to store it
  serialize() {
    const m = this.mower, w = this.walker, j = this.job;
    return { v: 1, seed: this.seed, opts: this.opts, cells: this.grass.cells.slice(),
      mower: { x: m.x, z: m.z, a: m.a, fuel: m.fuel, model: m.model }, inv: this.inv, cal: { day: this.cal.day, money: this.cal.money }, walker: { x: w.x, z: w.z, a: w.a },
      control: this.control, day: this.day.frac, job: { t: j.t, flowers: j.flowers, spills: j.spills, milestone: j.milestone, borrowed: j.borrowed } };
  }
  restore(d) {
    this.opts = d.opts || {}; if (d.cal) { this.cal.day = d.cal.day; this.cal.money = d.cal.money; }
    this.load(d.seed);
    this.grass.cells.set(d.cells); this.grass.recount();
    Object.assign(this.mower, { x: d.mower.x, z: d.mower.z, a: d.mower.a, fuel: d.mower.fuel, model: d.mower.model || 'starter', v: 0 });
    if (d.inv) this.inv = d.inv;
    this.walker.place(d.walker.x, d.walker.z, d.walker.a); this.control = d.control || 'mower';
    this.day.frac = d.day; this.day.step(0); Object.assign(this.job, d.job);
    this.camera.snap(this.control === 'foot' ? this.walker.x : this.mower.x, this.control === 'foot' ? this.walker.z : this.mower.z);
  }
  // after a job: another one the same day (sun keeps going), or home and the next morning
  nextJobToday() { const f = this.day.frac; this.opts.sunStart = f; this.load(this.seed + 1); delete this.opts.sunStart; }
  nextDay() { this.cal.advance(); delete this.opts.sunStart; this.load(this.seed + 1); }
  get canTakeAnother() { return this.day.frac < 0.55; }
  emit(type, data) { this.events.push({ type, data }); }
  drainEvents() { const e = this.events; this.events = []; return e; }
  update(dt, input) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= this.STEP) {
      this.acc -= this.STEP; this.time += this.STEP;
      this.mode.update(this, this.STEP, input);
      this.day.running = !this.mode.overview(this);   // the sun moves while you work
      this.day.step(this.STEP);
      this.particles.step(this.STEP);
      const body = this.control === 'foot' ? this.walker : this.mower;
      this.camera.update(this.STEP, body.x, body.z, this.mode.overview(this), this.level.lawn);
    }
  }
};
