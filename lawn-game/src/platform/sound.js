// platform/sound.js — every sound is synthesised with WebAudio: no audio files, so the
// install stays small. The game core only emits events (g.emit); this layer turns them
// into one-shot sounds, and reads the state each frame for the steady ones: the engine
// hum, the grass being cut, the cat's purr. (A native port maps the same event names.)
B.Sound = class {
  constructor() { this.on = true; this.ctx = null; this.cutPrev = 0; }
  // browsers start audio only after a touch: the first tap builds the graph
  unlock() {
    if (this.ctx || !this.on) { if (this.ctx && this.ctx.state === 'suspended' && this.on) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { this.ctx = new AC(); } catch (e) { return; }
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.55; this.master.connect(c.destination);
    // one second of white noise, shared by every noisy sound
    const n = c.sampleRate, buf = c.createBuffer(1, n, n), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // the engine: two detuned saws through a low-pass, a slow wobble for the piston beat
    this.eng = c.createGain(); this.eng.gain.value = 0;
    this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 420; this.engF.Q.value = 2;
    this.engO = [c.createOscillator(), c.createOscillator()]; this.engO.forEach((o, i) => { o.type = 'sawtooth'; o.frequency.value = 50 + i * 0.7; o.connect(this.engF); o.start(); });
    this.wob = c.createGain(); this.wob.gain.value = 0;
    const lfo = c.createOscillator(); lfo.frequency.value = 9; lfo.connect(this.wob); this.wob.connect(this.eng.gain); lfo.start(); this.lfo = lfo;
    this.engF.connect(this.eng); this.eng.connect(this.master);
    // cutting: noise through a band-pass, a hiss that follows the blade
    this.cut = c.createGain(); this.cut.gain.value = 0;
    const cf = c.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 2600; cf.Q.value = 0.8;
    this.loopNoise(cf); cf.connect(this.cut); this.cut.connect(this.master);
    // purr: low noise pulsing at about 25 breaths a minute
    this.purr = c.createGain(); this.purr.gain.value = 0;
    const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 140; this.loopNoise(pf);
    const pAmp = c.createGain(); pAmp.gain.value = 0.5; pf.connect(pAmp); pAmp.connect(this.purr);
    const pl = c.createOscillator(), plg = c.createGain(); pl.frequency.value = 23; plg.gain.value = 0.5; pl.connect(plg); plg.connect(pAmp.gain); pl.start();
    this.purr.connect(this.master);
  }
  loopNoise(to) { const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true; s.connect(to); s.start(); return s; }
  setOn(on) { this.on = on; if (!this.ctx) { if (on) this.unlock(); return; } on ? this.ctx.resume() : this.ctx.suspend(); }
  pause() { if (this.ctx) this.ctx.suspend(); }
  resume() { if (this.ctx && this.on) this.ctx.resume(); }
  // the steady sounds, from the state of the game this frame
  frame(g, dt, quiet) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime, m = g.mower, j = g.job || {}, k = 0.08;
    const riding = !quiet && g.control === 'mower' && (g.modeName === 'mow' || g.modeName === 'home' || g.modeName === 'yard');
    const run = riding && !j.stall && !(g.modeName === 'mow' && m.fuel <= 0), sp = Math.min(1, Math.abs(m.v) / (m.maxSpeed || 2.4));
    const elec = m.petrol === false, load = Math.min(1, ((j.load || 1) - 1) / 1.5);
    const base = elec ? 180 : m.kind === 'push' ? 62 : 48;
    this.engO.forEach((o, i) => o.frequency.setTargetAtTime(base * (1 + sp * 0.45 + (j.turbo > 0 ? 0.3 : 0) - load * 0.12) + i * 0.7, t, k));
    this.engF.frequency.setTargetAtTime(elec ? 900 : 320 + sp * 380, t, k);
    this.eng.gain.setTargetAtTime(run ? (elec ? 0.03 : 0.075) * (0.7 + 0.3 * sp) : 0, t, 0.15);
    this.wob.gain.setTargetAtTime(run && !elec ? 0.03 + load * 0.04 : 0, t, k);
    this.lfo.frequency.setTargetAtTime(7 + sp * 6, t, k);
    // the hiss follows the cells cut this frame
    const cut = g.grass ? g.grass.cut : 0, dc = Math.max(0, cut - this.cutPrev); this.cutPrev = cut;
    this.cut.gain.setTargetAtTime(run && g.modeName !== 'home' ? Math.min(0.12, dc * 0.01) : 0, t, 0.06);
    this.purr.gain.setTargetAtTime(!quiet && g.cat && g.cat.purr > 0 && g.modeName !== 'mow' ? 0.5 : 0, t, 0.2);
  }
  // ---- one-shot building blocks ----
  tone(f0, f1, dur, type = 'sine', vol = 0.15, at = 0) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), gn = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, f0, f1, vol = 0.2, at = 0, q = 1, type = 'bandpass') {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), gn = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 4)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(gn); gn.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  meow() {   // a cat's "mi-aow": a nasal saw gliding up then down through a vowel filter
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), gn = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(820, t + 0.18); o.frequency.linearRampToValueAtTime(560, t + 0.55);
    f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1700, t + 0.2); f.frequency.linearRampToValueAtTime(800, t + 0.55);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.35, t + 0.06); gn.gain.setValueAtTime(0.35, t + 0.35); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(f); f.connect(gn); gn.connect(this.master); o.start(t); o.stop(t + 0.65);
  }
  // the game's events, by name
  play(type) {
    if (!this.ctx || !this.on || this.ctx.state !== 'running') return;
    const T = this;
    switch (type) {
      case 'click': T.tone(1400, 900, 0.04, 'square', 0.04); break;
      case 'coin': case 'done': case 'bought': case 'mowerBought': case 'mowerSold':
        T.tone(988, 988, 0.09, 'square', 0.06); T.tone(1319, 1319, 0.22, 'square', 0.06, 0.08); break;
      case 'milestone': T.tone(784, 784, 0.18, 'triangle', 0.1); T.tone(1047, 1047, 0.3, 'triangle', 0.1, 0.1); break;
      case 'moved': [523, 659, 784, 1047].forEach((f, i) => T.tone(f, f, 0.3, 'triangle', 0.1, i * 0.11)); break;
      case 'door': T.noise(0.12, 300, 120, 0.3, 0, 1, 'lowpass'); T.tone(140, 90, 0.12, 'sine', 0.15); break;
      case 'mount': case 'dismount': T.noise(0.06, 900, 500, 0.12); break;
      case 'meow': T.meow(); break;
      case 'fill': for (let i = 0; i < 9; i++) T.noise(0.03, 3200, 2400, 0.12, i * 0.045 + Math.random() * 0.02, 3); break;   // kibble into the bowl
      case 'catAte': for (let i = 0; i < 5; i++) T.noise(0.05, 1800, 900, 0.1, i * 0.22, 2); break;
      case 'lick': T.noise(0.05, 2400, 1600, 0.06, 0, 2); break;
      case 'purr': break;   // steady, see frame()
      case 'scythe': T.noise(0.22, 600, 3800, 0.16, 0, 1.2); break;
      case 'knock': T.noise(0.12, 400, 150, 0.35, 0, 1, 'lowpass'); T.tone(110, 70, 0.14, 'sine', 0.2); break;
      case 'stall': [0, 0.14, 0.32].forEach((d, i) => T.tone(70 - i * 12, 40, 0.12, 'sawtooth', 0.1, d)); T.noise(0.5, 800, 200, 0.08, 0.3); break;
      case 'turbo': T.noise(0.6, 300, 2400, 0.14, 0, 0.7); break;
      case 'refuelled': for (let i = 0; i < 4; i++) T.tone(220 + i * 40, 320 + i * 40, 0.1, 'sine', 0.07, i * 0.08); break;
      case 'spill': T.noise(0.35, 1400, 500, 0.18, 0, 0.8); break;
      case 'fuelLow': case 'tooTall': T.tone(660, 660, 0.12, 'triangle', 0.07); T.tone(520, 520, 0.16, 'triangle', 0.07, 0.13); break;
      case 'fuelEmpty': T.tone(330, 220, 0.3, 'triangle', 0.1); break;
      case 'clean': case 'tuned': case 'restyled': [1568, 2093, 2637].forEach((f, i) => T.tone(f, f, 0.12, 'sine', 0.05, i * 0.06)); break;
      case 'borrow': T.tone(440, 440, 0.08, 'triangle', 0.06); break;
    }
  }
};
