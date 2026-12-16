// platform/web.js — browser/WebView glue: canvases, sizing, pointer and keys,
// haptics, main loop, automatic quality. The only file that touches the DOM.
(() => {
  const Q = new URLSearchParams(location.hash.slice(1));
  const cv = document.getElementById('gl'), ui = document.getElementById('ui');
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'low-power', preserveDrawingBuffer: !!Q.get('shot') });
  if (!gl) { document.body.innerHTML = '<p style="color:#fff;padding:20px">WebGL2 is not available</p>'; return; }
  const ctx = ui.getContext('2d');
  // settings live in their own small record: language and vibration
  const SET_KEY = 'lawnseasons.settings.v1';
  const settings = (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })();
  const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { } };
  const sysLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
  const lang0 = (Q.get('lang') || settings.lang || sysLang || 'en').slice(0, 2).toLowerCase(), lang = ['ru', 'en'].includes(lang0) ? lang0 : 'en';   // English and Russian only (Azerbaijani off)
  if (settings.vibro === undefined) settings.vibro = true;
  if (settings.saver === undefined) settings.saver = true;
  if (settings.sound === undefined) settings.sound = true;
  // graphics: a quality preset (auto lowers itself when the phone cannot keep up) and three switches
  if (!settings.gfx) settings.gfx = 'auto';
  for (const k of ['shadows', 'wind', 'fx', 'replays']) if (settings[k] === undefined) settings[k] = true;
  const sound = new B.Sound(); sound.on = settings.sound;   // platform/sound.js: synthesised, started by the first tap   // 30 frames a second: a cool phone over a long cozy session

  let seed = parseInt(Q.get('seed') || '1', 10);
  const game = new B.Game(seed, { tall: Q.get('tall') ? Q.get('tall') === '1' : undefined, season: Q.get('season') || undefined, kind: Q.get('kind') || undefined, weather: Q.get('weather') || undefined, time: Q.get('night') ? 'night' : undefined, nightAt: Q.get('night') ? +Q.get('night') : undefined, starry: Q.get('starry') ? true : undefined, pool: Q.get('pool') ? true : undefined, pitch: Q.get('pitch') ? true : undefined, pattern: Q.get('pattern') || undefined, water: Q.get('water') ? (Q.get('water') === '0' ? false : Q.get('water')) : undefined, sunStart: Q.get('sun') ? +Q.get('sun') : undefined, client: Q.get('client') || undefined, visit: +(Q.get('visit') || 0) });
  const renderer = new B.Renderer(gl);
  const hud = new B.Hud(window.FONT, B.pickStrings(lang));

  // quality steps [render scale, grass shells], lowered automatically if the phone cannot keep up
  const QUALITY = [[1, 7], [1, 5], [1.5, 5], [2, 4]];
  const PRESET = { high: 0, med: 2, low: 3 };
  let qi = Math.min(QUALITY.length - 1, parseInt(Q.get('q') || String(PRESET[settings.gfx] || 0), 10));
  const applyGfx = () => {
    renderer.gfx = { shadows: settings.shadows, wind: settings.wind, fx: settings.fx, replays: settings.replays }; renderer.staticShadowFrames = 0;
    const want = settings.gfx === 'auto' ? 0 : PRESET[settings.gfx];
    if (!Q.get('q') && want !== qi) { qi = want; resize(); }
  };
  const UI_ROWS = 184;
  let W = 0, H = 0, ins = null;
  window.__insets = () => { resize(); };   // the shell calls this when it learns the cutout
  function resize() {
    const dpr = window.devicePixelRatio || 1, pw = Math.round(innerWidth * dpr), ph = Math.round(innerHeight * dpr);
    const gs = (ph > 1100 ? 2 : 1) * QUALITY[qi][0];
    cv.width = Math.round(pw / gs); cv.height = Math.round(ph / gs);
    cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    renderer.resize(cv.width, cv.height);
    const sc = Math.max(2, Math.round(ph / UI_ROWS));
    W = Math.ceil(pw / sc); H = Math.ceil(ph / sc);
    // the camera cutout and rounded corners (physical pixels, from the Android shell; #cut=N in
    // UI pixels for screenshots): the same margin on both sides keeps the HUD symmetric
    let cut = { l: 0, t: 0, r: 0, b: 0 };
    try { if (Q.get('cut')) { const n = +Q.get('cut') * sc; cut = { l: n, t: 0, r: 0, b: 0 }; } else if (window.GameApp && window.GameApp.insets) cut = JSON.parse(window.GameApp.insets()); } catch (e) { }
    const side = Math.ceil(Math.max(cut.l, cut.r) / sc), top = Math.ceil(Math.max(cut.t, cut.b) / sc);
    ins = { l: side, r: side, t: top, b: top };
    ui.width = W; ui.height = H; ui.style.width = (W * sc / dpr) + 'px'; ui.style.height = (H * sc / dpr) + 'px';
    hud.dirty = true;
  }

  // ---- input: floating joystick in UI pixels -> steer {x, y, mag}
  const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 }, keys = {};
  let moved = false, holding = false, point = null;   // point: the finger in the treat minigame
  const fingers = new Map();   // every finger down, by pointer id (the refuel can takes two)
  // the order of the day lives in core/dayflow.js; here only taps are forwarded
  const flow = game.flow;
  // pause menu on the pager, and the title screen after "exit to menu"
  const menu = { open: false, a: 0, page: 0, confirm: false, sel: 0, title: false, hasSave: false, settings: null };
  const SAVE_KEY = 'lawnseasons.save.v1';
  const store = { get() { try { return localStorage.getItem(SAVE_KEY); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(SAVE_KEY, v); return true; } catch (e) { return false; } } };
  const b64 = a => { let bin = ''; for (let i = 0; i < a.length; i += 8192) bin += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(bin); };
  const unb64 = s => { const bin = atob(s), c = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) c[i] = bin.charCodeAt(i); return c; };
  function saveGame() {
    const d = game.serialize(); d.cells = b64(d.cells);
    if (d.yard) d.yard = Object.assign({}, d.yard, { bits: b64(d.yard.bits) });
    store.set(JSON.stringify(d));
  }
  function loadGame() {
    const raw = store.get(); if (!raw) return false;
    try { const d = JSON.parse(raw); d.cells = unb64(d.cells); if (d.yard) d.yard.bits = unb64(d.yard.bits);
      game.restore(d); seed = d.seed; return true; } catch (e) { return false; }
  }
  menu.hasSave = !!store.get();
  // autosave (0.39): when the app goes to the background and every new morning, so closing the
  // app never loses the game, and New game always finds the save and asks first
  let played = false;
  function autosave() {
    if (menu.title || !played || !['mow', 'home', 'yard'].includes(game.modeName) || (game.job && game.job.replay)) return;
    try { saveGame(); menu.hasSave = true; } catch (e) { }
  }
  // what the save holds, for the "start a new game?" question: its day and money
  const saveInfo = () => { try { const d = JSON.parse(store.get()); return { day: (d.cal && d.cal.day) || 0, money: (d.cal && d.cal.money) || 0 }; } catch (e) { return { day: 0, money: 0 }; } };
  window.__back = () => { if (menu.settings) { if (menu.settings.page) menu.settings.page = null; else menu.settings = null; hud.dirty = true; return true; } if (menu.newAsk) { menu.newAsk = null; hud.dirty = true; return true; } if (menu.title) return false; if (game.modeName === 'treat') { B.modes.treat.leave(game); hud.dirty = true; return true; } if (game.modeName === 'repair') { B.modes.repair.leave(game); hud.dirty = true; return true; } if (game.modeName === 'catplay') { B.modes.catplay.leave(game); hud.dirty = true; return true; } if (game.modeName === 'pool') { B.modes.pool.leave(game); hud.dirty = true; return true; } if (game.modeName === 'tune') { B.modes.tune.leave(game); hud.dirty = true; return true; } if (flow.is('market')) { flow.closeMarket(); hud.dirty = true; return true; } if (flow.paused) { if (flow.is('board') && flow.overlay.board === 'wall') { flow.stayHome(); hud.dirty = true; } return true; } if (menu.confirm) menu.confirm = false; else { menu.open = !menu.open; menu.page = 0; } hud.dirty = true; return true; };
  window.__resume = () => sound.resume(); if (Q.get('shot')) window.__snd = sound;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { sound.pause(); autosave(); } else sound.resume(); });
  window.__pause = () => { sound.pause(); autosave(); if (!menu.title && !flow.paused && game.modeName !== 'treat' && (game.modeName === 'mow' || game.modeName === 'home' || game.modeName === 'yard')) { menu.open = true; menu.a = 1; menu.page = 0; hud.dirty = true; } };
  const paused = () => menu.open || menu.a > 0 || flow.paused;
  // the main menu plays a demo level behind itself; the autopilot mows it
  let pilot = null, demoSeed = 100, playSeed = seed;
  function enterTitle() {
    menu.title = true; menu.open = false; menu.a = 0; menu.confirm = false; playSeed = seed;
    demoSeed++; game.opts = { tall: false }; game.load(demoSeed); pilot = new B.Autopilot(game.level); moved = true; game.camera.shift = -2.6;
  }
  function leaveTitle() { game.camera.shift = 0; menu.title = false; pilot = null; moved = false; playSeed = seed; }
  function menuKey(id) {
    if (menu.confirm) {
      if (id === 'pgL' || id === 'pgR') menu.sel = 1 - menu.sel;
      else if (id === 'pgOK') { if (menu.sel === 0) { saveGame(); menu.hasSave = true; } menu.confirm = false; enterTitle(); }
    } else if (id === 'pgL') menu.page = (menu.page + 4) % 5;
    else if (id === 'pgR') menu.page = (menu.page + 1) % 5;
    else if (id === 'pgOK') {
      if (menu.page <= 1) menu.open = false;
      else if (menu.page === 2) { if (game.modeName === 'mow') game.setMode('mow'); menu.open = false; }
      else if (menu.page === 3) menu.settings = { from: 'pager' };
      else if (menu.page === 4) { menu.confirm = true; menu.sel = 0; }
    }
    hud.dirty = true;
  }
  const toUI = e => { const r = ui.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  ui.addEventListener('pointerdown', e => {
    const [x, y] = toUI(e);
    const b = hud.hit(x, y);
    sound.unlock(); if (b) sound.play('click');
    if (menu.settings) {   // the settings card sits over everything until "Done"
      if (b && b.startsWith('lang_')) { settings.lang = b.slice(5); hud.S = B.pickStrings(settings.lang); saveSettings(); }
      else if (b === 'vibro') { settings.vibro = !settings.vibro; saveSettings(); buzz(30); }
      else if (b === 'saver') { settings.saver = !settings.saver; saveSettings(); buzz(15); }
      else if (b === 'sound') { settings.sound = !settings.sound; sound.setOn(settings.sound); saveSettings(); }
      else if (b === 'setDone') menu.settings = null;
      else if (b === 'gfxOpen') menu.settings.page = 'gfx';
      else if (b === 'gfxBack') menu.settings.page = null;
      else if (b && b.startsWith('q_')) { settings.gfx = b.slice(2); saveSettings(); applyGfx(); }
      else if (b === 'shadows' || b === 'wind' || b === 'fx' || b === 'replays') { settings[b] = !settings[b]; saveSettings(); applyGfx(); }
      else if (b === 'shareLog') diag.share();
      hud.dirty = true; return;
    }
    if (game.modeName === 'pool') { if (b === 'poolDone') B.modes.pool.leave(game); else { point = { u: x / W, v: y / H }; holding = true; try { ui.setPointerCapture(e.pointerId); } catch (err) { } } hud.dirty = true; return; }
    if (game.modeName === 'catplay') { if (b === 'cpDone') B.modes.catplay.leave(game); else if (b === 'cpLaser' || b === 'cpBrush') B.modes.catplay.toy(game, b === 'cpLaser' ? 'laser' : 'brush'); else { point = { u: x / W, v: y / H }; holding = true; try { ui.setPointerCapture(e.pointerId); } catch (err) { } } hud.dirty = true; return; }
    if (game.modeName === 'repair') { if (b === 'rpDone') B.modes.repair.leave(game); else { point = { u: x / W, v: y / H }; holding = true; try { ui.setPointerCapture(e.pointerId); } catch (err) { } } hud.dirty = true; return; }
    if (game.modeName === 'tune') {   // the garage: rows of buttons, and rubbing the mower while washing
      if (b === 'tuneDone') B.modes.tune.leave(game);
      else if (b && b.startsWith('tune_')) { if (B.modes.tune.act(game, b.slice(5))) buzz(15); }
      else { point = { u: x / W, v: y / H }; holding = true; try { ui.setPointerCapture(e.pointerId); } catch (err) { } }
      hud.dirty = true; return;
    }
    if (game.modeName === 'refuel' && b === 'rfDone') { B.modes.refuel.finish(game); hud.dirty = true; return; }
    if (game.modeName === 'refuel') fingers.set(e.pointerId, { id: e.pointerId, u: x / W, v: y / H });
    if (game.modeName === 'treat' || game.modeName === 'refuel') { point = { u: x / W, v: y / H }; holding = true; try { ui.setPointerCapture(e.pointerId); } catch (err) { } return; }
    if (menu.title) {
      menu.toast = null;
      if (b === 'cont' && loadGame()) { played = true; leaveTitle(); }
      else if (menu.newAsk) {   // a new game over an existing save always asks first
        if (b === 'newYes') { const raw = store.get(); if (raw) try { localStorage.setItem(SAVE_KEY + '.bak', raw); } catch (e) { }   // the old save is kept aside, never just dropped
          menu.newAsk = null; leaveTitle(); flow.newGame(); seed = game.seed; played = true; }
        else if (b === 'newNo' || !b) menu.newAsk = null;
      }
      else if (b === 'new') { if (menu.hasSave || store.get() || played) menu.newAsk = saveInfo(); else { leaveTitle(); flow.newGame(); seed = game.seed; played = true; } }   // any save, or a game played this session: ask
      else if (b === 'settings') menu.settings = { from: 'title' };
      else if (b === 'quit') { try { window.GameApp && window.GameApp.quit(); } catch (e) { } }
      hud.dirty = true; return;
    }
    if (menu.open) { if (b && menu.a >= 0.99) menuKey(b); return; }
    if (b === 'pager' && (game.modeName === 'mow' || game.modeName === 'home' || game.modeName === 'yard') && !flow.paused) { stick.active = false; menu.open = true; menu.page = 0; hud.dirty = true; return; }
    if (flow.paused) {
      if (flow.is('calendar')) { flow.startDay(); autosave(); }
      else if (flow.is('story') && flow.overlay.card.type === 'name') { if (b && b.startsWith('kitName') && flow.nameKit(+b.slice(7))) buzz(20); }   // only a name button
      else if (flow.is('story')) flow.storyNext();   // any tap on a story card turns it
      else if (b === 'tear') flow.tear();
      else if (b === 'billList' || b === 'billBack') flow.billSheet(b === 'billList');
      else if (b && b.startsWith('tick_')) { if (flow.tick(b.slice(5))) buzz(10); }
      else if (b && b.startsWith('offer')) { if (flow.take(+b.slice(5))) moved = false; }
      else if (b === 'stay') flow.stayHome();
      else if (b === 'map') flow.openMap();
      else if (b === 'mapBack') flow.closeMap();
      else if (b && b.startsWith('mkBuy')) { if (flow.buyMower(+b.slice(5))) buzz(40); }
      else if (b === 'mkSell') { if (flow.sellMower()) buzz(30); }
      else if (b === 'mkClose') flow.closeMarket();
      else if (b && b.startsWith('mkTab_')) flow.marketTab(b.slice(6));
      else if (b && b.startsWith('mkGarden_')) { if (flow.buyGarden(b.slice(9))) buzz(15); }
      else if (b && b.startsWith('mkMove')) { if (flow.moveHome(+b.slice(6))) buzz(60); }
      else if (b && b.startsWith('mkPick')) flow.pickHome(+b.slice(6));
      else if (b === 'albumPrev' || b === 'albumNext') flow.albumPage(b === 'albumPrev' ? -1 : 1, hud.albumPer || 4);
      else if (b === 'albumBack') flow.closeAlbum();
      else if (b && b.startsWith('album_')) { if (flow.playAlbum(+b.slice(6))) { moved = true; buzz(15); } }
      else if (b === 'home') { flow.goHome(); moved = false; }
      seed = game.seed; hud.dirty = true; return;
    }
    if (b === 'more' || b === 'ctx_board') { stick.active = false; flow.openBoard(b === 'more' ? 'more' : 'wall'); hud.dirty = true; return; }
    // the photo album and the replay (core/album.js)
    if (b === 'album') { stick.active = false; flow.openAlbum(); hud.dirty = true; return; }
    if (b === 'keep') { if (B.album.keep(game)) { buzz(15); sound.play && sound.play('gift'); } hud.dirty = true; return; }
    if (b === 'replay') { B.album.start(game); moved = true; hud.dirty = true; return; }
    if (b === 'replaySkip') { B.album.stop(game); hud.dirty = true; return; }
    if (b === 'replayDone') { const R = game.job.replay; if (R && R.album) { game.replayBack(); seed = game.seed; moved = false; } else B.album.close(game); hud.dirty = true; return; }
    if (b === 'home') { flow.goHome(); seed = game.seed; moved = false; hud.dirty = true; return; }
    if (b === 'ctx_feed') { if (B.modes.home.feed(game)) buzz(20); hud.dirty = true; return; }
    if (b === 'ctx_market') { stick.active = false; flow.openMarket(); hud.dirty = true; return; }
    if (b === 'ctx_garage') { stick.active = false; B.modes.home.garage(game); hud.dirty = true; return; }
    if (b === 'ctx_calendar') { stick.active = false; flow.endDay(); hud.dirty = true; return; }
    if (b === 'ctx_style' && game.near) { if (B.modes.home.restyle(game, game.near.slice(6))) buzz(12); hud.dirty = true; return; }
    if (b === 'ctx_buy' && game.near) { if (B.modes.home.buy(game, game.near.slice(4))) buzz(30); hud.dirty = true; return; }
    if (b && b.startsWith('ctx_door:')) { B.modes[game.modeName].toggleDoor(game, b.slice(9)); buzz(15); hud.dirty = true; return; }
    if (b === 'ctx_mount' && B.modes[game.modeName].mount) { stick.active = false; B.modes[game.modeName].mount(game); hud.dirty = true; return; }
    if (b === 'ctx_getOff' && B.modes[game.modeName].getOff) { stick.active = false; B.modes[game.modeName].getOff(game); hud.dirty = true; return; }
    if (b === 'ctx_treat') { B.modes.home.treat(game); buzz(25); hud.dirty = true; return; }
    if (b === 'ctx_play') { B.modes.home.play(game); hud.dirty = true; return; }
    if (b === 'ctx_kit') { B.modes.home.petKit(game); hud.dirty = true; return; }
    if (b === 'ctx_uncle') { stick.active = false; flow.talkUncle(); hud.dirty = true; return; }
    if (b === 'drink') { if (B.comfort.drink(game)) buzz(20); hud.dirty = true; return; }
    if (b === 'ctx_cat') { B.modes.home.pet(game); hud.dirty = true; return; }
    // watering: set the sprinkler down / send the travelling one, pick it up; a free watering can stop any time
    if (b === 'wPlace' || b === 'wRun' || b === 'wTake') { if (B.water.act(game, b)) buzz(20); hud.dirty = true; return; }
    if (b === 'wStop' && game.job.phase === 'water') { B.water.finish(game); hud.dirty = true; return; }
    if (b === 'freeWater' && B.water.canFree(game)) { B.water.start(game, true); moved = true; hud.dirty = true; return; }
    if (b === 'otStay' || b === 'otStop') { stick.active = false; if (b === 'otStay' ? B.overtime.stay(game) : B.overtime.stop(game)) buzz(20); hud.dirty = true; return; }
    if (b === 'dismount') { stick.active = false; B.modes.mow.dismount(game); hud.dirty = true; return; }
    if (b === 'drift') { if (B.drift.act(game)) buzz(20); hud.dirty = true; return; }
    if (b === 'pool') { stick.active = false; game.pushMode('pool'); hud.dirty = true; return; }
    if (b === 'mount') { stick.active = false; B.modes.mow.mount(game); hud.dirty = true; return; }
    if (b === 'nitro') { B.modes.mow.nitro(game); hud.dirty = true; return; }
    if (b === 'borrow') { if (B.modes.mow.borrow(game)) game.pushMode('refuel'); stick.active = false; hud.dirty = true; return; }
    if (b === 'refuel') { stick.active = false; game.pushMode('refuel'); hud.dirty = true; return; }
    holding = true;
    const walking = game.modeName === 'home' || game.modeName === 'yard' || (game.modeName === 'mow' && (game.job.phase === 'play' || game.job.phase === 'water'));   // watering is on foot too
    if (!walking || stick.active) return;
    Object.assign(stick, { active: true, id: e.pointerId, ox: x, oy: y, x, y });
    try { ui.setPointerCapture(e.pointerId); } catch (err) { }
  });
  ui.addEventListener('pointermove', e => {
    if (fingers.has(e.pointerId)) { const [x, y] = toUI(e); fingers.set(e.pointerId, { id: e.pointerId, u: x / W, v: y / H }); }
    if ((game.modeName === 'treat' || game.modeName === 'refuel' || game.modeName === 'tune' || game.modeName === 'repair' || game.modeName === 'catplay' || game.modeName === 'pool') && holding) { const [x, y] = toUI(e); point = { u: x / W, v: y / H }; return; }
    if (!stick.active || e.pointerId !== stick.id) return;
    const [x, y] = toUI(e); stick.x = x; stick.y = y;
    const dx = x - stick.ox, dy = y - stick.oy, l = Math.hypot(dx, dy);
    if (l > 30) { stick.ox = x - dx / l * 30; stick.oy = y - dy / l * 30; }   // base follows the finger
  });
  const end = e => { fingers.delete(e.pointerId); holding = fingers.size > 0; if (e.pointerId === stick.id) { stick.active = false; hud.dirty = true; } };
  ui.addEventListener('pointerup', end); ui.addEventListener('pointercancel', end);
  addEventListener('keydown', e => {
    keys[e.key] = true;
    if (e.key === 'Escape' && !menu.title) { menu.open = !menu.open; menu.page = 0; menu.confirm = false; hud.dirty = true; }
    else if (menu.open && menu.a >= 0.99) { if (e.key === 'ArrowLeft') menuKey('pgL'); if (e.key === 'ArrowRight') menuKey('pgR'); if (e.key === 'Enter' || e.key === ' ') menuKey('pgOK'); }
  });
  addEventListener('keyup', e => { keys[e.key] = false; });
  addEventListener('resize', resize);
  function readInput() {
    let dx = 0, dy = 0;
    if (stick.active) { dx = stick.x - stick.ox; dy = stick.y - stick.oy; }
    if (keys.ArrowLeft) dx -= 30; if (keys.ArrowRight) dx += 30; if (keys.ArrowUp) dy -= 30; if (keys.ArrowDown) dy += 30;
    const len = Math.hypot(dx, dy), dead = 2, full = 26;
    const mag = len > dead ? Math.min(1, (len - dead) / (full - dead)) : 0;
    if (mag > 0 && !moved) { moved = true; hud.dirty = true; }
    return { steer: { x: dx, y: dy, mag }, hold: holding || !!keys[' '] || !!Q.get('hold'), point, fingers: game.modeName === 'refuel' ? [...fingers.values()].concat(testFingers) : [], aspect: W / H };
  }
  const buzz = ms => { if (!settings.vibro) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } };
  function handleEvents() {
    if (menu.title) { game.drainEvents(); return; }
    for (const e of game.drainEvents()) {
      sound.play(e.type);
      if (e.type === 'milestone') buzz(12);
      else if (e.type === 'chew') buzz(5);
      else if (e.type === 'strip') buzz(22);
      else if (e.type === 'done') { buzz(30); hud.dirty = true; }
      else if (e.type === 'finishing') { hud.dirty = true; buzz(40); }
      else if (e.type === 'flowers') buzz(40);
      else if (e.type === 'scythe') buzz(15);
      else if (e.type === 'near') hud.dirty = true;
      else if (e.type === 'purr') buzz(25);
      else if (e.type === 'lick') buzz(8);
      else if (e.type === 'cold' || e.type === 'sleepy') { buzz(30); hud.dirty = true; }
      else if (e.type === 'drinkTea' || e.type === 'drinkEnergy') { sound.play('fill'); hud.dirty = true; }
      else if (e.type === 'tooTall' || e.type === 'mount' || e.type === 'dismount') hud.dirty = true;
      else if (e.type === 'fuelEmpty' || e.type === 'spill') { buzz(60); hud.dirty = true; }
      else if (e.type === 'fuelLow' || e.type === 'refuelled') { buzz(20); hud.dirty = true; }
    }
  }

  resize(); applyGfx();
  // ---- debug hooks for screenshots: #demo=0.45 pre-mows rows, #done=1|2, #stick=1, #rec=1, #seed=N
  if (Q.get('roller')) game.inv.roller = 1;
  // #patdemo=0.6: mow that share of the pattern's lanes the right way (checks: all along, then across)
  if (Q.get('patdemo') && game.level.pattern) {
    const f = +Q.get('patdemo'), P = game.level.pattern, L = game.level.lawn, G = game.grass;
    const lanes = (n, w, along) => { for (let a = 0; a < Math.round(n * f); a++) { const c = -(along ? L.hx : L.hz) + (a + 0.5) * w, d = a & 1 ? 1 : -1, far = along ? L.hz : L.hx;
      for (let s = -far + 0.2; s <= far - 0.2; s += 0.09) along ? G.cutCircle(c, s, w / 2 + 0.06, 0, along ? d : 0, null) : G.cutCircle(s, c, w / 2 + 0.06, -d, 0, null); } };
    lanes(P.n, P.w, true); if (P.kind === 'checks') lanes(P.nz, P.wz, false);
    game.mower.place({ x: L.hx - 1.5, z: L.hz - 1.2, a: Math.PI }); game.camera.snap(game.mower.x, game.mower.z); moved = true;
  }
  if (Q.get('demo')) {
    const f = parseFloat(Q.get('demo')), L = game.level.lawn, rows = Math.ceil(L.hz * 2 / 1.1);
    for (let r = 0, n = Math.round(rows * f); r < rows && n > 0; r++, n--) {
      const z = -L.hz + 0.6 + r * 1.1, dir = r % 2 ? -1 : 1;
      for (let s = 0; s <= 260; s++) game.grass.cutCircle(dir > 0 ? -L.hx + 0.6 + s * 0.095 : L.hx - 0.6 - s * 0.095, z, 0.62, dir, 0, null);
    }
    if (Q.get('mx')) game.mower.place({ x: +Q.get('mx'), z: +Q.get('mz'), a: +(Q.get('ma') || 1.57) });
    game.camera.snap(game.mower.x, game.mower.z); moved = true;
  }
  // #water=hose|sprinkler|rover forces an order; #watering=0.4 jumps to the watering with that share wet; #wdev=placed|run puts the device down
  if (Q.get('watering')) {
    const G = game.grass; for (let k = 0; k < G.nx * G.nz; k++) if (!G.cells[k * 4 + 2]) { G.cells[k * 4] = 255; } G.cut = G.cuttable; G.dirty = true;
    if (Q.get('free')) { game.job.phase = 'done'; B.water.start(game, true); } else B.water.start(game, false);
    const f = +Q.get('watering'), L = game.level.lawn, W = game.job.water;
    for (let x = -L.hx; x < -L.hx + 2 * L.hx * f; x += 0.5) for (let z = -L.hz; z <= L.hz; z += 0.5) B.water.wet(game, x, z, 0.5, 255);
    B.water.progress(game);
    const wx = -L.hx + 2 * L.hx * f + 0.8; game.walker.place(wx, Q.get('wz') ? +Q.get('wz') : 0.5, +(Q.get('wa') || 1.57)); game.camera.snap(game.walker.x, game.walker.z); moved = true;
    if (Q.get('wdev') && W.dev) { B.water.act(game, Q.get('wdev') === 'run' ? 'wRun' : 'wPlace'); W.dev.spin = 0.8; }
    W.hose = [W.tap, { x: W.tap.x, z: L.hz - 1 }, { x: (W.tap.x + wx) / 2, z: 2.2 }, { x: wx - 1.5, z: 1.2 }];
    for (let i = 0; i < 90; i++) game.update(1 / 30, { steer: { x: 0, y: 0, mag: 0 } });
  }
  if (Q.get('thanks')) { game.job.thanks = true; }
  // #story=N: N days into the story (0 = the arrival, 7+ = the uncle has left); #card=intro|morning|evening|letter|bye shows its cards
  if (Q.get('story') !== null) { game.story = B.story.fresh(game.cal.day - +Q.get('story')); if (Q.get('read')) game.story.read = Q.get('read').split(','); if (Q.get('left')) game.story.left = true; }
  if (Q.get('dist')) game.districts = B.DISTRICTS.slice(0, +Q.get('dist')).map(D => D.id);   // debug: open districts
  if (Q.get('kit')) { game.kitten = { day: game.cal.day - +(Q.get('kitd') || 0), told: { home: true } }; if (Q.get('kit') !== '?') { game.kitten.name = Q.get('kit'); game.kitten.named = game.kitten.day; } }   // debug: a kitten at home, named or not
  if (Q.get('card')) { const c = Q.get('card'), k = +(Q.get('ci') || 0);
    const cards = c === 'helper' || c === 'sleptIn' || c === 'restDay' ? [{ type: 'note', key: c, i: 0 }] : c === 'intro' ? B.story.intro() : c === 'morning' ? B.story.morning(game) : c === 'evening' ? B.story.evening(game, +(Q.get('stars') || 5)) : c === 'chat' ? B.story.chat(game) : c === 'name' ? [{ type: 'name' }] : c === 'note' ? [{ type: 'letter', note: true, who: Q.get('who'), key: Q.get('key') }] : c === 'finale' ? B.districts.finale(game, { district: 'city' }) : c === 'district' ? [{ type: 'note', key: 'district', i: 0, district: Q.get('d') || 'riverside' }] : [];
    flow.show(cards.slice(k)); }
  if (Q.get('cold')) { game.job.comfort = +Q.get('cold'); game.job.coldTold = true; }
  if (Q.get('tea')) { game.inv.tea = +Q.get('tea'); game.inv.energy = +Q.get('tea'); }
  if (Q.get('done')) { game.job.phase = 'finishing'; game.job.t = 154; moved = true; }
  if (Q.get('done') === '2') { game.job.flowers = +(Q.get('flowers') || 0); if (Q.get('late')) game.day.frac = 0.99; game.job.payout = B.contract.payout(game.contract, { flowers: game.job.flowers, spills: +(Q.get('spills') || 0), borrowed: +(Q.get('borrowed') || 0), pattern: game.level.pattern ? +(Q.get('pscore') || 0.82) : undefined, endFrac: game.day.frac, done: Q.get('sunset') ? 0.73 : undefined }); if (Q.get('sunset')) { game.job.sunset = true; game.day.frac = 1; } game.grass.finishStep(1e9, null); game.job.phase = 'done'; game.job.doneT = 2; game.job.stars = +(Q.get('stars') || 4); game.camera.zoom = 1.55; game.camera.target = [0, 0, -0.4]; }
  // #foot=1: stand next to the tall patch with the scythe; #swing=0.5 freezes a swing
  if (Q.get('foot')) {
    const p = game.level.growth.patches[0];
    game.mower.place({ x: p.x + 0.4, z: p.z + p.r + 1.9, a: Math.PI }); B.modes.mow.dismount(game);
    game.walker.place(p.x - 0.3, p.z + p.r * 0.75, Math.PI);
    if (Q.get('cutx')) game.grass.scythe(p.x - 0.3, p.z + p.r * 0.75 + 0.3, 1.3, 0, -1, B.SCYTHE_TO_H, null);
    if (Q.get('swing')) game.walker.swing = +Q.get('swing');
    game.camera.snap(game.walker.x, game.walker.z); moved = true;
  }
  if (Q.get('settings')) menu.settings = { from: 'title', page: Q.get('settings') === 'gfx' ? 'gfx' : null };
  if (Q.get('menu')) { menu.open = true; menu.a = 1; menu.page = +Q.get('menu') - 1; if (Q.get('confirm')) menu.confirm = true; }
  if (Q.get('title') || !Q.get('shot')) { enterTitle(); if (Q.get('title')) menu.hasSave = Q.get('title') === '2'; if (Q.get('newask')) menu.newAsk = { day: 41, money: 318 }; if (Q.get('t')) for (let i = 0; i < +Q.get('t') * 30; i++) { game.mower.fuel = 1; game.update(1 / 30, { steer: pilot.steer(game.mower, 1 / 30) }); } }
  if (Q.get('model')) game.mower.model = Q.get('model');
  if (Q.get('fuel')) game.mower.fuel = +Q.get('fuel');
  if (Q.get('cans')) game.inv.cans = +Q.get('cans');
  if (Q.get('refuel')) game.pushMode('refuel');
  // #refuel=1&rf=u,v[,u2,v2] holds the can with one or two test fingers; #rfa=tilt sets the tilt directly
  const testFingers = Q.get('rf') ? Q.get('rf').split(';').map((p, i) => { const [u, v] = p.split(',').map(Number); return { id: 900 + i, u, v }; }) : [];
  if (Q.get('turbo')) game.job.turbo = 6;
  if (Q.get('heat')) { game.job.heat = +Q.get('heat'); game.job.stall = !!Q.get('stall'); }
  if (Q.get('day')) { game.cal.day = +Q.get('day'); game.load(seed); }
  if (Q.get('cal')) { flow.tear(); flow.overlay.t = +Q.get('cal'); }
  // #home=1 evening at the garage (#home=2 morning), #board=1 the morning board, #bill=1 the evening bill
  if (Q.get('style')) for (const kv of Q.get('style').split(',')) game.style[kv.replace(/\d+$/, '')] = +kv.match(/\d+$/)[0];   // #style=bed2,rug1
  // #gear=deluxe&paint=2&sticker=2&spoiler=1&engine=1&dirt=0.5&cond=0.7 your own machine; #tool=clientPush the job's mower
  if (Q.get('gear')) { game.gear = Object.assign(B.mowers.fresh(Q.get('gear'), +(Q.get('cond') || 1)), { paint: +(Q.get('paint') || 0), sticker: +(Q.get('sticker') || 0), spoiler: +(Q.get('spoiler') || 0), engine: +(Q.get('engine') || 0), dirt: +(Q.get('dirt') || 0), sharp: +(Q.get('sharp') || 1) }); if (!Q.get('home') && !Q.get('yard')) game.load(game.seed); }
  if (Q.get('tool')) { game.opts.offer = { tool: Q.get('tool'), base: 60, deadlineId: 'evening' }; game.load(game.seed); }
  // #ot=ask|stay|dark|stop: staying late (core/overtime.js), on a board job; #otf=1.1 how far into the dusk; #rest=1 a rest-day board
  if (Q.get('ot')) { const k = Q.get('ot'), idle = { steer: { x: 0, y: 0, mag: 0 } };
    if (!game.opts.offer) { game.opts.offer = { tool: 'own', base: 60, deadlineId: 'evening' }; game.load(game.seed); }
    if (Q.get('cutf')) { const L = game.level.lawn, f = +Q.get('cutf'); for (let z = -L.hz + 0.6; z < -L.hz + 2 * L.hz * f; z += 0.5) for (let x = -L.hx; x <= L.hx; x += 0.2) game.grass.cutCircle(x, z, 0.6, 1, 0, null); }
    game.day.frac = +(Q.get('sun') || 0.74); game.contract.deadline = game.day.frac; game.update(1 / 60, idle);
    if (k === 'stay' || k === 'dark') { B.overtime.stay(game); game.day.frac = +(Q.get('otf') || 1.08); game.day.step(0); }
    if (k === 'dark') { game.day.frac = B.DUSK; for (let i = 0; i < 30 && game.job.phase === 'play'; i++) game.update(1 / 60, idle); game.job.doneT = 2; }
    if (k === 'stayDone') { game.level.water = null; B.overtime.stay(game); game.day.frac = +(Q.get('otf') || 0.9); game.grass.finishStep(1e9, () => {}); game.grass.tallLeft = 0; for (let i = 0; i < 400 && game.job.phase !== 'done'; i++) game.update(1 / 60, idle); game.job.doneT = 2; }
    if (k === 'stop') { B.overtime.stop(game); game.job.doneT = 2; }
    moved = true; }
  if (Q.get('rest')) { game.rest = true; game.slept = 2; }
  if (Q.get('tier')) game.home = +Q.get('tier');
  if (Q.get('own')) for (const id of Q.get('own').split(',')) if (!game.owned.includes(id)) game.owned.push(id);
  if (Q.get('home')) { if (Q.get('earned')) { game.cal.money += +Q.get('earned'); game.cal.today = +Q.get('earned'); game.monthEarned = +Q.get('earned'); game.inv.cans = 0; } game.goHome(Q.get('home') === '2' ? 0.06 : 0.88); moved = !!Q.get('moved'); }
  if (Q.get('wx')) { game.walker.place(+Q.get('wx'), +Q.get('wz'), +(Q.get('wa') || Math.PI)); game.camera.snap(game.walker.x, game.walker.z); }
  if (Q.get('catx')) { game.cat.x = +Q.get('catx'); game.cat.z = +Q.get('catz'); game.cat.a = +(Q.get('cata') || 0.5); game.cat.t = 99; }
  if (Q.get('purr')) B.modes.home.pet(game);
  // debug: a finished board job with a mowed path, the result card with Album / Replay (#doneCard=1, stars by #stars5=1)
  if (Q.get('doneCard')) {
    const o = Object.assign({}, game.offers().find(x => !x.locked && x.kind === 'mow' && x.lawn), { water: null, pattern: null, pat: null }, Q.get('meet') ? { district: 'city' } : {}); if (Q.get('meet')) { game.story = game.story || B.story.fresh(game.cal.day - 30); game.story.left = true; game.story.done = false; } game.startJob(o); game.level.water = null; game.level.pattern = null;
    const hx = o.lawn.hx - 0.4, hz = o.lawn.hz - 0.4, P = []; let dir = 1;
    for (let x = -hx; x <= hx; x += 0.9, dir = -dir) for (let z = -hz; z <= hz; z += 0.45) P.push(Math.round(x * 20), Math.round(dir * z * 20));
    game.job.path = P; game.grass.finishStep(1e9, () => {}); game.grass.tallLeft = 0; if (Q.get('stars5')) game.job.flowers = 0;
    for (let i = 0; i < 400 && game.job.phase !== 'done'; i++) game.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } }); game.job.doneT = 2;
  }
  // debug: an album of serpentine-mowed lawns from today's board (#albumDemo=1), a replay at a point (#replayAt=0..1)
  if (Q.get('albumDemo') || Q.get('replayAt')) {
    game.album = game.offers().filter(o => o.kind === 'mow' && o.lawn).slice(0, 4).map((o, k) => {
      const hx = o.lawn.hx - 0.4, hz = o.lawn.hz - 0.4, path = []; let dir = 1;
      for (let x = -hx; x <= hx; x += 0.9, dir = -dir) for (let z = -hz; z <= hz; z += 0.45) path.push(Math.round(x * 20), Math.round(dir * z * 20));
      return { seed: o.seed, offer: JSON.parse(JSON.stringify(o)), day: game.cal.day - k * 9, stars: [5, 4, 5, 3][k], pay: o.base, r: 0.55, full: true, path };
    });
    if (Q.get('albumDemo')) flow.openAlbum();
    else { game.replay(game.album[0]); for (let i = 0, n = Math.round(+Q.get('replayAt') * 60 * B.album.PLAY); i < n; i++) game.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } }); }
  }
  if (Q.get('garden')) game.garden = Q.get('garden') === 'all' ? B.GARDEN.map(x => x.id) : Q.get('garden').split(',');
  if (Q.get('market')) flow.openMarket(Q.get('market'));
  if (Q.get('tune')) { B.modes.home.garage(game); if (Q.get('wash')) B.modes.tune.act(game, 'wash'); if (Q.get('repair')) B.modes.tune.act(game, Q.get('repair')); }
  if (Q.get('rep')) game.rep = +Q.get('rep');
  if (Q.get('helper')) game.helperS = { since: 0 };   // debug: Sam is already hired
  if (Q.get('deluxe')) game.gear = { id: 'deluxe', rented: false, cond: 1, sharp: 1, dirt: 0, paint: 0, sticker: 0, spoiler: 0, engine: 0, bought: {} };   // debug: your own big ride-on
  if (Q.get('tired')) { game.energy = 0.2; game.inv.energy = 0; }
  if (Q.get('board')) { flow.openBoard(Q.get('board') === '2' ? 'more' : 'morning'); if (Q.get('map')) flow.openMap(); }
  if (Q.get('treats')) game.inv.treats = +Q.get('treats');
  if (Q.get('doors')) { const d = Q.get('doors'); game.doors = { entry: d[0] === '1', garage: d[1] === '1' }; game.goHome(game.day.frac); }
  if (Q.get('yard')) { if (Q.get('ride')) game.mowerIn = 'yard'; game.goYard({ walker: [+(Q.get('ywx') || 0), +(Q.get('ywz') || 0), 0], mower: [+(Q.get('ywx') || 2.2), +(Q.get('ywz') || -1.6), 0] }, !!Q.get('ride')); moved = true; }
  // #catplay=laser|brush with #pu=&pv= a held finger; #joy= hearts filled
  if (Q.get('catplay')) { game.cat.x = +(Q.get('catx') || 0.5); game.cat.z = +(Q.get('catz') || 0.6); game.pushMode('catplay'); if (Q.get('catplay') !== 'laser') B.modes.catplay.toy(game, Q.get('catplay')); if (Q.get('pu')) { point = { u: +Q.get('pu'), v: +Q.get('pv') }; holding = true; } if (Q.get('joy')) game.catPlay.joy = +Q.get('joy'); }
  // #pool=1&poolgame=1: on foot beside the pool, the net out
  if (Q.get('poolgame') && game.level.pool) { const P = game.level.pool; game.control = 'foot'; game.walker.x = P.x; game.walker.z = P.z + P.hz + 0.7; if (Q.get('poolgame') === '1') game.pushMode('pool'); }
  if (Q.get('treatgame')) { game.inv.treats = Math.max(1, game.inv.treats || 0); game.cat.x = +(Q.get('catx') || 0.5); game.cat.z = +(Q.get('catz') || 0.6); game.pushMode('treat'); if (Q.get('pu')) { point = { u: +Q.get('pu'), v: +Q.get('pv') }; holding = true; } if (Q.get('eaten')) game.treatGame.eaten = +Q.get('eaten'); }
  if (Q.get('bill')) { flow.endDay(); for (const id of (Q.get('tick') || '').split(',')) if (id) flow.tick(id); }
  if (Q.get('cz')) { game.camera.near = +Q.get('cz'); game.camera.zoom = +Q.get('cz'); game.camera.snap(game.mower.x, game.mower.z); }
  if (Q.get('stick')) Object.assign(stick, { active: true, ox: W * 0.72, oy: H * 0.66, x: W * 0.72 + 14, y: H * 0.66 - 8 });

  // ---- heat diagnostics: every 10 s one CSV line (scene, fps, frame cost, quality, saver,
  // battery temperature, charge, thermal status) kept in localStorage; "Send heat log" in
  // Settings shares it as a file. The battery numbers come from the Android shell (GameApp).
  const diag = (() => {
    const KEY = 'lawnseasons.heat.v1', MAX = 3000, HEAD = 'time,scene,fps,frame_ms,quality,saver,battery_c,charge,charging,thermal,session_min,engine_heat';
    let lines = []; try { lines = (localStorage.getItem(KEY) || '').split('\n').filter(Boolean); } catch (e) { }
    const bat = () => { try { return window.GameApp && GameApp.battery ? JSON.parse(GameApp.battery()) : null; } catch (e) { return null; } };
    const t0 = Date.now(); let n = 0, work = 0, acc = 0;
    const push = l => { lines.push(l); if (lines.length > MAX) lines = lines.slice(-MAX); try { localStorage.setItem(KEY, lines.join('\n')); } catch (e) { } };
    const b0 = bat(); push('# start ' + new Date().toISOString() + ' ' + (b0 ? b0.model + ' sdk' + b0.sdk : navigator.userAgent.replace(/,/g, ' ')));
    const scene = () => menu.title ? 'title' : menu.settings ? 'settings' : menu.open ? 'menu' : flow.paused ? 'overlay-' + (flow.overlay && flow.overlay.kind) : game.modeName === 'mow' ? 'mow-' + game.job.phase + (game.control === 'foot' ? '-foot' : '') : game.modeName;
    return {
      // called once per drawn frame with its wall time and its cost
      frame(dt, ms) {
        n++; work += ms; acc += dt;
        if (acc < 10) return;
        const b = bat() || {}, d = new Date(), v = x => x === undefined || x === null ? '' : x;
        push([d.toTimeString().slice(0, 8), scene(), (n / acc).toFixed(1), (work / n).toFixed(1), qi, settings.saver ? 1 : 0, v(b.temp), v(b.level), b.charging ? 1 : 0, v(b.thermal), ((Date.now() - t0) / 60000).toFixed(1), (game.job.heat || 0).toFixed(2)].join(','));
        n = 0; work = 0; acc = 0;
      },
      share() {
        const csv = HEAD + '\n' + lines.join('\n') + '\n';
        if (window.GameApp && GameApp.shareLog) { GameApp.shareLog(csv); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'lawnseasons-heat-log.csv'; a.click();
      },
      get lines() { return lines; },
    };
  })();
  window.__diag = diag;

  let last = performance.now(), frames = 0, fpsT = 0, wall = 0;
  window.__fps = 0;
  // frame pacing: 60 only while actually mowing with the saver off; menus, home, the yard
  // and overlays run at 30 (half the GPU work, a cooler phone)
  let lastDraw = 0;
  // a world point on the HUD canvas (column-major view-projection from the last frame)
  const toHud = (x, y, z) => { const m = renderer.vp; if (!m) return null; const w = m[3] * x + m[7] * y + m[11] * z + m[15]; if (w <= 0) return null;
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * W, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 * H]; };
  const fast = () => !settings.saver && !paused() && !menu.title && game.modeName === 'mow' && game.job.phase === 'play';
  function frame(now) {
    if (!fast() && !Q.get('shot') && now - lastDraw < 30) { requestAnimationFrame(frame); return; }
    lastDraw = now;
    const w0 = performance.now();
    const dt = Q.get('rec') ? 1 / 12 : Math.min(0.05, (now - last) / 1000); last = now; wall += dt;
    if (!Q.get('calfreeze')) flow.step(dt);
    menu.a = Math.max(0, Math.min(1, menu.a + (menu.open ? dt : -dt) * 5));
    if (menu.title && pilot) {
      game.mower.fuel = 1;
      if (pilot.i >= pilot.pts.length || game.job.phase === 'done' && game.job.doneT > 3) { demoSeed++; game.load(demoSeed); pilot = new B.Autopilot(game.level); }
      game.update(dt, { steer: pilot.steer(game.mower, dt) }); readInput();
    } else if (!paused()) game.update(dt, readInput()); else readInput();
    handleEvents(); sound.frame(game, dt, menu.title || paused());
    renderer.render(game, QUALITY[qi][1]);
    hud.draw(ctx, { w: W, h: H, ins, progress: game.job && game.job.drift ? Math.min(1, game.job.progress || 0) : game.grass.progress, phase: game.job.phase, doneT: game.job.doneT, jobTime: game.job.t, pattern: game.level.pattern && game.modeName === 'mow' ? game.level.pattern.kind : null, contract: game.contract, payout: game.job.payout, fuel: game.mower.fuel, mode: game.modeName,
      drift: game.job && game.job.drift ? { stage: game.job.drift.stage, stageT: game.job.drift.stageT, ctx: game.job.drift.ctx, kind: game.job.drift.kind, kitten: game.job.drift.kitten } : null,
      ctx: game.job && game.job.drift && game.job.drift.ctx ? 'drift' : B.modes.mow.canDismount(game) ? 'dismount' : game.job.phase === 'play' && B.pool.near(game) ? 'pool' : (B.modes.mow.canMount(game) ? 'mount' : null), poolUI: game.poolUI, poolLeft: game.job && game.job.poolLeaves ? game.job.poolLeaves.length : 0,
      tallHint: game.job.tallHint > 0, foot: game.control === 'foot', tallLeft: game.grass.tallLeft, refuel: game.refuel, wall, menu, calUI: flow.is('calendar') ? flow.overlay : null, sunset: game.job.sunset, ot: game.job.ot || null, dark: !!game.job.dark, otPct: game.job.ot === 'ask' ? Math.floor(B.overtime.share(game) * 100) : 0, canMore: game.canTakeAnother, inv: game.inv, turbo: game.job.turbo, heat: game.job.heat || 0, stars: game.job.phase === 'done' ? game.job.stars : 0, stall: !!game.job.stall,
      sale: B.sale.active(game), saleDay: B.sale.isDay(game.cal.day), canRefuel: B.modes.mow.canRefuel(game), canNitro: game.modeName === 'mow' && B.modes.mow.canNitro(game), canBorrow: B.modes.mow.canBorrow(game),
      treatGame: game.treatGame, boardUI: flow.is('board') ? flow.overlay : null, storyUI: flow.is('story') ? flow.overlay.card : null, mapUI: flow.is('map') ? { open: B.districts.open(game), done: !!(game.story && game.story.done) } : null, kitName: B.story.kitName(game) || 'Ginger',
      comfort: B.comfort.kind(game) && (game.job.phase === 'play' || game.job.phase === 'water') ? { kind: B.comfort.kind(game), v: game.job.comfort || 0, n: game.inv[B.comfort.item(B.comfort.kind(game))] || 0 } : null, uncleFuel: game.job.uncleFuel && game.job.t < 6, dayUI: flow.is('bill') ? flow.overlay : null, near: game.near, style: game.style, kind: game.mower.kind, gear: game.gear, tuneUI: game.tuneUI, catPlay: game.catPlay, homeNote: game.homeNote && game.time - game.homeNoteT < 9 && game.modeName === 'home' ? game.homeNote : null, point, hold: holding,
      tunePrice: game.modeName === 'tune' ? { paint: 0, sticker: B.mowers.price(game, 'sticker'), spoiler: B.mowers.price(game, 'spoiler'), engine: B.mowers.price(game, 'engine'), fix: B.mowers.partsCost(game) } : null, repairUI: game.repairUI,
      gauge: game.modeName === 'mow' && game.mower.baseCut && !(game.job.drift && game.job.drift.kind === 'leaves') ? { sharp: game.mower.sharp, cond: game.mower.cond, eff: B.mowers.eff(game.mower) } : null,
      home: game.home || 0, mowerUI: toHud(game.mower.x, 0.9, game.mower.z), garden: game.garden || [], marketUI: flow.is('market') ? Object.assign({ rent: B.mowers.rentPrice(game), value: B.mowers.value(game.gear) }, flow.overlay) : null, money: game.cal.money, season: game.cal.season, moved,
      showHint: !moved && game.job.phase === 'play', doors: game.doors, settings: menu.settings ? { lang: (settings.lang === 'ru' || settings.lang === 'en' ? settings.lang : lang), vibro: settings.vibro, saver: settings.saver, sound: settings.sound, page: menu.settings.page, gfx: settings.gfx, shadows: settings.shadows, wind: settings.wind, fx: settings.fx } : null, stick: stick.active && (game.modeName === 'home' || game.modeName === 'yard' || (game.job.phase === 'play' || game.job.phase === 'water') && game.modeName === 'mow') ? stick : null,
      water: game.job.phase === 'water' && game.job.water ? { pct: game.job.water.pct, tool: game.job.water.tool, ctx: game.job.water.ctx || '', free: game.job.water.free, t: game.job.water.t } : null,
      has: { map: B.intro.has(game, 'map'), garden: B.intro.has(game, 'garden'), album: B.intro.has(game, 'album') }, replay: game.job && game.job.replay ? { end: game.job.replay.end, album: game.job.replay.album, pct: game.job.replay.i / Math.max(1, game.job.replay.path.length / 2 - 1) } : null, keep: B.album.can(game) ? (game.job.inAlbum ? 'in' : 'can') : null, canReplay: settings.replays !== false && B.album.can(game), albumUI: flow.is('album') ? { page: flow.overlay.page, list: game.album || [] } : null, freeWater: B.water.canFree(game), thanks: !!game.job.thanks, waterOrder: game.contract && game.contract.water ? game.contract.waterTool : null });
    frames++; fpsT += dt; diag.frame(dt, performance.now() - w0);
    if (fpsT > 2) {
      window.__fps = frames / fpsT; frames = 0; fpsT = 0;
      if (settings.gfx === 'auto' && window.__fps < (fast() ? 42 : 24) && wall > 3 && qi < QUALITY.length - 1 && !Q.get('shot')) { qi++; resize(); }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__btns = () => ({ treat: game.treatGame, list: hud.buttons, W, H, mode: game.modeName, overlay: flow.overlay && flow.overlay.kind, near: game.near, money: game.cal.money, date: game.cal.day });
  if (Q.get('shot')) { window.__game = game; window.__B = B; window.__hud = hud; window.__flow = flow; }
  window.__state = () => ({ state: game.job.phase, pct: game.grass.progress, seed, lawn: game.level.lawn, parts: game.particles.list.length });
})();
