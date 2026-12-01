// platform/web.js — browser/WebView glue: canvases, sizing, pointer and keys,
// haptics, main loop, automatic quality. The only file that touches the DOM.
(() => {
  const Q = new URLSearchParams(location.hash.slice(1));
  const cv = document.getElementById('gl'), ui = document.getElementById('ui');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'low-power', preserveDrawingBuffer: !!Q.get('shot') });
  if (!gl) { document.body.innerHTML = '<p style="color:#fff;padding:20px">WebGL2 is not available</p>'; return; }
  const ctx = ui.getContext('2d');
  const lang = (Q.get('lang') || navigator.language || 'en').slice(0, 2).toLowerCase();

  let seed = parseInt(Q.get('seed') || '1', 10);
  const game = new B.Game(seed, { tall: Q.get('tall') ? Q.get('tall') === '1' : undefined, season: Q.get('season') || undefined, sunStart: Q.get('sun') ? +Q.get('sun') : undefined });
  const renderer = new B.Renderer(gl);
  const hud = new B.Hud(window.FONT, B.pickStrings(lang));

  // quality steps [render scale, grass shells], lowered automatically if the phone cannot keep up
  const QUALITY = [[1, 7], [1, 5], [1.5, 5], [2, 4]];
  let qi = Math.min(QUALITY.length - 1, parseInt(Q.get('q') || '0', 10));
  const UI_ROWS = 184;
  let W = 0, H = 0;
  function resize() {
    const dpr = window.devicePixelRatio || 1, pw = Math.round(innerWidth * dpr), ph = Math.round(innerHeight * dpr);
    const gs = (ph > 1100 ? 2 : 1) * QUALITY[qi][0];
    cv.width = Math.round(pw / gs); cv.height = Math.round(ph / gs);
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    renderer.resize(cv.width, cv.height);
    const sc = Math.max(2, Math.round(ph / UI_ROWS));
    W = Math.ceil(pw / sc); H = Math.ceil(ph / sc);
    ui.width = W; ui.height = H; ui.style.width = (W * sc / dpr) + 'px'; ui.style.height = (H * sc / dpr) + 'px';
    hud.dirty = true;
  }

  // ---- input: floating joystick in UI pixels -> steer {x, y, mag}
  const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 }, keys = {};
  let moved = false, holding = false;
  const toUI = e => { const r = ui.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  ui.addEventListener('pointerdown', e => {
    const [x, y] = toUI(e);
    const b = hud.hit(x, y);
    if (b === 'again') { game.setMode('mow'); hud.dirty = true; return; }
    if (b === 'next') { seed += 1; game.load(seed); hud.dirty = true; return; }
    if (b === 'dismount') { stick.active = false; B.modes.mow.dismount(game); hud.dirty = true; return; }
    if (b === 'mount') { stick.active = false; B.modes.mow.mount(game); hud.dirty = true; return; }
    if (b === 'refuel') { stick.active = false; game.pushMode('refuel'); hud.dirty = true; return; }
    holding = true;
    if (game.modeName !== 'mow' || game.job.phase !== 'play' || stick.active) return;
    Object.assign(stick, { active: true, id: e.pointerId, ox: x, oy: y, x, y });
    try { ui.setPointerCapture(e.pointerId); } catch (err) { }
  });
  ui.addEventListener('pointermove', e => {
    if (!stick.active || e.pointerId !== stick.id) return;
    const [x, y] = toUI(e); stick.x = x; stick.y = y;
    const dx = x - stick.ox, dy = y - stick.oy, l = Math.hypot(dx, dy);
    if (l > 30) { stick.ox = x - dx / l * 30; stick.oy = y - dy / l * 30; }   // base follows the finger
  });
  const end = e => { holding = false; if (e.pointerId === stick.id) { stick.active = false; hud.dirty = true; } };
  ui.addEventListener('pointerup', end); ui.addEventListener('pointercancel', end);
  addEventListener('keydown', e => { keys[e.key] = true; });
  addEventListener('keyup', e => { keys[e.key] = false; });
  addEventListener('resize', resize);
  function readInput() {
    let dx = 0, dy = 0;
    if (stick.active) { dx = stick.x - stick.ox; dy = stick.y - stick.oy; }
    if (keys.ArrowLeft) dx -= 30; if (keys.ArrowRight) dx += 30; if (keys.ArrowUp) dy -= 30; if (keys.ArrowDown) dy += 30;
    const len = Math.hypot(dx, dy), dead = 2, full = 26;
    const mag = len > dead ? Math.min(1, (len - dead) / (full - dead)) : 0;
    if (mag > 0 && !moved) { moved = true; hud.dirty = true; }
    return { steer: { x: dx, y: dy, mag }, hold: holding || !!keys[' '] || !!Q.get('hold') };
  }
  const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
  function handleEvents() {
    for (const e of game.drainEvents()) {
      if (e.type === 'milestone') buzz(12);
      else if (e.type === 'done') { buzz(30); hud.dirty = true; }
      else if (e.type === 'finishing') hud.dirty = true;
      else if (e.type === 'flowers') buzz(40);
      else if (e.type === 'scythe') buzz(15);
      else if (e.type === 'tooTall' || e.type === 'mount' || e.type === 'dismount') hud.dirty = true;
      else if (e.type === 'fuelEmpty' || e.type === 'spill') { buzz(60); hud.dirty = true; }
      else if (e.type === 'fuelLow' || e.type === 'refuelled') { buzz(20); hud.dirty = true; }
    }
  }

  resize();
  // ---- debug hooks for screenshots: #demo=0.45 pre-mows rows, #done=1|2, #stick=1, #rec=1, #seed=N
  if (Q.get('demo')) {
    const f = parseFloat(Q.get('demo')), L = game.level.lawn, rows = Math.ceil(L.hz * 2 / 1.1);
    for (let r = 0, n = Math.round(rows * f); r < rows && n > 0; r++, n--) {
      const z = -L.hz + 0.6 + r * 1.1, dir = r % 2 ? -1 : 1;
      for (let s = 0; s <= 260; s++) game.grass.cutCircle(dir > 0 ? -L.hx + 0.6 + s * 0.095 : L.hx - 0.6 - s * 0.095, z, 0.62, dir, 0, null);
    }
    if (Q.get('mx')) game.mower.place({ x: +Q.get('mx'), z: +Q.get('mz'), a: +(Q.get('ma') || 1.57) });
    game.camera.snap(game.mower.x, game.mower.z); moved = true;
  }
  if (Q.get('done')) { game.job.phase = 'finishing'; game.job.t = 154; moved = true; }
  if (Q.get('done') === '2') { game.job.flowers = +(Q.get('flowers') || 0); if (Q.get('late')) game.day.frac = 0.99; game.job.payout = B.contract.payout(game.contract, { flowers: game.job.flowers, spills: +(Q.get('spills') || 0), endFrac: game.day.frac }); game.grass.finishStep(1e9, null); game.job.phase = 'done'; game.job.doneT = 2; game.camera.zoom = 1.55; game.camera.target = [0, 0, -0.4]; }
  // #foot=1: stand next to the tall patch with the scythe; #swing=0.5 freezes a swing
  if (Q.get('foot')) {
    const p = game.level.growth.patches[0];
    game.mower.place({ x: p.x + 0.4, z: p.z + p.r + 1.9, a: Math.PI }); B.modes.mow.dismount(game);
    game.walker.place(p.x - 0.3, p.z + p.r * 0.75, Math.PI);
    if (Q.get('cutx')) game.grass.scythe(p.x - 0.3, p.z + p.r * 0.75 + 0.3, 1.3, 0, -1, B.SCYTHE_TO_H, null);
    if (Q.get('swing')) game.walker.swing = +Q.get('swing');
    game.camera.snap(game.walker.x, game.walker.z); moved = true;
  }
  if (Q.get('model')) game.mower.model = Q.get('model');
  if (Q.get('fuel')) game.mower.fuel = +Q.get('fuel');
  if (Q.get('refuel')) game.pushMode('refuel');
  if (Q.get('cz')) { game.camera.near = +Q.get('cz'); game.camera.zoom = +Q.get('cz'); game.camera.snap(game.mower.x, game.mower.z); }
  if (Q.get('stick')) Object.assign(stick, { active: true, ox: W * 0.72, oy: H * 0.66, x: W * 0.72 + 14, y: H * 0.66 - 8 });

  let last = performance.now(), frames = 0, fpsT = 0, wall = 0;
  window.__fps = 0;
  function frame(now) {
    const dt = Q.get('rec') ? 1 / 12 : Math.min(0.05, (now - last) / 1000); last = now; wall += dt;
    game.update(dt, readInput());
    handleEvents();
    renderer.render(game, QUALITY[qi][1]);
    hud.draw(ctx, { w: W, h: H, progress: game.grass.progress, phase: game.job.phase, doneT: game.job.doneT, jobTime: game.job.t, contract: game.contract, payout: game.job.payout, fuel: game.mower.fuel, mode: game.modeName,
      ctx: B.modes.mow.canDismount(game) ? 'dismount' : (B.modes.mow.canMount(game) ? 'mount' : null),
      tallHint: game.job.tallHint > 0, foot: game.control === 'foot', tallLeft: game.grass.tallLeft, refuel: game.refuel, wall,
      showHint: !moved && game.job.phase === 'play', stick: stick.active && game.job.phase === 'play' && game.modeName === 'mow' ? stick : null });
    frames++; fpsT += dt;
    if (fpsT > 2) {
      window.__fps = frames / fpsT; frames = 0; fpsT = 0;
      if (window.__fps < 42 && wall > 3 && qi < QUALITY.length - 1 && !Q.get('shot')) { qi++; resize(); }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__state = () => ({ state: game.job.phase, pct: game.grass.progress, seed, lawn: game.level.lawn, parts: game.particles.list.length });
})();
