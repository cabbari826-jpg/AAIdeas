// core/game.js — owns the world state and runs the active mode at a fixed step.
// Everything here is platform-free: input comes in as plain data, events go out
// as a list the platform layer drains (haptics, sounds, UI).
B.Game = class {
  constructor(seed, opts = {}) {
    this.opts = opts;
    this.time = 0; this.acc = 0; this.STEP = 1 / 60; this.events = [];
    this.rng = new B.Rng(seed * 7 + 1);
    this.mower = new B.Mower();
    this.particles = new B.Particles();
    this.camera = new B.FollowCamera();
    this.load(seed);
  }
  load(seed) {
    this.seed = seed;
    this.level = B.levelgen.generate(seed, this.opts);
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
