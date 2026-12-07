// platform/sound.js — the game's sounds are small Opus files (app/assets/sfx/*.ogg, ~50 KB in all,
// rendered once at build time by tools/render_sfx.js from tools/sfx_synth.js). The phone only
// plays them back: one decoded buffer per sound, no oscillators or filters at run time.
// The game core only emits events (g.emit); this layer plays a one-shot per event and, each
// frame, steers the steady loops: engine hum, grass being cut, the cat's purr. A loop node exists
// only while it is heard. (A native port maps the same event names to the same files.)
B.SFX_PAD = 0.05;   // loop files carry this much padding at each end, see tools/render_sfx.js
B.SFX_LOOPS = ['engine', 'electric', 'cut', 'purr', 'blower', 'spray', 'sprinkle'];
B.SFX_SHOTS = ['click', 'coin', 'milestone', 'moved', 'door', 'rustle', 'meow', 'fill', 'catAte', 'lick', 'scythe', 'knock', 'stall', 'turbo', 'refuelled', 'spill', 'alert', 'empty', 'sparkle', 'borrow', 'scrape', 'scoop', 'bag', 'binned', 'kitten', 'pounce', 'brush', 'setDown', 'thanks', 'strip', 'whoosh'];
B.SFX_EVENT = {   // game event -> file; events not listed play the file of the same name
  finishing: 'whoosh', chew: null, gift: 'thanks',
  done: 'coin', bought: 'coin', mowerBought: 'coin', mowerSold: 'coin',
  mount: 'rustle', dismount: 'rustle', fuelLow: 'alert', tooTall: 'alert', fuelEmpty: 'empty',
  clean: 'sparkle', tuned: 'sparkle', restyled: 'sparkle', shine: 'sparkle', ratchet: 'click', repaired: 'milestone',
  kittenHeard: 'kitten', stage: 'milestone', poolClean: 'moved', takeBag: 'rustle',
};
B.Sound = class {
  constructor() { this.on = true; this.ctx = null; this.buf = {}; this.loops = {}; this.cutPrev = 0; }
  // browsers start audio only after a touch: the first tap opens the audio and loads the files
  unlock() {
    if (this.ctx || !this.on) { if (this.ctx && this.ctx.state === 'suspended' && this.on) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    this.master = this.ctx.createGain(); this.master.gain.value = 1; this.master.connect(this.ctx.destination);
    for (const n of B.SFX_LOOPS.concat(B.SFX_SHOTS)) this.load(n);
  }
  load(n) {
    let bytes;
    const got = ab => this.ctx.decodeAudioData(ab, b => { this.buf[n] = b; }, () => { });
    try {   // Android: the shell hands the asset over as base64 (a file:// page cannot fetch)
      if (window.GameApp && GameApp.sfx) {
        const s = atob(GameApp.sfx(n)); bytes = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
        if (bytes.length) got(bytes.buffer);
        return;
      }
    } catch (e) { return; }
    try { fetch('sfx/' + n + '.ogg').then(r => r.ok ? r.arrayBuffer() : null).then(ab => ab && got(ab)).catch(() => { }); } catch (e) { }
  }
  setOn(on) { this.on = on; if (!this.ctx) { if (on) this.unlock(); return; } on ? this.ctx.resume() : this.ctx.suspend(); }
  pause() { if (this.ctx) this.ctx.suspend(); }
  resume() { if (this.ctx && this.on) this.ctx.resume(); }
  // a steady sound: started when it becomes audible, stopped once faded out
  loop(n, gain, rate) {
    const c = this.ctx, t = c.currentTime; let L = this.loops[n];
    if (gain > 0.001 && !L && this.buf[n]) {
      const s = c.createBufferSource(), g = c.createGain(), b = this.buf[n];
      s.buffer = b; s.loop = true; s.loopStart = B.SFX_PAD; s.loopEnd = b.duration - B.SFX_PAD;
      g.gain.value = 0; s.playbackRate.value = rate; s.connect(g); g.connect(this.master);
      s.start(0, B.SFX_PAD + Math.random() * (b.duration - 3 * B.SFX_PAD));
      L = this.loops[n] = { s, g, quiet: 0 };
    }
    if (!L) return;
    L.g.gain.setTargetAtTime(gain, t, 0.12);
    L.s.playbackRate.setTargetAtTime(rate, t, 0.08);
    L.quiet = gain > 0.001 ? 0 : L.quiet + 1;
    if (L.quiet > 60) { try { L.s.stop(); } catch (e) { } L.s.disconnect(); L.g.disconnect(); delete this.loops[n]; }
  }
  // the steady sounds, from the state of the game this frame
  frame(g, dt, quiet) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
    const m = g.mower, j = g.job || {};
    const riding = !quiet && g.control === 'mower' && (g.modeName === 'mow' || g.modeName === 'home' || g.modeName === 'yard');
    const run = riding && !j.stall && !(g.modeName === 'mow' && m.fuel <= 0), sp = Math.min(1, Math.abs(m.v) / (m.maxSpeed || 2.4));
    const elec = m.petrol === false, load = Math.min(1, ((j.load || 1) - 1) / 1.5);
    const pitch = 1 + sp * 0.45 + (j.turbo > 0 ? 0.3 : 0) - load * 0.12;
    // the petrol file is pitched for 50 Hz: the starter rider runs at 48, a push mower at 62
    this.loop('engine', run && !elec ? 0.7 + 0.3 * sp + load * 0.15 : 0, (m.kind === 'push' ? 62 : 48) / 50 * pitch);
    this.loop('electric', run && elec ? 0.6 * (0.7 + 0.3 * sp) : 0, pitch);
    // the hiss follows the cells cut this frame
    const cut = g.grass ? g.grass.cut : 0, dc = Math.max(0, cut - this.cutPrev); this.cutPrev = cut;
    this.loop('cut', run && g.modeName !== 'home' ? Math.min(1, dc / 12) : 0, 1);
    const blow = !quiet && g.modeName === 'mow' && g.control === 'foot' && g.walker && g.walker.tool === 'blower' && j.phase === 'play';
    this.loop('blower', blow ? 0.55 : 0, 1 + 0.08 * Math.min(1, Math.abs(g.walker ? g.walker.v : 0)));
    // watering: the hose's hiss while it sprays, an impact sprinkler's ticking while one runs
    const W = !quiet && g.modeName === 'mow' && j && j.phase === 'water' && j.water;
    this.loop('spray', W && W.tool === 'hose' ? 0.8 : 0, 1);
    this.loop('sprinkle', W && W.dev && W.dev.state !== 'carried' && W.dev.state !== 'stopped' ? 0.8 : 0, W && W.tool === 'rover' ? 0.9 : 1);
    this.loop('purr', !quiet && g.cat && g.cat.purr > 0 && g.modeName !== 'mow' ? 1 : 0, 1);
  }
  // the game's events, by name
  play(type) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
    const b = this.buf[B.SFX_EVENT[type] || type]; if (!b) return;
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.master); s.start();
  }
};
