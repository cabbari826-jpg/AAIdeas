// tools/sfx_synth.js — the SOURCE of the game's sound files (app/assets/sfx/*.ogg).
// Runs once at build time inside headless Chromium (tools/render_sfx.js): every sound is
// rendered with an OfflineAudioContext, loops get a crossfaded seam, and the WAVs are
// encoded to small mono Ogg Vorbis. The game itself only plays the files, so a phone does
// no synthesis at all. Our own work: no third-party audio, nothing to credit.
window.SFX = (() => {
  const SR = 48000;   // Opus runs at 48 kHz: no resampling, loop points stay sample-exact
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  function kit(ctx) {
    const master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
    const nb = ctx.createBuffer(1, SR, SR), d = nb.getChannelData(0);
    for (let i = 0; i < SR; i++) d[i] = rnd() * 2 - 1;
    const K = { ctx, master, nb };
    K.loopNoise = to => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(to); s.start(0); return s; };
    K.tone = (f0, f1, dur, type = 'sine', vol = 0.15, at = 0) => {
      const t = at, o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur / 4)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + 0.05);
    };
    K.noise = (dur, f0, f1, vol = 0.2, at = 0, q = 1, type = 'bandpass') => {
      const t = at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
      s.buffer = nb; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.015, dur / 4)); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(gn); gn.connect(master); s.start(t, rnd() * 0.5); s.stop(t + dur + 0.05);
    };
    return K;
  }
  // loops: [seconds kept, builder]. Rendered 1 s longer; the extra second is cross-faded
  // over the start so the seam is silent. Periodic parts use whole cycles per loop.
  const loops = {
    // petrol engine at reference pitch 50 Hz: two saws (50 / 50.5 Hz beat), 9 Hz piston wobble
    engine: [2, K => {
      const c = K.ctx, eng = c.createGain(); eng.gain.value = 0.075;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 2;
      [50, 50.5].forEach(fr => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(0); });
      const wob = c.createGain(); wob.gain.value = 0.045; const lfo = c.createOscillator(); lfo.frequency.value = 9; lfo.connect(wob); wob.connect(eng.gain); lfo.start(0);
      f.connect(eng); eng.connect(K.master);
    }],
    // electric motor: a soft 180 Hz hum with a little whine
    electric: [2, K => {
      const c = K.ctx, eng = c.createGain(); eng.gain.value = 0.05;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      [180, 180.5].forEach(fr => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(0); });
      const w = c.createOscillator(), wg = c.createGain(); w.frequency.value = 1440; wg.gain.value = 0.012; w.connect(wg); wg.connect(K.master); w.start(0);
      f.connect(eng); eng.connect(K.master);
    }],
    // the blade in grass: band-passed hiss
    cut: [1.5, K => {
      const c = K.ctx, g = c.createGain(); g.gain.value = 0.12;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.8;
      K.loopNoise(f); f.connect(g); g.connect(K.master);
    }],
    // the cat's purr: low noise fluttering at 23 Hz, breathing in and out (0.5 Hz)
    purr: [4, K => {
      const c = K.ctx, out = c.createGain(); out.gain.value = 0.5;
      const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 140; K.loopNoise(pf);
      const amp = c.createGain(); amp.gain.value = 0.5; pf.connect(amp); amp.connect(out);
      const pl = c.createOscillator(), plg = c.createGain(); pl.frequency.value = 23; plg.gain.value = 0.5; pl.connect(plg); plg.connect(amp.gain); pl.start(0);
      const br = c.createOscillator(), brg = c.createGain(); br.frequency.value = 0.5; brg.gain.value = 0.18; br.connect(brg); brg.connect(out.gain); br.start(0);
      out.connect(K.master);
    }],
  };
  // one-shots: [seconds, builder]
  const shots = {
    click: [0.1, K => K.tone(1400, 900, 0.04, 'square', 0.04)],
    coin: [0.4, K => { K.tone(988, 988, 0.09, 'square', 0.06); K.tone(1319, 1319, 0.22, 'square', 0.06, 0.08); }],
    milestone: [0.45, K => { K.tone(784, 784, 0.18, 'triangle', 0.1); K.tone(1047, 1047, 0.3, 'triangle', 0.1, 0.1); }],
    moved: [0.7, K => [523, 659, 784, 1047].forEach((f, i) => K.tone(f, f, 0.3, 'triangle', 0.1, i * 0.11))],
    door: [0.25, K => { K.noise(0.12, 300, 120, 0.3, 0, 1, 'lowpass'); K.tone(140, 90, 0.12, 'sine', 0.15); }],
    rustle: [0.15, K => K.noise(0.06, 900, 500, 0.12)],
    meow: [0.7, K => {
      const c = K.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), gn = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(520, 0); o.frequency.linearRampToValueAtTime(820, 0.18); o.frequency.linearRampToValueAtTime(560, 0.55);
      f.type = 'bandpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, 0); f.frequency.linearRampToValueAtTime(1700, 0.2); f.frequency.linearRampToValueAtTime(800, 0.55);
      gn.gain.setValueAtTime(0.0001, 0); gn.gain.exponentialRampToValueAtTime(0.35, 0.06); gn.gain.setValueAtTime(0.35, 0.35); gn.gain.exponentialRampToValueAtTime(0.0001, 0.6);
      o.connect(f); f.connect(gn); gn.connect(K.master); o.start(0); o.stop(0.65);
    }],
    fill: [0.55, K => { for (let i = 0; i < 9; i++) K.noise(0.03, 3200, 2400, 0.12, i * 0.045 + rnd() * 0.02, 3); }],
    catAte: [1.05, K => { for (let i = 0; i < 5; i++) K.noise(0.05, 1800, 900, 0.1, i * 0.22, 2); }],
    lick: [0.1, K => K.noise(0.05, 2400, 1600, 0.06, 0, 2)],
    scythe: [0.3, K => K.noise(0.22, 600, 3800, 0.16, 0, 1.2)],
    knock: [0.25, K => { K.noise(0.12, 400, 150, 0.35, 0, 1, 'lowpass'); K.tone(110, 70, 0.14, 'sine', 0.2); }],
    stall: [0.9, K => { [0, 0.14, 0.32].forEach((d, i) => K.tone(70 - i * 12, 40, 0.12, 'sawtooth', 0.1, d)); K.noise(0.5, 800, 200, 0.08, 0.3); }],
    turbo: [0.7, K => K.noise(0.6, 300, 2400, 0.14, 0, 0.7)],
    refuelled: [0.45, K => { for (let i = 0; i < 4; i++) K.tone(220 + i * 40, 320 + i * 40, 0.1, 'sine', 0.07, i * 0.08); }],
    spill: [0.45, K => K.noise(0.35, 1400, 500, 0.18, 0, 0.8)],
    alert: [0.35, K => { K.tone(660, 660, 0.12, 'triangle', 0.07); K.tone(520, 520, 0.16, 'triangle', 0.07, 0.13); }],
    empty: [0.4, K => K.tone(330, 220, 0.3, 'triangle', 0.1)],
    sparkle: [0.3, K => [1568, 2093, 2637].forEach((f, i) => K.tone(f, f, 0.12, 'sine', 0.05, i * 0.06))],
    borrow: [0.15, K => K.tone(440, 440, 0.08, 'triangle', 0.06)],
  };
  // added later: rendered after everything above, so the older files keep their noise
  const lateLoops = {
    // the leaf blower: rushing air with a small two-stroke whine
    blower: [2, K => {
      const c = K.ctx, g = c.createGain(); g.gain.value = 0.16;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.7;
      K.loopNoise(f); f.connect(g); g.connect(K.master);
      [410, 412].forEach(fr => { const o = c.createOscillator(), og = c.createGain(); o.type = 'sawtooth'; o.frequency.value = fr; og.gain.value = 0.012; o.connect(og); og.connect(K.master); o.start(0); });
    }],
  };
  const lateShots = {
    scrape: [0.2, K => K.noise(0.14, 3200, 5200, 0.14, 0, 2)],                       // the whetstone along the edge
    scoop: [0.35, K => { K.noise(0.25, 1500, 400, 0.2, 0, 1, 'lowpass'); K.tone(300, 180, 0.1, 'sine', 0.05, 0.05); }],   // the net through water
    bag: [0.35, K => { K.noise(0.25, 1400, 500, 0.18); K.noise(0.06, 2500, 2000, 0.1, 0.22, 2); }],                      // leaves into a sack, tied
    binned: [0.45, K => { K.noise(0.2, 350, 120, 0.35, 0, 1, 'lowpass'); K.tone(95, 60, 0.25, 'sine', 0.22); K.tone(180, 140, 0.15, 'triangle', 0.05, 0.05); }],   // the bin lid
    kitten: [0.45, K => {                                                             // a thin, high kitten's mew
      const c = K.ctx, o = c.createOscillator(), f = c.createBiquadFilter(), gn = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(900, 0); o.frequency.linearRampToValueAtTime(1300, 0.1); o.frequency.linearRampToValueAtTime(950, 0.32);
      f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(1600, 0); f.frequency.linearRampToValueAtTime(2600, 0.12); f.frequency.linearRampToValueAtTime(1500, 0.32);
      gn.gain.setValueAtTime(0.0001, 0); gn.gain.exponentialRampToValueAtTime(0.3, 0.04); gn.gain.setValueAtTime(0.3, 0.2); gn.gain.exponentialRampToValueAtTime(0.0001, 0.36);
      o.connect(f); f.connect(gn); gn.connect(K.master); o.start(0); o.stop(0.4);
    }],
    pounce: [0.3, K => { K.noise(0.1, 500, 200, 0.3, 0, 1, 'lowpass'); K.tone(130, 80, 0.1, 'sine', 0.15); }],   // soft paws landing
    brush: [0.25, K => K.noise(0.18, 1800, 1200, 0.08, 0, 0.9)],                    // bristles through fur
  };
  // 0.30: watering (appended last, so every older sound renders exactly as before)
  const waterLoops = {
    // a hose: soft hiss of the jet with a fine patter where it lands
    spray: [2, K => {
      const c = K.ctx, g = c.createGain(); g.gain.value = 0.1;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 0.6;
      K.loopNoise(f); f.connect(g); g.connect(K.master);
      const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 700; const lg = c.createGain(); lg.gain.value = 0.05;
      K.loopNoise(lf); lf.connect(lg); lg.connect(K.master);
      const am = c.createOscillator(), ag = c.createGain(); am.frequency.value = 6; ag.gain.value = 0.025; am.connect(ag); ag.connect(g.gain); am.start(0);
    }],
    // an impact sprinkler: the jet's hiss, and its arm ticking back four times a second
    sprinkle: [2, K => {
      const c = K.ctx, g = c.createGain(); g.gain.value = 0.07;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3000; f.Q.value = 0.7;
      K.loopNoise(f); f.connect(g); g.connect(K.master);
      for (let i = 0; i < 8; i++) { K.noise(0.035, 5200, 4200, 0.16, 0.5 + i * 0.25, 3); K.tone(1400, 1100, 0.03, 'triangle', 0.03, 0.5 + i * 0.25); }
    }],
  };
  const waterShots = {
    setDown: [0.35, K => { K.noise(0.12, 600, 250, 0.25, 0, 1, 'lowpass'); K.tone(220, 150, 0.12, 'sine', 0.1, 0.02); K.noise(0.2, 3000, 2000, 0.06, 0.08, 1); }],   // a sprinkler put down on the grass
    strip: [0.6, K => { K.tone(659, 659, 0.18, 'sine', 0.06, 0); K.tone(988, 988, 0.35, 'sine', 0.06, 0.07); K.noise(0.12, 4000, 3000, 0.03, 0, 1); }],   // a strip is done: a soft two-note ding
    whoosh: [0.9, K => { K.noise(0.7, 400, 3200, 0.22, 0, 1); K.tone(523, 1046, 0.5, 'sine', 0.04, 0.25); }],   // the last patch: air and a rising glint
    thanks: [0.7, K => { [784, 988, 1175, 1568].forEach((f, i) => K.tone(f, f, 0.3, 'sine', 0.07, i * 0.09)); }],   // a client's warm thank-you
  };
  async function render(name) {
    const loop = loops[name] || lateLoops[name] || waterLoops[name], [sec, build] = loop || shots[name] || lateShots[name] || waterShots[name];
    const n = Math.round((sec + (loop ? 1 : 0)) * SR), ctx = new OfflineAudioContext(1, n, SR);
    build(kit(ctx));
    const d = (await ctx.startRendering()).getChannelData(0);
    let out;
    if (loop) {   // drop the first 0.5 s (filters settling), cross-fade the 0.5 s tail over the head
      const keep = Math.round(sec * SR), X = Math.round(0.5 * SR), s = X;
      out = new Float32Array(keep);
      for (let i = 0; i < keep; i++) out[i] = d[s + i];
      for (let i = 0; i < X; i++) { const a = i / X; out[i] = out[i] * a + d[s + keep + i] * (1 - a); }
    } else out = d;
    return Array.from(out);
  }
  return { SR, names: [...Object.keys(loops), ...Object.keys(shots), ...Object.keys(lateLoops), ...Object.keys(lateShots), ...Object.keys(waterLoops), ...Object.keys(waterShots)], loops: [...Object.keys(loops), ...Object.keys(lateLoops), ...Object.keys(waterLoops)], render };
})();
