// ui/hud.js — pixel UI on a small grid (w x h "UI pixels"). Draws through a
// minimal target: fillStyle, fillRect, clearRect, globalAlpha (a canvas 2D
// context here; a texture blitter in a Rust build). Returns hit areas.
B.Hud = class {
  constructor(font, strings) {
    this.font = font; this.S = strings; this.dirty = true; this.last = '';
    this.INK = '#f2efe6'; this.SHADE = 'rgba(22,20,36,0.85)'; this.PANEL = 'rgba(26,24,42,0.78)'; this.LINE = '#c9c5e6';
    this.buttons = [];
  }
  textW(s, sc) { let w = 0; for (const ch of s) { const g = this.font[ch] || this.font['?']; w += (g[0] + 1) * sc; } return w - sc; }
  text(t, s, x, y, sc, col, shadow) {
    if (shadow) this.text(t, s, x + sc, y + sc, sc, shadow, null);
    t.fillStyle = col;
    for (const ch of s) {
      const g = this.font[ch] || this.font['?'], rows = g[1];
      for (let r = 0; r < rows.length; r++) {
        const bits = rows[r]; if (!bits) continue;
        for (let i = 0; i < g[0]; i++) if (bits >> i & 1) t.fillRect(x + i * sc, y + r * sc, sc, sc);
      }
      x += (g[0] + 1) * sc;
    }
  }
  // 11 font rows: cap top at row 1, baseline after row 7
  textC(t, s, cx, top, sc, col, shadow) { this.text(t, s, Math.round(cx - this.textW(s, sc) / 2), Math.round(top - sc), sc, col, shadow); }
  panel(t, x, y, w, h, fill, line) {
    t.fillStyle = fill; t.fillRect(x + 1, y, w - 2, h); t.fillRect(x, y + 1, w, h - 2);
    t.fillStyle = line;
    t.fillRect(x + 1, y, w - 2, 1); t.fillRect(x + 1, y + h - 1, w - 2, 1);
    t.fillRect(x, y + 1, 1, h - 2); t.fillRect(x + w - 1, y + 1, 1, h - 2);
  }
  ring(t, cx, cy, r, col) { t.fillStyle = col; for (let a = 0; a < 360; a += 3) { const q = a * Math.PI / 180; t.fillRect(Math.round(cx + Math.cos(q) * r), Math.round(cy + Math.sin(q) * r), 1, 1); } }
  disc(t, cx, cy, r, col) { t.fillStyle = col; for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); t.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); } }
  // a pixel coin: the game's money
  coin(t, x, y) {
    this.disc(t, x + 3, y + 3, 3, '#a8782a'); this.disc(t, x + 3, y + 3, 2, '#e2b84a');
    t.fillStyle = '#f6e3a4'; t.fillRect(x + 2, y + 2, 1, 2);
  }
  // "label ... value (coin)" across a card row
  money(t, label, v, x, w, y, col, sign) {
    this.text(t, label, x, y - 1, 1, col, null);
    const s = (sign && v > 0 ? '+' : '') + v;
    this.text(t, s, x + w - 9 - this.textW(s, 1), y - 1, 1, col, null);
    this.coin(t, x + w - 7, y);
  }
  // a red petrol can, 7x8 UI pixels
  can(t, x, y) {
    const R = '#c4553f', D = '#7e2f28', H = '#e88a6a';
    t.fillStyle = D; t.fillRect(x + 1, y, 3, 1); t.fillRect(x + 5, y, 1, 2);
    t.fillStyle = R; t.fillRect(x, y + 1, 6, 7); t.fillRect(x + 6, y + 2, 1, 5);
    t.fillStyle = H; t.fillRect(x + 1, y + 2, 1, 4);
    t.fillStyle = D; t.fillRect(x + 2, y + 3, 3, 1); t.fillRect(x + 2, y + 5, 3, 1);
  }
  // a small blue nitro bottle; glows while the turbo runs
  nos(t, x, y, on, time) {
    t.fillStyle = '#2d4f86'; t.fillRect(x, y + 2, 5, 8);
    t.fillStyle = on && (time * 8 | 0) % 2 ? '#9fd0ff' : '#5f8fd8'; t.fillRect(x + 1, y + 3, 1, 6);
    t.fillStyle = '#c9c5e6'; t.fillRect(x + 1, y, 3, 2);
    t.fillStyle = '#e8a48c'; t.fillRect(x, y + 5, 5, 1);
  }
  // can + 5 segments; low fuel blinks
  fuelGauge(t, x, y, f, blink) {
    this.can(t, x, y);
    for (let i = 0; i < 5; i++) {
      const on = f > i * 0.2 + 0.02;
      t.fillStyle = on ? (f < 0.25 ? (blink ? '#f08a6a' : '#b8524a') : '#e2b84a') : 'rgba(255,255,255,0.22)';
      t.fillRect(x + 10 + i * 5, y + 2, 4, 5);
    }
  }
  // filled rectangle with pixel-rounded corners (r = 1..4)
  round(t, x, y, w, h, r, col) {
    const cut = [[0], [1], [2, 1], [3, 1, 1], [4, 2, 1, 1]][Math.min(4, r)] || [0];
    t.fillStyle = col;
    for (let i = 0; i < h; i++) {
      const k = i < r ? cut[i] : (i >= h - r ? cut[h - 1 - i] : 0);
      t.fillRect(x + k, y + i, w - 2 * k, 1);
    }
  }
  // the gardener's little pager: dark plastic, green LCD with the client's order
  pager(t, x, y, w, h, time, menu) {
    this.round(t, x + 1, y + 2, w, h, 4, 'rgba(20,18,30,0.35)');
    this.round(t, x, y, w, h, 4, '#24232c');
    this.round(t, x, y, w, h - 2, 4, '#3d3c48');
    this.round(t, x + 2, y + 1, w - 4, 1, 1, '#5a5966');
    const lb = menu ? 25 : 12;
    this.round(t, x + 5, y + 3, w - 10, h - lb, 2, '#1c2018');               // screen frame
    this.round(t, x + 6, y + 4, w - 12, h - lb - 2, 1, '#a9b97c');           // LCD
    t.fillStyle = 'rgba(255,255,255,0.18)'; t.fillRect(x + 7, y + 5, w - 14, 1);
    // three rubber buttons and a small LED
    if (!menu) {
      for (let i = 0; i < 3; i++) this.round(t, x + 8 + i * 10, y + h - 7, 7, 3, 1, i === 1 ? '#c8644e' : '#6b6a78');
    } else {   // big rubber keys: back, OK, forward
      const kw = 22, ky = y + h - 11, xs = [x + 12, x + w / 2 - kw / 2, x + w - 12 - kw];
      xs.forEach((kx, i) => {
        this.round(t, kx, ky, kw, 8, 2, '#1c1b22'); this.round(t, kx, ky - 1, kw, 8, 2, i === 1 ? '#c8644e' : '#6b6a78');
        t.fillStyle = '#f2efe6'; const cx = kx + kw / 2, cy = ky + 3;
        if (i === 1) t.fillRect(cx - 1, cy - 1, 3, 3);
        else for (let k = 0; k < 3; k++) t.fillRect(i === 0 ? cx - 1 + k : cx + 1 - k, cy - k, 1, 1 + 2 * k);
      });
    }
    t.fillStyle = (time * 1.2 | 0) % 2 ? '#7fd36a' : '#3f6a36'; t.fillRect(x + w - 9, y + h - (menu ? 15 : 6), 2, 2);
  }
  // the client's job card: cream paper on a little wooden clipboard with a clip
  clipboard(t, x, y, w, h) {
    this.round(t, x + 1, y + 2, w, h, 4, 'rgba(20,18,30,0.35)');           // soft drop shadow
    this.round(t, x, y, w, h, 4, '#8a5a36');
    this.round(t, x + 1, y + 1, w - 2, 1, 1, '#a8744a');
    this.round(t, x + 4, y + 5, w - 8, h - 9, 2, '#f0e4c4');
    t.fillStyle = '#e2d4ae'; t.fillRect(x + 6, y + h - 6, w - 12, 1);
    const cx = Math.round(x + w / 2);
    this.round(t, cx - 10, y - 2, 20, 7, 2, '#7a7f86');
    this.round(t, cx - 9, y - 1, 18, 2, 1, '#c3c7cc');
    t.fillStyle = '#4a4e55'; t.fillRect(cx - 3, y + 1, 6, 1);
  }
  // a piece of the mower's red bodywork with four screws, the gauge sits in it
  dashboard(t, x, y, w, h) {
    this.round(t, x + 1, y + 2, w, h, 4, 'rgba(20,18,30,0.35)');
    this.round(t, x, y, w, h, 4, '#7c3128');
    this.round(t, x, y, w, h - 2, 4, '#a4483a');
    this.round(t, x + 2, y + 1, w - 4, 2, 1, '#c8644e');
    for (const [sx, sy] of [[x + 5, y + 5], [x + w - 7, y + 5], [x + 5, y + h - 8], [x + w - 7, y + h - 8]]) {
      t.fillStyle = '#e6d8b0'; t.fillRect(sx, sy, 2, 2); t.fillStyle = '#6a2a22'; t.fillRect(sx + 1, sy + 1, 1, 1);
    }
  }
  // round fuel dial: chrome bezel, cream face, E..F arc with a red reserve, needle on a hub
  gasGauge(t, cx, cy, f, blink, R = 14) {
    const px = (x, y, c) => { t.fillStyle = c; t.fillRect(Math.round(x), Math.round(y), 1, 1); };
    this.disc(t, cx + 1, cy + 2, R + 3, 'rgba(20,18,30,0.35)');          // soft shadow
    this.disc(t, cx, cy, R + 3, '#7c3128');                               // mower-red bezel
    this.disc(t, cx, cy, R + 2, '#a4483a');
    this.disc(t, cx, cy, R + 1, '#d8d6cc');                               // chrome ring
    this.disc(t, cx, cy, R, '#f3ead0');                                   // cream face
    const A0 = Math.PI * 1.2, A1 = -Math.PI * 0.2, ang = k => A0 + (A1 - A0) * k;
    for (let k = 0; k <= 1.001; k += 0.012) {
      const q = ang(k), col = k < 0.25 ? (blink ? '#e0583e' : '#b8443a') : '#3b3050';
      px(cx + Math.cos(q) * (R - 2), cy - Math.sin(q) * (R - 2), col);
      if (k < 0.25) px(cx + Math.cos(q) * (R - 3), cy - Math.sin(q) * (R - 3), col);
    }
    for (let i = 0; i <= 4; i++) { const q = ang(i / 4); for (let r = R - 5; r <= R - 3; r++) px(cx + Math.cos(q) * r, cy - Math.sin(q) * r, '#3b3050'); }
    this.text(t, 'E', cx - R + 3, cy + 2, 1, '#b8443a', null);
    this.text(t, 'F', cx + R - 7, cy + 2, 1, '#3b3050', null);
    const q = ang(Math.max(0, Math.min(1, f)));
    for (let r = -1; r <= R - 4; r += 0.5) px(cx + Math.cos(q) * r, cy - Math.sin(q) * r, '#c0392b');
    this.disc(t, cx, cy, 2, '#3b3050'); px(cx, cy, '#d8d6cc');
  }
  // a message line over the bottom of the play screen: two lines if it does not fit the width
  // (the second stays where one would be); only the first message for a row is shown
  say(t, s, cx, top, col, W) {
    if (!s) return; this._said = this._said || {}; if (this._said[top]) return; this._said[top] = true;
    const max = W - 16;
    if (this.textW(s, 1) <= max) { this.textC(t, s, cx, top, 1, col, this.SHADE); return; }
    const words = s.split(' '); let best = null;
    for (let k = 1; k < words.length; k++) { const a = words.slice(0, k).join(' '), b = words.slice(k).join(' '), w = Math.max(this.textW(a, 1), this.textW(b, 1)); if (!best || w < best.w) best = { a, b, w }; }
    if (!best) { this.textC(t, s, cx, top, 1, col, this.SHADE); return; }
    this.textC(t, best.a, cx, top - 11, 1, col, this.SHADE); this.textC(t, best.b, cx, top, 1, col, this.SHADE);
  }
  button(t, id, label, cx, y, w, primary) {
    const x = Math.round(cx - w / 2), h = 20;
    this.panel(t, x, y, w, h, primary ? '#e2b84a' : 'rgba(255,255,255,0.08)', primary ? '#f3dc9a' : this.LINE);
    this.textC(t, label, cx, y + 7, 1, primary ? '#2a2438' : this.INK, null);
    this.buttons.push({ id, x, y, w, h });
  }
  static fmtTime(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // view = { w, h, progress, phase, doneT, jobTime, showHint, stick: {ox,oy,x,y}|null }
  // the HUD keeps clear of a camera cutout (and the rounded corners): v.ins = the unsafe strips
  // on each side in UI pixels. Everything is drawn into the safe rectangle; full-screen shades
  // still cover the strips. Close-ups that line up with the 3D picture are drawn full-screen.
  draw(t, v) {
    const raw = ['refuel', 'repair', 'treat', 'catplay', 'pool', 'tune'].includes(v.mode) && !(v.menu && v.menu.title);
    const I = this.ins = raw || !v.ins ? { l: 0, t: 0, r: 0, b: 0 } : v.ins;
    this.fullW = v.w; this.fullH = v.h; this._drew = false;
    if (I.l || I.t || I.r || I.b) {
      const sh = p => p && (Array.isArray(p) ? [p[0] - I.l, p[1] - I.t] : Object.assign({}, p, { ox: p.ox - I.l, oy: p.oy - I.t, x: p.x - I.l, y: p.y - I.t }));
      v = Object.assign({}, v, { w: v.w - I.l - I.r, h: v.h - I.t - I.b, stick: sh(v.stick), mowerUI: sh(v.mowerUI) });
    }
    this.drawInner(t, v);
    t.setTransform(1, 0, 0, 1, 0, 0);
    if (this._drew && (I.l || I.t)) for (const b of this.buttons) { b.x += I.l; b.y += I.t; }
  }
  drawInner(t, v) {
    const pct = Math.min(100, Math.floor(v.progress * 100));
    const low = v.fuel < 0.25, blink = low && (v.wall * 2.5 | 0) % 2 === 0;
    if (v.settings || v.calUI || v.boardUI || v.dayUI || v.mode === 'home' || v.mode === 'yard' || v.mode === 'treat' || v.mode === 'catplay' || v.mode === 'pool') this.dirty = true;
    const key = [JSON.stringify(v.menu || 0), pct, v.phase, v.showHint, v.w, v.h, v.contract && v.contract.base, Math.ceil(v.fuel * 5), v.fuel > 0, blink, v.mode, v.ctx, !!v.tallHint, v.foot, !!v.tallLeft, JSON.stringify(v.inv), v.turbo > 0 ? (v.wall * 8 | 0) : 0, v.canRefuel, v.canNitro, v.canBorrow, v.sale, Math.round(v.heat * 34), v.stall ? (v.wall * 3 | 0) : -1, v.heat > 0.15 && v.mowerUI ? (v.mowerUI[0] >> 1) + ':' + (v.mowerUI[1] >> 1) : 0, v.pattern && v.jobTime < 9, v.gauge ? Math.round(v.gauge.sharp * 30) + ':' + Math.round(v.gauge.cond * 30) + ':' + Math.round(v.gauge.eff * 100) : 0, v.water ? Math.round(v.water.pct * 100) + v.water.ctx + (v.water.t < 7) : 0, v.thanks, v.comfort ? v.comfort.kind + Math.round(v.comfort.v * 30) + ':' + v.comfort.n : 0, !!v.uncleFuel].join();
    if (!this.dirty && key === this.last && !v.stick && v.phase !== 'done' && v.mode !== 'refuel' && v.mode !== 'tune' && v.mode !== 'repair') return;
    this.last = key; this.dirty = false; this.buttons = []; this._drew = true; this._said = {};
    const W = v.w, H = v.h;
    t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, this.fullW, this.fullH); t.translate(this.ins.l, this.ins.t);
    if (v.menu && v.menu.title) { this.drawTitle(t, v, W, H); if (v.settings) this.drawSettings(t, v, W, H); return; }
    if (v.storyUI) { if (v.mode === 'home' || v.mode === 'yard') this.drawHome(t, Object.assign({}, v, { near: null, homeNote: null, showHint: false, moved: true }), W, H); this.buttons = []; this.drawStory(t, v, W, H); return; }   // the story over the scene
    if (v.settings) { this.drawSettings(t, v, W, H); return; }
    if (v.calUI) { this.drawCalendar(t, v, W, H); return; }
    if (v.dayUI) { this.drawDayEnd(t, v, W, H); return; }
    if (v.mapUI) { this.drawMap(t, v, W, H); return; }
    if (v.albumUI) { this.drawAlbum(t, v, W, H); return; }
    if (v.boardUI) { this.drawBoard(t, v, W, H); return; }
    if (v.marketUI) { this.drawMarket(t, v, W, H); return; }
    if (v.mode === 'repair' && v.repairUI) { this.drawRepair(t, v, W, H); return; }
    if (v.mode === 'tune' && v.tuneUI) { this.drawTune(t, v, W, H); return; }
    if (v.mode === 'treat' && v.treatGame) { this.drawTreat(t, v, W, H); return; }
    if (v.mode === 'catplay' && v.catPlay) { this.drawCatPlay(t, v, W, H); return; }
    if (v.mode === 'pool' && v.poolUI) { this.drawPool(t, v, W, H); return; }
    if (v.mode === 'home' || v.mode === 'yard') { this.drawHome(t, v, W, H); return; }
    // two equal corner pieces: the client's job card on a clipboard (left) and the
    // mower's own dashboard with its fuel dial (right)
    const M = 6, py = M + 2, PH = 42;
    const PW = Math.max(86, v.contract ? Math.max(this.textW(this.S.by[v.contract.deadlineId], 1) + 22, this.textW(v.water ? this.S.waterPct + ' 100%' : '100%', 1) + this.textW(String(v.contract.base), 1) + 40) : 0), lx = M;
    const M2 = v.menu || {}, menuA = M2.a || 0;
    // when the job's card comes up the corner pieces step back (the card is all that matters then)
    const corners = v.phase === 'done' && v.doneT > 1.0 ? Math.max(0, 1 - (v.doneT - 1.0) * 3) : 1;
    t.globalAlpha = corners;
    if (corners > 0) this.buttons.push({ id: 'pager', x: lx, y: py, w: PW, h: PH });
    if (menuA <= 0) {
      this.pager(t, lx, py, PW, PH, v.wall);
      const LCD = '#2c3a24', tx = lx + 10, rr = lx + PW - 10;
      const wp = v.water ? Math.floor(v.water.pct * 100) : 0;   // while watering the pager counts the water
      this.text(t, v.water ? this.S.waterPct + ' ' + wp + '%' : pct + '%', tx, py + 6, 1, LCD, null);
      if (v.contract) {
        const c = v.contract, s2 = String(c.base), cw = this.textW(s2, 1);
        this.text(t, s2, rr - 8 - cw, py + 6, 1, LCD, null);
        this.disc(t, rr - 3, py + 10, 3, LCD); this.disc(t, rr - 3, py + 10, 1, '#a9b97c');
        this.text(t, this.S.by[c.deadlineId], tx, py + 16, 1, LCD, null);
      }
      const bw = PW - 20, fill = Math.round(bw * (v.water ? wp : pct) / 100);   // thin segmented progress line
      t.fillStyle = 'rgba(44,58,36,0.25)'; t.fillRect(tx, py + 25, bw, 2);
      t.fillStyle = LCD; for (let i = 0; i < fill; i += 2) t.fillRect(tx + i, py + 25, 1, 2);
    }
    // the mower's fuel dial: just a small round gauge in the corner
    const GR = 14, gx = W - M - GR - 10, gy = py + GR + 3, rx = gx - 20, PWg = 40;
    this.gasGauge(t, gx, gy, v.fuel, blink, GR);
    // what is in the trunk: cans (refuel) and nitro shots (turbo), under the dial
    const inv = v.inv || { cans: 0, nitro: 0 }, iy = gy + GR + 8;
    // two equal groups (icon, gap, count) centred under the dial with a clear space between them
    const cs = 'x' + inv.cans, ns = 'x' + inv.nitro, g1 = 7 + 3 + this.textW(cs, 1), g2 = 5 + 3 + this.textW(ns, 1), gap = 8;
    const ix = Math.round(gx - (g1 + gap + g2) / 2), nx = ix + g1 + gap;
    this.can(t, ix, iy); this.text(t, cs, ix + 10, iy, 1, inv.cans ? this.INK : '#e8a48c', this.SHADE);
    this.nos(t, nx, iy - 1, v.turbo > 0, v.wall); this.text(t, ns, nx + 8, iy, 1, inv.nitro ? this.INK : 'rgba(242,239,230,0.5)', this.SHADE);
    // the machine's state under the trunk: blade sharpness, engine condition, and what they
    // make of the work (efficiency = cut width x speed against a new machine)
    const chipW = 74, chipX = W - M - chipW;   // the machine and drink chips: one column, flush with the right margin
    if (v.gauge && v.mode === 'mow' && v.phase === 'play') this.mowerChip(t, chipX, iy + 12, v.gauge, chipW);
    // winter cold / night sleepiness: the drink you brought and how near the meter is to the mark;
    // tap the chip to drink (core/story.js B.comfort)
    if (v.comfort && v.mode === 'mow') {
      const cy2 = iy + 12 + (v.gauge && v.phase === 'play' ? 40 : 0), r = this.comfortChip(t, chipX, cy2, v.comfort, chipW);
      if (v.comfort.n > 0) this.buttons.push({ id: 'drink', x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 });
    }
    // two touch zones that never overlap: the dial and the can (refuel) on the left of the
    // split, the nitro shot on the right of it (a finger on the line between goes to the nearer)
    const split = Math.round(nx - gap / 2), iy0 = gy + GR + 2, iy1 = Math.min(H, iy + 14);
    if (v.mode === 'mow' && v.canNitro) this.buttons.push({ id: 'nitro', x: split, y: iy0, w: Math.min(W, nx + g2 + 6) - split, h: iy1 - iy0 });
    if (v.canRefuel) {
      this.buttons.push({ id: 'refuel', x: gx - GR - 6, y: py - 2, w: 2 * GR + 12, h: iy0 - (py - 2) });   // the dial
      this.buttons.push({ id: 'refuel', x: ix - 6, y: iy0, w: split - (ix - 6), h: iy1 - iy0 });            // the can under it
    }
    // engine thermometer beside the mower, only while the engine is warm; red at the top
    if (v.mode === 'mow' && v.phase === 'play' && !v.foot && v.heat > 0.15) {
      const P = v.mowerUI, bh = 18, bx = Math.round(P ? Math.min(W - 8, P[0] + 18) : W / 2 + 34), by = Math.round(P ? Math.max(4, P[1] - bh / 2) : H * 0.56), f = Math.round(bh * v.heat), c = v.heat > 0.8 ? '#d8553f' : '#e2b84a';
      t.fillStyle = 'rgba(26,24,42,0.8)'; t.fillRect(bx - 1, by - 1, 4, bh + 2); this.disc(t, bx + 1, by + bh + 2, 3, 'rgba(26,24,42,0.8)'); this.disc(t, bx + 1, by + bh + 2, 2, c);
      t.fillStyle = v.stall && (v.wall * 3 | 0) % 2 ? '#f3dc9a' : c; t.fillRect(bx, by + bh - f, 2, f);
      if (v.stall) this.say(t, this.S.stall, W / 2, H - 52, this.INK, W);
    }
    // an empty tank says so in the middle and points at the gauge
    if (v.mode === 'mow' && v.phase === 'play' && v.fuel <= 0) {
      this.say(t, this.S.empty, W / 2, H - 52, this.INK, W);
      if (v.canBorrow) { this.say(t, this.S.noCans, W / 2, H - 66, '#e8a48c', W); this.button(t, 'borrow', this.S.borrow + ' -10', W / 2, H - 38, Math.max(190, this.textW(this.S.borrow + ' -10', 1) + 20), true); }
      else this.say(t, this.S.tapGauge, W / 2, H - 38, '#f3dc9a', W);
    }
    // on foot / off the mower: one context button at the bottom centre
    if (v.mode === 'mow' && v.phase === 'play' && v.fuel > 0) {
      const push = v.kind === 'push', off = push ? this.S.letGo : this.S.getOff, on = push ? this.S.takeMower : this.S.getOn;
      if (v.ctx === 'dismount') this.button(t, 'dismount', off, W / 2, H - 38, Math.max(96, this.textW(off, 1) + 20), true);
      else if (v.ctx === 'drift' && v.drift) { const lb = this.S[v.drift.ctx]; this.button(t, 'drift', lb, W / 2, H - 38, Math.max(96, this.textW(lb, 1) + 20), true); }
      else if (v.ctx === 'pool') this.button(t, 'pool', this.S.poolBtn, W / 2, H - 38, Math.max(96, this.textW(this.S.poolBtn, 1) + 20), true);
      else if (v.ctx === 'mount') this.button(t, 'mount', on, W / 2, H - 38, Math.max(96, this.textW(on, 1) + 20), true);
      const K = v.drift && v.drift.kitten, kmsg = K && K.found && K.t < 6 ? this.S.kittenFound : K && K.heard && !K.found ? this.S.kittenHeard : null;
      if (kmsg) this.say(t, kmsg, W / 2, v.ctx ? H - 52 : H - 22, '#f3dc9a', W);
      else if (v.comfort && v.comfort.v >= B.comfort.COLD) { const S = this.S, w = v.comfort.kind === 'night'; this.say(t, v.comfort.n > 0 ? (w ? S.sleepy : S.cold) : (w ? S.sleepyNo : S.coldNo), W / 2, v.ctx ? H - 52 : H - 22, v.comfort.n > 0 ? '#f3dc9a' : '#e8a48c', W); }
      else if (v.drift && v.drift.stageT < 6) this.say(t, this.S.stageHint[v.drift.stage], W / 2, v.ctx ? H - 52 : H - 22, this.INK, W);
      else if (v.pattern && v.jobTime < 9) this.say(t, this.S.patternHint[v.pattern], W / 2, v.ctx ? H - 52 : H - 22, '#f3dc9a', W);
      else if (v.showHint) { }
      else if (v.uncleFuel) this.say(t, this.S.uncleFuel, W / 2, v.ctx ? H - 52 : H - 22, '#f3dc9a', W);
      else if (v.tallHint && !v.stall && v.ctx !== 'mount') this.say(t, this.S.tooTall, W / 2, H - 52, this.INK, W);
      else if (v.foot && v.ctx !== 'mount' && !v.tallLeft) this.say(t, this.S.back, W / 2, H - 52, this.INK, W);
    }
    t.globalAlpha = 1;
    // watering: one context button (set the sprinkler down, send the travelling one, pick it up),
    // the tool's hint for the first seconds, and "Finish" at the top when it is a free favour
    if (v.mode === 'mow' && v.water) {
      const id = v.water.ctx, lb = id ? this.S[id] : null;
      const st = v.water.free ? this.S.wStop : null, bw = Math.max(96, lb ? this.textW(lb, 1) + 20 : 0, st ? this.textW(st, 1) + 20 : 0);
      if (lb && st) { this.button(t, 'wStop', st, W / 2 - bw / 2 - 4, H - 38, bw, false); this.button(t, id, lb, W / 2 + bw / 2 + 4, H - 38, bw, true); }   // a pair, as in the dialogs
      else if (lb) this.button(t, id, lb, W / 2, H - 38, bw, true);
      else if (st) this.button(t, 'wStop', st, W / 2, H - 38, bw, false);
      if (v.water.t < 7) this.say(t, this.S.waterHint[v.water.tool], W / 2, lb || st ? H - 52 : H - 22, '#bcdcf2', W);
    }
    if (v.mode === 'refuel' && v.refuel) this.drawRefuel(t, v, W, H);
    if (v.menu && v.menu.title) { this.drawTitle(t, v, W, H); return; }
    if (menuA > 0) { this.drawMenu(t, v, W, H, { x: lx, y: py, w: PW, h: PH }); return; }
    if (v.showHint && !v.stall && !v.tallHint && !(v.comfort && v.comfort.v >= B.comfort.COLD) && !v.uncleFuel && v.mode !== 'refuel' && !(v.pattern && v.jobTime < 9) && !(v.drift && (v.drift.stageT < 6 || v.drift.kitten && (v.drift.kitten.heard && !v.drift.kitten.found || v.drift.kitten.found && v.drift.kitten.t < 6)))) this.say(t, this.S.hint, W / 2, v.ctx && v.mode === 'mow' ? H - 52 : H - 20, this.INK, W);   // above the context button when there is one
    if (v.stick) {
      const s = v.stick; this.ring(t, s.ox, s.oy, 22, 'rgba(244,241,230,0.55)');
      let dx = s.x - s.ox, dy = s.y - s.oy; const l = Math.hypot(dx, dy);
      if (l > 22) { dx *= 22 / l; dy *= 22 / l; }
      this.disc(t, s.ox + dx, s.oy + dy, 7, 'rgba(244,241,230,0.8)');
    }
    // core/overtime.js: the client's time has come and the lawn is not done: stay late or stop
    if (v.mode === 'mow' && v.ot === 'ask') { const S = this.S; this.ask(t, W, H, S.otTitle, [S.otLines[0].replace('{p}', v.otPct)].concat(S.otLines.slice(1)), ['otStop', S.otStop], ['otStay', S.otStay]); return; }
    if (v.replay) { this.drawReplay(t, v, W, H); return; }   // core/album.js: the lawn mowed again
    if (v.phase === 'done' && v.doneT > 1.0) {
      t.globalAlpha = Math.min(1, (v.doneT - 1.0) * 3);
      const sub = (v.ot === 'stop' || v.dark ? this.S.otSub : this.S.sub) + B.Hud.fmtTime(v.jobTime), P = v.payout || { lines: [], total: 0 };
      const title = v.ot === 'stop' ? this.S.otStopped : v.dark ? this.S.otDark : v.sunset ? this.S.sunset : this.S.done;
      const bw2 = Math.max(76, this.textW(this.S.more, 1) + 14, this.textW(this.S.home, 1) + 14), bh = 20, gap = 8;   // buttons decide the width too
      const cw = Math.max(this.textW(title, 2) + 32, this.textW(sub, 1) + 32, 176, 2 * bw2 + gap + 32 + (v.keep ? 2 * (bh + gap) : 0), v.thanks ? this.textW(this.S.thanks, 1) + 32 : 0), rows = P.lines.length, rh = 11;
      // a long pay slip on a short screen: the card tightens (smaller title, closer rows, then no time line)
      const extra = 16 + 30 + (v.stars ? 14 : 0) + (v.thanks ? 12 : 0) + (v.freeWater ? 26 : 0);
      let head = 52, rr = rh, ts = 2; const room = H - 8;
      if (head + rows * rr + extra > room) { head = 34; rr = 10; ts = 1; }
      if (head + rows * rr + extra > room) head = 22;
      const chh = head + rows * rr + extra, cx = Math.round(W / 2 - cw / 2), cy = Math.max(4, H - chh - (chh + 24 <= H ? 12 : 4));
      this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.86)', this.LINE);
      this.textC(t, title, W / 2, cy + (ts === 2 ? 12 : 8), ts, this.INK, null);
      if (head > 22) this.textC(t, sub, W / 2, cy + (ts === 2 ? 34 : 20), 1, '#d6d2e6', null);
      // the pay slip: base, bonus or late cut, flower damage, total
      const lx = cx + 20, lw = cw - 40; let y = cy + head - 2;
      for (const l of P.lines) { this.money(t, l.id === 'partPay' ? this.S.partPay + l.pct + '%' : l.id === 'patternLine' ? this.S.patternLine + ' ' + l.pct + '%' : this.S[l.id], l.v, lx, lw, y, l.v < 0 ? '#e8a48c' : (l.id === 'pay' || l.id === 'partPay' ? this.INK : '#b8d68a'), l.id !== 'pay' && l.id !== 'partPay'); y += rr; }
      t.fillStyle = 'rgba(201,197,230,0.5)'; t.fillRect(lx, y + 1, lw, 1); y += 6;
      this.money(t, this.S.total, P.total, lx, lw, y, '#f3dc9a', false);
      if (v.stars) {   // the client's rating: five little stars, the earned ones gold
        y += 14; this.text(t, this.S.rating, lx, y, 1, '#d6d2e6', null);
        for (let i = 0; i < 5; i++) this.star(t, lx + lw - 6 - (4 - i) * 11, y + 3, i < v.stars ? '#f3c94a' : 'rgba(201,197,230,0.35)');
      }
      if (v.thanks) { y += 12; this.textC(t, this.S.thanks, W / 2, y, 1, '#b8d68a', null); }   // a free watering: the client remembers
      // a fresh lawn in spring or summer: water it for free, the client will remember (rating up)
      if (v.freeWater) { const fw = 2 * bw2 + gap, fy = cy + chh - bh - 10 - 26; this.panel(t, Math.round(W / 2 - fw / 2), fy, fw, bh, 'rgba(95,143,216,0.22)', '#9cc4ea'); this.textC(t, this.S.freeWater, W / 2, fy + 7, 1, '#d8ecfa', null); this.buttons.push({ id: 'freeWater', x: Math.round(W / 2 - fw / 2), y: fy, w: fw, h: bh }); }
      // another job while the sun is still high, or home to the garage and the next day
      const by = cy + chh - bh - 10;
      if (v.canMore) {
        const bx1 = Math.round(W / 2 - bw2 - gap / 2), bx2 = Math.round(W / 2 + gap / 2);
        this.panel(t, bx1, by, bw2, bh, 'rgba(255,255,255,0.08)', this.LINE);
        this.textC(t, this.S.home, bx1 + bw2 / 2, by + 7, 1, this.INK, null);
        this.panel(t, bx2, by, bw2, bh, '#e2b84a', '#f3dc9a');
        this.textC(t, this.S.more, bx2 + bw2 / 2, by + 7, 1, '#2a2438', null);
        this.buttons.push({ id: 'home', x: bx1, y: by, w: bw2, h: bh }, { id: 'more', x: bx2, y: by, w: bw2, h: bh });
      } else {
        const bx = Math.round(W / 2 - bw2 / 2);
        this.panel(t, bx, by, bw2, bh, '#e2b84a', '#f3dc9a');
        this.textC(t, this.S.home, bx + bw2 / 2, by + 7, 1, '#2a2438', null);
        this.buttons.push({ id: 'home', x: bx, y: by, w: bw2, h: bh });
      }
      // two small square buttons flank the pair: keep the job in the album (a photo), watch it again (a play mark) — core/album.js
      if (v.keep) {
        const half = v.canMore ? bw2 + gap / 2 : bw2 / 2, kx = Math.round(W / 2 - half - gap - bh), rx = Math.round(W / 2 + half + gap), kept = v.keep === 'in';
        this.panel(t, kx, by, bh, bh, kept ? 'rgba(184,214,138,0.18)' : 'rgba(255,255,255,0.08)', kept ? '#b8d68a' : this.LINE);
        t.fillStyle = kept ? '#b8d68a' : this.INK; t.fillRect(kx + 5, by + 6, 10, 8); t.fillStyle = 'rgba(26,24,42,0.9)'; t.fillRect(kx + 6, by + 7, 8, 6);
        t.fillStyle = kept ? '#b8d68a' : '#6f9a4e'; t.fillRect(kx + 6, by + 10, 8, 3); t.fillStyle = '#f3dc9a'; t.fillRect(kx + 11, by + 8, 2, 1);
        if (!kept) this.buttons.push({ id: 'keep', x: kx, y: by, w: bh, h: bh });
        const on = v.canReplay; this.panel(t, rx, by, bh, bh, 'rgba(255,255,255,' + (on ? 0.08 : 0.03) + ')', on ? this.LINE : 'rgba(201,197,230,0.3)');
        t.fillStyle = on ? this.INK : 'rgba(201,197,230,0.4)'; for (let k = 0; k < 4; k++) t.fillRect(rx + 8 + k, by + 6 + k, 1, 9 - 2 * k);
        if (on) this.buttons.push({ id: 'replay', x: rx, y: by, w: bh, h: bh });
      }
      t.globalAlpha = 1;
    }
  }
  // the replay: a small film strip label on top, a thin progress line; skip, then back
  drawReplay(t, v, W, H) {
    const S = this.S, R = v.replay, M = 8, lw = Math.max(110, this.textW(S.replayTitle, 1) + 40), lx = Math.round(W / 2 - lw / 2);
    this.panel(t, lx, M, lw, 24, 'rgba(26,24,42,0.82)', this.LINE);
    this.disc(t, lx + 10, M + 12, 3, R.end ? '#b8d68a' : '#e8604a');
    this.textC(t, S.replayTitle, W / 2 + 4, M + 6, 1, this.INK, null);
    t.fillStyle = 'rgba(201,197,230,0.3)'; t.fillRect(lx + 8, M + 19, lw - 16, 2); t.fillStyle = '#e2b84a'; t.fillRect(lx + 8, M + 19, Math.round((lw - 16) * Math.min(1, R.pct)), 2);
    const lab = R.end ? (R.album ? S.back : S.doneBtn) : S.skip, bw = Math.max(96, this.textW(lab, 1) + 20);
    this.button(t, R.end ? 'replayDone' : 'replaySkip', lab, W / 2, H - 34, bw, R.end);
  }
  // the photo album: four pages a spread, each a snapshot of the lawn with the path drawn over it
  drawAlbum(t, v, W, H) {
    // four photos a page where they fit at a readable size, three on a narrow screen
    const per = this.albumPer = W >= 360 ? 4 : 3;
    const S = this.S, A = v.albumUI, list = A.list.slice().reverse(), n = Math.max(1, Math.ceil(list.length / per));
    this.dim(t, W, H, 0.74);
    this.textC(t, S.albumTitle, W / 2, 8, 2, this.INK, null);
    const gap = 8, cw = Math.min(96, Math.floor((W - 24 - (per - 1) * gap) / per)), ch = Math.min(82, H - 74), x0 = Math.round(W / 2 - (per * cw + (per - 1) * gap) / 2), y0 = 32;
    if (!list.length) this.textC(t, S.albumEmpty, W / 2, y0 + 70, 1, '#d6d2e6', null);
    list.slice(Math.min(A.page, n - 1) * per, Math.min(A.page, n - 1) * per + per).forEach((e, k) => {
      const i = A.list.length - 1 - (Math.min(A.page, n - 1) * per + k), x = x0 + k * (cw + gap), y = y0, tilt = [-1, 1, 0, 1][k];
      this.round(t, x + 1, y + 2, cw, ch, 2, 'rgba(20,18,30,0.4)');
      this.round(t, x, y + tilt, cw, ch, 2, '#f4ecd6');
      const mx = x + 6, my = y + tilt + 6, mw = cw - 12, mh = ch - 36;
      this.yardMap(t, e.offer, mx, my, mw, mh);
      this.albumPath(t, e, mx, my, mw, mh);
      const d = new B.Calendar(e.day).date, cap = d.dom + '.' + String(d.month + 1).padStart(2, '0');
      this.money(t, cap, e.pay, x + 7, cw - 14, y + tilt + ch - 24, '#3b3050', false);
      for (let s = 0; s < 5; s++) this.star(t, x + cw / 2 - 22 + s * 11, y + tilt + ch - 10, s < e.stars ? '#e2a82a' : 'rgba(59,48,80,0.25)');
      this.buttons.push({ id: 'album_' + i, x, y, w: cw, h: ch });
    });
    const by = y0 + ch + 10, bw = Math.max(96, this.textW(S.back, 1) + 20);
    if (n > 1) {
      this.button(t, 'albumPrev', '<', W / 2 - bw / 2 - 22, by, 28, false);
      this.button(t, 'albumNext', '>', W / 2 + bw / 2 + 22, by, 28, false);
    }
    this.button(t, 'albumBack', S.back, W / 2, by, bw, true);
  }
  // the mower's path over the little plan: the "after" photo
  albumPath(t, e, x, y, w, h) {
    const o = e.offer, p = e.path; if (!o || !o.lawn || !p || p.length < 4) return;
    const hx = o.lawn.hx, hz = o.lawn.hz, sc = Math.min(w / (hx * 2), h / (hz * 2)), ox = Math.round(x + (w - Math.round(hx * 2 * sc)) / 2), oy = Math.round(y + (h - Math.round(hz * 2 * sc)) / 2);
    t.fillStyle = 'rgba(222,240,170,0.8)';
    for (let i = 0; i < p.length; i += 2) t.fillRect(Math.round(ox + (p[i] / 20 + hx) * sc), Math.round(oy + (p[i + 1] / 20 + hz) * sc), 1, 1);
  }
  // at home: the pager shows where you are and the wallet; one context button
  drawHome(t, v, W, H) {
    const M = 6, py = M + 2, PH = 42, lx = M, S = this.S, M2 = v.menu || {};
    const place = v.mode === 'yard' ? S.inYard : S.atHome;   // wide enough for the place and the wallet side by side
    const PW = Math.max(86, this.textW(S.seasons[v.season], 1) + 22, this.textW(place, 1) + this.textW(String(v.money), 1) + 40);
    this.buttons.push({ id: 'pager', x: lx, y: py, w: PW, h: PH });
    if ((M2.a || 0) <= 0) {
      this.pager(t, lx, py, PW, PH, v.wall);
      const LCD = '#2c3a24', tx = lx + 10, rr = lx + PW - 10, s2 = String(v.money), cw = this.textW(s2, 1);
      this.text(t, v.mode === 'yard' ? S.inYard : S.atHome, tx, py + 6, 1, LCD, null);
      this.text(t, s2, rr - 8 - cw, py + 6, 1, LCD, null);
      this.disc(t, rr - 3, py + 10, 3, LCD); this.disc(t, rr - 3, py + 10, 1, '#a9b97c');
      this.text(t, S.seasons[v.season], tx, py + 16, 1, LCD, null);
      t.fillStyle = 'rgba(44,58,36,0.25)'; t.fillRect(tx, py + 25, PW - 20, 2);
      if (v.sale) { const st = S.saleTag, sw2 = this.textW(st, 1) + 12; this.panel(t, lx, py + PH + 4, sw2, 14, '#e2b84a', '#f3dc9a'); this.text(t, st, lx + 6, py + PH + 8, 1, '#2a2438', null); }
    } else { this.drawMenu(t, v, W, H, { x: lx, y: py, w: PW, h: PH }); return; }
    // the day can always be ended from here too, not only at the wall calendar (top right, across from the pager)
    if (v.mode === 'home' || v.mode === 'yard') { const eb = S.endDay, bw = this.textW(eb, 1) + 27, bx = W - M - 2 - bw; this.panel(t, bx, py, bw, 20, 'rgba(26,24,42,0.82)', this.LINE); this.text(t, eb, bx + 20, py + 7, 1, this.INK, null); this.calIcon(t, bx + 7, py + 5); this.buttons.push({ id: 'ctx_calendar', x: bx, y: py, w: bw, h: 20 }); }
    if (v.mode === 'home' && v.has.album) { const ab = S.album, bw = Math.max(this.textW(S.endDay, 1) + 27, this.textW(ab, 1) + 20), bx = W - M - 2 - bw, by = py + 24; this.panel(t, bx, by, bw, 18, 'rgba(26,24,42,0.82)', this.LINE); this.textC(t, ab, bx + bw / 2, by + 6, 1, this.INK, null); this.buttons.push({ id: 'album', x: bx, y: by, w: bw, h: 18 }); }   // the photo album (core/album.js)
    const near = v.near || '', dr = near.startsWith('door:') ? near.slice(5) : null;
    const push = v.kind === 'push', label = near === 'uncle' ? S.talkUncle : near === 'calendar' ? S.endDay : near === 'board' ? S.jobs : near === 'market' ? S.market : near === 'feed' ? S.feed + ' (' + v.inv.catFood + ')' : near === 'cat' ? S.pet : near === 'kit' ? S.petKitten.replace('{kit}', v.kitName) : near === 'mount' ? (push ? S.takeMower : S.getOn) : near === 'getOff' ? (push ? S.letGo : S.getOff)
      : dr ? (dr === 'entry' ? (v.doors[dr] ? S.closeDoor : S.openDoor) : (v.doors[dr] ? S.closeGate : S.openGate)) : null;
    if (near === 'mount' && v.gear && !v.gear.rented && v.mode === 'home') {   // your own mower: ride it, or the garage close-up
      const l1 = push ? S.takeMower : S.getOn, bw = Math.max(96, this.textW(l1, 1) + 20, this.textW(S.garage, 1) + 20);
      this.button(t, 'ctx_mount', l1, W / 2 - bw / 2 - 4, H - 38, bw, false);
      this.button(t, 'ctx_garage', S.garage, W / 2 + bw / 2 + 4, H - 38, bw, true);
    } else if (near === 'cat') {   // equal buttons in a row: pet, play, and a treat if there is one
      const row = [['ctx_cat', S.pet, false], ['ctx_play', S.play, true]];
      if (v.inv && v.inv.treats > 0) row.push(['ctx_treat', S.treatBtn + ' x' + v.inv.treats, true]);
      const bw = Math.max(86, ...row.map(r => this.textW(r[1], 1) + 20)), gap = 8, x0 = W / 2 - (row.length * bw + (row.length - 1) * gap) / 2 + bw / 2;
      row.forEach((r, i) => this.button(t, r[0], r[1], x0 + i * (bw + gap), H - 38, bw, r[2]));
    } else if (label) this.button(t, 'ctx_' + near, label, W / 2, H - 38, Math.max(96, this.textW(label, 1) + 20), true);
    else if (near.startsWith('style:')) {   // an owned thing: its colourings as swatches, the chosen one raised
      const id = near.slice(6), V = B.STYLES[id], cur = (v.style && v.style[id]) || 0, n = V.length;
      this.textC(t, S.items[id] || '', W / 2, H - 52, 1, this.INK, this.SHADE);
      const sq = 10, gap = 4, swW = n * sq + (n - 1) * gap, lw = this.textW(S.restyle, 1), bw = Math.max(96, lw + swW + 34), bx = Math.round(W / 2 - bw / 2), by = H - 38;
      this.panel(t, bx, by, bw, 20, '#e2b84a', '#f3dc9a');
      this.text(t, S.restyle, bx + 10, by + 7, 1, '#2a2438', null);
      const rgb = c => 'rgb(' + c.map(k => Math.round(Math.min(1, k) * 255)).join(',') + ')';
      for (let i = 0; i < n; i++) {
        const sx = bx + bw - 10 - swW + i * (sq + gap), sy = by + 5 - (i === cur ? 1 : 0);
        t.fillStyle = i === cur ? '#2a2438' : 'rgba(42,36,56,0.35)'; t.fillRect(sx - 1, sy - 1, sq + 2, sq + 2);
        t.fillStyle = rgb(V[i][0]); t.fillRect(sx, sy, sq, sq);
        t.fillStyle = rgb(V[i][1]); t.fillRect(sx, sy + sq - 3, sq, 3);
      }
      this.buttons.push({ id: 'ctx_style', x: bx, y: by, w: bw, h: 20 });
    }
    else if (near.startsWith('buy:')) {   // an empty place: what could stand here, and its price
      const f = B.furniture.item(near.slice(4)), fp = v.sale ? B.sale.cut(f.price) : f.price, can = v.money >= fp, name = S.items[f.id];
      this.textC(t, name + (v.sale ? '  -10%' : ''), W / 2, H - 52, 1, v.sale ? '#f3dc9a' : this.INK, this.SHADE);
      const lb = can ? S.buy + ' ' + fp : S.noMoney + ' (' + fp + ')', bw = Math.max(96, this.textW(lb, 1) + 30), bx = Math.round(W / 2 - bw / 2), by = H - 38;
      this.panel(t, bx, by, bw, 20, can ? '#e2b84a' : 'rgba(26,24,42,0.8)', can ? '#f3dc9a' : this.LINE);
      this.text(t, lb, bx + 10, by + 6, 1, can ? '#2a2438' : '#d6d2e6', null);
      this.coin(t, bx + bw - 15, by + 7);
      if (can) this.buttons.push({ id: 'ctx_buy', x: bx, y: by, w: bw, h: 20 });
    }
    else if (near === 'noFood') this.textC(t, S.noFood, W / 2, H - 30, 1, '#e8a48c', this.SHADE);
    if (v.homeNote) this.textC(t, S.kittenStory[v.homeNote].replace('{kit}', v.kitName), W / 2, 58, 1, '#f3dc9a', this.SHADE);
    if (v.homeNote && near) { }
    else if (!v.moved && !near) this.textC(t, S.homeHint, W / 2, H - 20, 1, this.INK, this.SHADE);
    if (v.stick) {
      const s = v.stick; this.ring(t, s.ox, s.oy, 22, 'rgba(244,241,230,0.55)');
      let dx = s.x - s.ox, dy = s.y - s.oy; const l = Math.hypot(dx, dy);
      if (l > 22) { dx *= 22 / l; dy *= 22 / l; }
      this.disc(t, s.ox + dx, s.oy + dy, 7, 'rgba(244,241,230,0.8)');
    }
  }
  // a 7x7 pixel star centred on x, y
  star(t, x, y, c) { t.fillStyle = c; t.fillRect(x - 1, y - 3, 3, 2); t.fillRect(x - 3, y - 1, 7, 2); t.fillRect(x - 2, y + 1, 5, 1); t.fillRect(x - 3, y + 2, 2, 2); t.fillRect(x + 2, y + 2, 2, 2); }
  // a tiny tear-off calendar: red top, white page
  calIcon(t, x, y) { t.fillStyle = '#f4f1e6'; t.fillRect(x, y + 2, 8, 8); t.fillStyle = '#c8503c'; t.fillRect(x, y, 8, 3); t.fillStyle = '#2a2438'; t.fillRect(x + 2, y + 5, 4, 1); t.fillRect(x + 2, y + 7, 4, 1); }
  // the treat pouch: a little foil bag with a fish on it, torn open at the top
  pouch(t, x, y, tilt) {
    const X = Math.round(x), Y = Math.round(y);
    t.fillStyle = 'rgba(20,18,30,0.35)'; t.fillRect(X - 9, Y - 5, 20, 26);
    t.fillStyle = '#5f8fd8'; t.fillRect(X - 10, Y - 8, 20, 26);
    t.fillStyle = '#8fb8f0'; t.fillRect(X - 9, Y - 7, 3, 24);
    t.fillStyle = '#c9c5e6'; for (let i = 0; i < 20; i += 2) t.fillRect(X - 10 + i, Y - 9 - (i / 2) % 2, 2, 2);   // torn edge
    t.fillStyle = '#e2b84a'; t.fillRect(X - 5, Y + 2, 9, 5); t.fillRect(X + 4, Y + 1, 3, 7);                     // fish
    t.fillStyle = '#2a2438'; t.fillRect(X - 3, Y + 3, 1, 1);
    if (tilt) { t.fillStyle = '#d89058'; t.fillRect(X - 2, Y - 13, 3, 3); t.fillRect(X + 3, Y - 15, 2, 2); }       // crumbs
  }
  // the treat minigame: hearts for how much is eaten, the pouch under the finger
  drawTreat(t, v, W, H) {
    const T = v.treatGame, S = this.S;
    for (let i = 0; i < 3; i++) {   // three hearts fill one after another
      const k = Math.max(0, Math.min(1, T.eaten * 3 - i)), hx = Math.round(W / 2 - 36 + i * 36), hy = 10, q = 2;
      const R = ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'];
      const heart = (col, n) => { t.fillStyle = col; R.forEach((row, r) => { if (r >= 7 - n) for (let c = 0; c < 7; c++) if (row[c] === '#') t.fillRect(hx + (c - 3) * q, hy + r * q, q, q); }); };
      heart('rgba(20,18,30,0.55)', 7); heart('rgba(242,239,230,0.45)', 7); heart('#e86a7a', Math.round(k * 7));
    }
    if (T.done) { this.textC(t, S.purrs, W / 2, H - 22, 1, '#f3dc9a', this.SHADE); return; }
    const p = T.pouch;
    if (p) this.pouch(t, p.u * W, p.v * H + 12, T.licking);   // held by the top: the open end is at the finger
    else {
      this.pouch(t, W - 40, H - 34, false);
      this.textC(t, S.treatHint, W / 2, H - 22, 1, this.INK, this.SHADE);
    }
  }
  // playing with the cat: toy tabs at the top, five hearts, the toy at the finger, Done below
  drawCatPlay(t, v, W, H) {
    const P = v.catPlay, S = this.S, tabs = [['cpLaser', S.laser, 'laser'], ['cpBrush', S.brush, 'brush']];
    const sw = Math.max(70, ...tabs.map(q => this.textW(q[1], 1) + 20)), tx = Math.round(W / 2 - sw), ty = 6;
    this.panel(t, tx - 2, ty - 2, sw * 2 + 4, 22, 'rgba(26,24,42,0.85)', this.LINE);
    tabs.forEach(([id, label, toy], i) => {
      const on = P.toy === toy, x = tx + i * sw;
      if (on) this.panel(t, x, ty, sw, 18, '#e2b84a', '#f3dc9a');
      this.textC(t, label, x + sw / 2, ty + 6, 1, on ? '#2a2438' : this.INK, null);
      this.buttons.push({ id, x, y: ty, w: sw, h: 18 });
    });
    const R = ['.##.##.', '#######', '#######', '#######', '.#####.', '..###..', '...#...'], n = B.modes.catplay.HEARTS;
    for (let i = 0; i < n; i++) {
      const k = Math.max(0, Math.min(1, P.joy * n - i)), hx = Math.round(W / 2 + (i - (n - 1) / 2) * 20), hy = 30, q = 2;
      const heart = (col, m) => { t.fillStyle = col; R.forEach((row, r) => { if (r >= 7 - m) for (let c = 0; c < 7; c++) if (row[c] === '#') t.fillRect(hx + (c - 3) * q, hy + r * q, q, q); }); };
      heart('rgba(20,18,30,0.55)', 7); heart('rgba(242,239,230,0.45)', 7); heart('#e86a7a', Math.round(k * 7));
    }
    const msg = P.done ? S.happyCat : P.msgT > 0 ? S[P.msg] : P.toy === 'laser' ? S.laserHint : S.brushHint;
    this.textC(t, msg, W / 2, 50, 1, P.done ? '#f3dc9a' : P.msgT > 0 ? (P.msg === 'caught' ? '#b8d68a' : '#e8a06a') : this.INK, this.SHADE);
    if (P.toy === 'laser' && P.dotS) {   // the dot: a hot centre in a soft red glow, and the pointer under the finger
      const x = Math.round(P.dotS.u * W), y = Math.round(P.dotS.v * H), f = Math.sin(v.wall * 30) > 0 ? 1 : 0;
      this.disc(t, x, y, 4 + f, 'rgba(255,60,60,0.25)'); this.disc(t, x, y, 2, '#ff4a4a'); t.fillStyle = '#ffd0d0'; t.fillRect(x - 1, y - 1, 2, 2);
      const px = x, py = Math.round(y + B.modes.catplay.LIFT * H);
      t.fillStyle = '#3a3448'; t.fillRect(px - 2, py, 4, 14); t.fillStyle = '#c0392b'; t.fillRect(px - 2, py, 4, 3); t.fillStyle = '#8a8e9c'; t.fillRect(px - 1, py + 6, 2, 2);
    }
    if (P.toy === 'brush') {   // the brush: a wooden back with bristles, at the finger or resting in the corner
      const bp = P.brush, x = bp ? Math.round(bp.u * W) : W - 44, y = bp ? Math.round(bp.v * H) : H - 40;
      t.fillStyle = '#8a5a34'; t.fillRect(x - 10, y - 8, 20, 6); t.fillStyle = '#a8703e'; t.fillRect(x - 10, y - 8, 20, 2);
      t.fillStyle = '#6e4428'; t.fillRect(x + 10, y - 7, 10, 3);
      t.fillStyle = '#e8e0cc'; for (let i = -9; i <= 9; i += 2) t.fillRect(x + i, y - 2, 1, 4);
    }
    this.button(t, 'cpDone', S.done2, W / 2, H - 26, Math.max(96, this.textW(S.done2, 1) + 20), P.done);
  }
  // skimming the pool: the hint, the net's load, the net under the finger on its long pole
  drawPool(t, v, W, H) {
    const U = v.poolUI, S = this.S, n = B.pool.HOLD;
    const msg = U.done ? S.poolClean : U.msgT > 0 ? S[U.msg] : S.poolHint;
    this.textC(t, msg, W / 2, 10, 1, U.done ? '#b8d68a' : U.msg === 'netFull' && U.msgT > 0 ? '#e8a06a' : this.INK, this.SHADE);
    // the load: five little slots, one per leaf in the net
    const sw = 9, x0 = Math.round(W / 2 - (n * sw + (n - 1) * 3) / 2), y0 = 24;
    for (let i = 0; i < n; i++) { const x = x0 + i * (sw + 3); t.fillStyle = 'rgba(20,18,30,0.6)'; t.fillRect(x - 1, y0 - 1, sw + 2, sw + 2); t.fillStyle = i < U.held ? '#c87a3a' : 'rgba(242,239,230,0.35)'; t.fillRect(x, y0, sw, sw); }
    if (U.netS) {
      const x = Math.round(U.netS.u * W), y = Math.round(U.netS.v * H), r = Math.max(6, Math.round(U.netR * H));
      // the pole from the bottom right corner to the frame
      const ex = W - 10, ey = H + 6, steps = Math.max(Math.abs(ex - x), Math.abs(ey - y));
      for (let i = 0; i <= steps; i += 1) { const k = i / steps; t.fillStyle = i % 6 < 3 ? '#c8ccd6' : '#9aa0ac'; t.fillRect(Math.round(x + (ex - x) * k + (ex - x) / steps * r), Math.round(y + (ey - y) * k), 2, 2); }
      for (let yy = -r; yy <= r; yy += 3) { const w = Math.round(Math.sqrt(r * r - yy * yy)); t.fillStyle = 'rgba(220,230,235,0.35)'; t.fillRect(x - w, y + yy, w * 2, 1); }
      for (let xx = -r; xx <= r; xx += 3) { const h = Math.round(Math.sqrt(r * r - xx * xx)); t.fillStyle = 'rgba(220,230,235,0.35)'; t.fillRect(x + xx, y - h, 1, h * 2); }
      this.ring(t, x, y, r, '#e8eef4'); this.ring(t, x, y, r + 1, '#9aa0ac');
      for (let i = 0; i < U.held; i++) { t.fillStyle = '#c87a3a'; t.fillRect(x - 4 + (i * 5) % 9, y - 2 + (i * 3) % 5, 3, 2); }
    }
    this.button(t, 'poolDone', S.done2, W / 2, H - 26, Math.max(96, this.textW(S.done2, 1) + 20), U.done);
  }
  // a little bird's-eye plan of a yard for the job notes
  yardMap(t, o, x, y, w, h) {
    const sc = Math.min(w / (o.lawn.hx * 2), h / (o.lawn.hz * 2)), mw = Math.round(o.lawn.hx * 2 * sc), mh = Math.round(o.lawn.hz * 2 * sc);
    const ox = Math.round(x + (w - mw) / 2), oy = Math.round(y + (h - mh) / 2), P = (px, pz) => [ox + (px + o.lawn.hx) * sc, oy + (pz + o.lawn.hz) * sc];
    t.fillStyle = '#7a5a3a'; t.fillRect(ox - 1, oy - 1, mw + 2, mh + 2);
    t.fillStyle = '#6f9a4e'; t.fillRect(ox, oy, mw, mh);
    if (o.pat) {   // the client's sketch: the lanes (and rows) they want, light and dark
      const P = o.pat, lw = P.w * sc, lh = P.wz * sc;
      for (let a = 0; a < P.n; a++) for (let b = 0; b < (P.kind === 'checks' ? P.nz : 1); b++) {
        if (!(P.kind === 'checks' ? (a ^ b) & 1 : a & 1)) continue;
        const x0 = Math.round(ox + a * lw), y0 = P.kind === 'checks' ? Math.round(oy + b * lh) : oy;
        t.fillStyle = '#93bf68'; t.fillRect(x0, y0, Math.round(ox + (a + 1) * lw) - x0, P.kind === 'checks' ? Math.round(oy + (b + 1) * lh) - y0 : mh);
      }
    } else { t.fillStyle = '#7faa5a'; for (let i = 0; i < mw; i += 6) t.fillRect(ox + i, oy, Math.min(3, mw - i), mh); }
    if (o.pitch) {   // white lines: the border, halfway line, centre circle, both boxes; goals at the ends
      t.fillStyle = '#f4f1e6'; t.fillRect(ox + 1, oy + 1, mw - 2, 1); t.fillRect(ox + 1, oy + mh - 2, mw - 2, 1); t.fillRect(ox + 1, oy + 1, 1, mh - 2); t.fillRect(ox + mw - 2, oy + 1, 1, mh - 2);
      t.fillRect(ox + (mw >> 1), oy + 1, 1, mh - 2); this.ring(t, ox + (mw >> 1), oy + (mh >> 1), Math.max(2, Math.round(2.2 * sc)), '#f4f1e6');
      const bw = Math.round(2.6 * sc), bh = Math.round(6.4 * sc), by = oy + Math.round(mh / 2 - bh / 2);
      for (const bx of [ox + 1, ox + mw - 2 - bw]) { t.fillRect(bx, by, bw + 1, 1); t.fillRect(bx, by + bh, bw + 1, 1); t.fillRect(bx === ox + 1 ? bx + bw : bx, by, 1, bh); }
      t.fillStyle = '#ffffff'; t.fillRect(ox - 2, oy + Math.round(mh / 2) - 2, 2, 5); t.fillRect(ox + mw, oy + Math.round(mh / 2) - 2, 2, 5);
    }
    for (const p of o.patches) { const [cx, cy] = P(p.x, p.z); this.disc(t, cx, cy, Math.max(2, Math.round(p.r * sc * 0.85)), p.h > 1.3 ? '#c9b062' : '#5c8740'); }
    for (const b of o.beds) { const [cx, cy] = P(b.x, b.z); this.disc(t, cx, cy, Math.max(2, Math.round(b.r * sc)), '#d87a86'); this.disc(t, cx, cy, Math.max(1, Math.round(b.r * sc) - 2), '#f0c060'); }
    for (const tr of o.trees) { const [cx, cy] = P(tr.x, tr.z); this.disc(t, cx, cy, 3, '#2f5a36'); }
  }
  // the job board: paper notes pinned to cork; tap one to take it
  drawBoard(t, v, W, H) {
    const b = v.boardUI, S = this.S, offers = b.offers, n = Math.max(1, offers.length);
    this.dim(t, W, H, 0.74);
    this.textC(t, S.jobsToday, W / 2, 8, 2, this.INK, null);
    const note = v.saleDay && b.board === 'morning';   // stay home today: 10% off
    const gap = n > 3 ? 6 : 8, nw = Math.min(104, Math.floor((W - (n > 3 ? 12 : 24) - gap * (n - 1)) / n)), nh = Math.min(116, H - 66) - (note ? 12 : 0), x0 = Math.round(W / 2 - (n * nw + (n - 1) * gap) / 2), y0 = 30;
    offers.forEach((o, i) => {
      const x = x0 + i * (nw + gap), y = y0, tilt = [-1, 1, 0][i % 3];
      this.round(t, x + 1, y + 2, nw, nh, 2, 'rgba(20,18,30,0.4)');
      this.round(t, x, y + tilt, nw, nh, 2, '#f4ecd6');
      t.fillStyle = '#e6dbc0'; t.fillRect(x + 2, y + tilt + nh - 3, nw - 4, 1);
      this.disc(t, x + nw / 2, y + tilt + 3, 3, ['#c8644e', '#5f8fd8', '#e2b84a'][i % 3]); this.disc(t, x + nw / 2 - 1, y + tilt + 2, 1, '#ffffff');
      const ink = '#3b3050', cx = x + nw / 2; let yy = y + tilt + 10;
      this.textC(t, o.area + ' ' + S.m2, cx, yy + 1, 1, ink, null); yy += 12;
      // what makes the price: rush, tall grass; and a warning if the sun may set first
      const tags = [];
      if (o.helper) tags.push([S.helperTag, '#4a6a8a']);
      if (o.restore) tags.push([S.restoreTag, '#3a7a4a']);   // core/intro.js: the old pitch, overgrown
      if (o.lock === 'rest') tags.push([S.restTag, '#b8524a']);   // worked into the dusk yesterday (core/overtime.js)
      if (o.lock === 'energy') tags.push([S.tiredTag, '#b8524a']);   // too tired for a night out: an energy drink on tonight's list   // core/helper.js: Sam mows this one
      if (o.client) tags.push([S.who[o.client], '#8a3a6a']);   // a regular client
      else if (o.district && o.district !== 'village') tags.push([S.districts[o.district], '#6a5a3a']);   // where in town
      if (o.weather === 'rain' && o.kind === 'mow') tags.push([S.rainTag, '#3a6a9a']);   // core/weather.js: it rained overnight, the grass grew
      if (o.pitch) { if (!o.water) tags.push([S.pitchTag, '#3a7a4a']); } else if (o.pattern) tags.push([S.patternTags[o.pattern], '#4a8a3a']);   // a pattern order (the sketch is on the plan)
      if (o.lock === 'roller') tags.push([S.needRoller, '#b8524a']);
      if (o.water) tags.push([S.waterTag.replace('{n}', o.waterPay), '#2f78b0']);   // watering after the mowing, paid on top   // the striping roller is on the shopping list
      if (o.premium) tags.push([S.premiumTag, '#a8782a']);
      if (o.starry) tags.push([S.starryTag, '#3a4a9a']); else if (o.time === 'night') tags.push([S.nightTag, '#4a4a8a']);
      if (o.pool) tags.push([S.poolTag, '#3a7a9a']);
      if (o.kind === 'leaves') tags.push([S.leavesTag, '#b8642a']); else if (o.kind === 'snow') tags.push([S.snowTag, '#5a78a8']);
      if (o.tight) tags.push([S.tightTag, '#b8524a']);
      if (o.rush) tags.push([S.rushTag, '#c08a2a']);
      if (o.tool && o.tool !== 'own') tags.push([o.tool === 'clientPush' ? S.clientPush : S.clientRide, '#3f6a8a']);   // the client's own mower
      if (o.tall) tags.push([S.scytheTag, '#5a7a3a']);
      // two tags that need three or four lines between them: the plan gets shorter to make room
      const lines = tags.slice(0, 2).reduce((n, [tg]) => n + (this.textW(tg, 1) <= nw - 6 ? 1 : 2), 0), mh = 30 - Math.max(0, lines - 2) * 8;
      this.yardMap(t, o, x + 8, yy, nw - 16, mh); yy += mh + 6;
      if (o.locked && o.lock === 'trusted') {   // for trusted gardeners only: a padlock and the stars it needs instead of the terms
        const lw = 14, lx = Math.round(cx - lw / 2), ly = yy;
        t.fillStyle = '#8a7f88'; t.fillRect(lx + 3, ly, 8, 2); t.fillRect(lx + 2, ly + 1, 2, 7); t.fillRect(lx + 10, ly + 1, 2, 7);
        t.fillStyle = '#c69a2e'; t.fillRect(lx, ly + 7, lw, 10); t.fillStyle = '#7a5a20'; t.fillRect(lx + 6, ly + 10, 2, 4);
        const need = B.reputation.TRUSTED.toFixed(1), nwid = this.textW(need, 1);
        this.textC(t, S.premiumTag, cx, ly + 24, 1, '#a8782a', null);
        const two = this.textW(S.trustedOnly, 1) > nw - 6, ws = S.trustedOnly.split(' '), hh = Math.ceil(ws.length / 2);   // a narrow card: two lines
        if (two) { this.textC(t, ws.slice(0, hh).join(' '), cx, ly + 35, 1, '#6a5a70', null); this.textC(t, ws.slice(hh).join(' '), cx, ly + 44, 1, '#6a5a70', null); }
        else this.textC(t, S.trustedOnly, cx, ly + 35, 1, '#6a5a70', null);
        const sy2 = two ? ly + 55 : ly + 46;
        this.star(t, Math.round(cx - (nwid + 10) / 2) + 3, sy2 + 4, '#e2b84a'); this.text(t, need, Math.round(cx - (nwid + 10) / 2) + 10, sy2, 1, '#a8782a', null);
        return;
      }
      const s2 = String(o.base), sw = this.textW(s2, 2);
      this.text(t, s2, Math.round(cx - (sw + 9) / 2), yy, 2, ink, null); this.coin(t, Math.round(cx + (sw + 9) / 2 - 7), yy + 4); yy += 18;
      this.textC(t, S.by[o.deadlineId], cx, yy + 1, 1, '#6a5a70', null); yy += 11;
      for (const [tg, col] of tags.slice(0, 2)) {   // a tag too wide for a narrow card goes on two lines
        if (yy > y + tilt + nh - 14) break;
        if (this.textW(tg, 1) <= nw - 6) { this.textC(t, tg, cx, yy + 1, 1, col, null); yy += 10; continue; }
        const w = tg.split(' '), h = Math.ceil(w.length / 2);
        this.textC(t, w.slice(0, h).join(' '), cx, yy + 1, 1, col, null); this.textC(t, w.slice(h).join(' '), cx, yy + 10, 1, col, null); yy += 19;
      }
      if (o.helper) this.round(t, x, y + tilt, nw, nh, 2, 'rgba(244,236,214,0.4)');   // Sam's: faded, not yours to take
      if (!o.locked) this.buttons.push({ id: 'offer' + i, x, y, w: nw, h: nh });
    });
    const lbl = b.board === 'more' ? S.home : S.stay, bw = Math.max(110, this.textW(lbl, 1) + 24, this.textW(S.mapBtn, 1) + 24), by = Math.min(H - 24, y0 + nh + 8);
    if (v.has.map) {   // a pair: stay home | the town map (once there is more than the village)
      this.button(t, b.board === 'more' ? 'home' : 'stay', lbl, W / 2 - bw / 2 - 4, by, bw, note);
      this.button(t, 'map', S.mapBtn, W / 2 + bw / 2 + 4, by, bw, false);
    } else this.button(t, b.board === 'more' ? 'home' : 'stay', lbl, W / 2, by, bw, note);
    if (note) this.textC(t, S.saleNote, W / 2, Math.min(H - 24, y0 + nh + 8) + 26, 1, '#f3dc9a', this.SHADE);
  }
  // a small dark plate: a blade and its sharpness, an engine and its condition, the efficiency
  mowerChip(t, x, y, G, w) {
    const e = Math.round(G.eff * 100), s2 = this.S.eff + ' ' + e + '%', h = 36, cx = x + w / 2, gx = Math.round(cx - 21);   // icon 9 + gap 3 + bar 30, centred
    this.round(t, x, y, w, h, 3, 'rgba(26,24,42,0.74)');
    // the blade: a flat steel bar with a bright edge and the bolt hole in the middle
    t.fillStyle = '#8f8ba0'; t.fillRect(gx, y + 6, 9, 4); t.fillStyle = '#eceaf4'; t.fillRect(gx, y + 6, 9, 1); t.fillRect(gx - 1, y + 7, 1, 2); t.fillRect(gx + 9, y + 7, 1, 2);
    t.fillStyle = '#2a2830'; t.fillRect(gx + 4, y + 8, 1, 1);
    this.condBar(t, gx + 12, y + 6, G.sharp);
    // the engine: a block with cooling fins on top
    t.fillStyle = '#8f8ba0'; t.fillRect(gx + 1, y + 15, 7, 5); t.fillStyle = '#c9c5e6'; for (let i = 0; i < 4; i++) t.fillRect(gx + 1 + i * 2, y + 13, 1, 2);
    t.fillStyle = '#2a2830'; t.fillRect(gx + 3, y + 17, 3, 1);
    this.condBar(t, gx + 12, y + 15, G.cond);
    this.textC(t, s2, cx, y + 25, 1, e >= 85 ? '#b8d68a' : e >= 70 ? '#f3dc9a' : '#e8a48c', null);
  }
  // the drink chip: a mug of tea (winter) or a slim can (night), the count, and the meter that
  // fills while you work; past the mark it turns red (the gardener slows down)
  comfortChip(t, x, y, C, w) {
    const s2 = 'x' + C.n, h = 18, night = C.kind === 'night', cw = 8 + 4 + this.textW(s2, 1) + 8 + 4 + 3 + 7, ix = Math.round(x + (w - cw) / 2);   // icon, count, meter, sign: centred
    this.round(t, x, y, w, h, 3, 'rgba(26,24,42,0.74)');
    if (night) {   // a slim can with a bright band
      t.fillStyle = '#7fb0d8'; t.fillRect(ix + 1, y + 4, 5, 10); t.fillStyle = '#e2b84a'; t.fillRect(ix + 1, y + 7, 5, 3); t.fillStyle = '#c9c5e6'; t.fillRect(ix + 2, y + 3, 3, 1);
    } else {        // a mug with a handle and two curls of steam
      t.fillStyle = '#e8a48c'; t.fillRect(ix, y + 7, 6, 7); t.fillRect(ix + 6, y + 8, 2, 1); t.fillRect(ix + 7, y + 9, 1, 3); t.fillRect(ix + 6, y + 12, 2, 1);
      t.fillStyle = '#7a3e2e'; t.fillRect(ix + 1, y + 7, 4, 1); t.fillStyle = 'rgba(242,239,230,0.7)'; t.fillRect(ix + 1, y + 3, 1, 3); t.fillRect(ix + 4, y + 2, 1, 3);
    }
    this.text(t, s2, ix + 12, y + 4, 1, C.n ? this.INK : '#e8a48c', null);
    const bx = ix + 12 + this.textW(s2, 1) + 8, by = y + 4, bh = 10, f = Math.round(bh * Math.min(1, C.v)), hot = C.v >= B.comfort.COLD;
    t.fillStyle = 'rgba(242,239,230,0.18)'; t.fillRect(bx, by, 4, bh);
    t.fillStyle = hot ? '#d8553f' : night ? '#c9c5e6' : '#9cc6e0'; t.fillRect(bx, by + bh - f, 4, f);
    t.fillStyle = '#f3dc9a'; t.fillRect(bx - 1, by + Math.round(bh * (1 - B.comfort.COLD)), 6, 1);
    const ic = night ? '#c9c5e6' : '#9cc6e0';   // a snowflake or a moon beside the meter
    t.fillStyle = ic; if (night) { for (const [dx, dy, ww] of [[3, 1, 2], [2, 2, 2], [1, 3, 2], [1, 4, 2], [1, 5, 2], [2, 6, 2], [3, 7, 2]]) t.fillRect(bx + 5 + dx, by + dy, ww, 1); }
    else { t.fillRect(bx + 10, by + 1, 1, 7); t.fillRect(bx + 7, by + 4, 7, 1); t.fillRect(bx + 8, by + 2, 1, 1); t.fillRect(bx + 12, by + 2, 1, 1); t.fillRect(bx + 8, by + 6, 1, 1); t.fillRect(bx + 12, by + 6, 1, 1); }
    return { x, y, w, h };
  }
  // words to lines no wider than maxW
  wrap(s, maxW, sc = 1) {
    const out = []; let line = '';
    for (const w of s.split(' ')) { const t2 = line ? line + ' ' + w : w; if (this.textW(t2, sc) <= maxW || !line) line = t2; else { out.push(line); line = w; } }
    if (line) out.push(line); return out;
  }
  // the story's cards (core/story.js): the arrival in three pages, the uncle's words at the bottom
  // of the scene, a letter on paper; any tap turns the card
  drawStory(t, v, W, H) {
    const c = v.storyUI, S = this.S, ST = S.story, co = B.STORY.COMPANY;
    const txt0 = (c.type === 'letter' ? ST.letters[c.key] : c.type === 'name' ? ST.nameAsk : ST[c.key][c.i] || '').replace('{co}', co).replace(/\{kit\}/g, c.kit || v.kitName), txt = c.district ? txt0.replace('{d}', S.districts[c.district]) : txt0;
    const nextB = (cx, y) => { const bw = Math.max(84, this.textW(S.next, 1) + 20); this.button(t, 'storyNext', S.next, cx, y, bw, true); };
    if (c.type === 'talk') {   // a speech card along the bottom: who speaks, what they say
      this.dim(t, W, H, 0.25);
      const cw = Math.min(W - 24, 360), lines = this.wrap(txt, cw - 32), ch = 30 + lines.length * 11 + 28, cx = Math.round(W / 2 - cw / 2), cy = H - ch - 8;
      this.panel(t, cx, cy, cw, ch, 'rgba(26,24,42,0.95)', this.LINE);
      this.text(t, S.who[c.who], cx + 16, cy + 9, 1, '#e2b84a', null);
      lines.forEach((l, i) => this.text(t, l, cx + 16, cy + 24 + i * 11, 1, this.INK, null));
      nextB(cx + cw - 16 - Math.max(84, this.textW(S.next, 1) + 20) / 2, cy + ch - 26);
    } else if (c.type === 'letter') {   // cream paper with a stamp, the sender's line at the bottom
      this.dim(t, W, H, 0.7);
      const cw = Math.min(W - 40, 300), lines = this.wrap(txt, cw - 36), ch = 36 + lines.length * 11 + 16 + 30, cx = Math.round(W / 2 - cw / 2), cy = Math.round(H / 2 - ch / 2);
      this.round(t, cx + 1, cy + 2, cw, ch, 2, 'rgba(20,18,30,0.4)'); this.round(t, cx, cy, cw, ch, 2, '#f4ecd6');
      t.fillStyle = '#e6dbc0'; for (let y = cy + 32; y < cy + ch - 34; y += 11) t.fillRect(cx + 14, y + 9, cw - 28, 1);   // ruled lines
      this.round(t, cx + cw - 26, cy + 6, 16, 18, 1, '#c8644e'); t.fillStyle = '#f4ecd6'; t.fillRect(cx + cw - 23, cy + 9, 10, 12); t.fillStyle = '#5f8fd8'; t.fillRect(cx + cw - 21, cy + 11, 6, 8);   // the stamp
      this.text(t, (c.note ? S.noteFrom : S.letterFrom) + ': ' + S.who[c.who], cx + 16, cy + 12, 1, '#a8782a', null);
      lines.forEach((l, i) => this.text(t, l, cx + 18, cy + 32 + i * 11, 1, '#3b3050', null));
      const sg = S.sign[c.who]; this.text(t, sg, cx + cw - 18 - this.textW(sg, 1), cy + 32 + lines.length * 11 + 4, 1, '#6a5a70', null);
      nextB(W / 2, cy + ch - 26);
    } else if (c.type === 'name') {   // the kitten's name: four that came to mind, two by two; no tap-anywhere here
      this.dim(t, W, H, 0.72);
      const N = B.STORY.KIT_NAMES, cw = Math.min(W - 40, 320), lines = this.wrap(txt, cw - 40), bw = Math.round((cw - 48) / 2), ch = 30 + lines.length * 12 + 2 * 30 + 12;
      const cx = Math.round(W / 2 - cw / 2), cy = Math.round(H / 2 - ch / 2), by = cy + 26 + lines.length * 12 + 6;
      this.panel(t, cx, cy, cw, ch, 'rgba(26,24,42,0.95)', this.LINE);
      lines.forEach((l, i) => this.textC(t, l, W / 2, cy + 16 + i * 12, 1, this.INK, null));
      N.forEach((n, i) => this.button(t, 'kitName' + i, n, W / 2 + (i % 2 ? 1 : -1) * (bw / 2 + 6), by + (i >> 1) * 30, bw, false));
      return;
    } else {   // the arrival and the uncle's leaving: a card in the middle, pages as dots
      this.dim(t, W, H, 0.72);
      const cw = Math.min(W - 40, 320), lines = this.wrap(txt, cw - 40), ch = 34 + lines.length * 12 + 40, cx = Math.round(W / 2 - cw / 2), cy = Math.round(H / 2 - ch / 2);
      this.panel(t, cx, cy, cw, ch, 'rgba(26,24,42,0.95)', this.LINE);
      if (c.type === 'intro') for (let i = 0; i < 3; i++) this.disc(t, W / 2 - 8 + i * 8, cy + 12, 2, i === c.i ? '#e2b84a' : 'rgba(201,197,230,0.4)');
      lines.forEach((l, i) => this.textC(t, l, W / 2, cy + 26 + i * 12, 1, this.INK, null));
      nextB(W / 2, cy + ch - 28);
    }
    this.buttons.push({ id: 'storyNext', x: 0, y: 0, w: W, h: H });   // a tap anywhere turns it
  }
  // the town map (core/districts.js): a painted map with a small pixel miniature of each district
  // (village, river, old town, hills, city) along one road; locked ones under a mist with what they need
  drawMap(t, v, W, H) {
    const M = v.mapUI, S = this.S, n = B.DISTRICTS.length;
    this.dim(t, W, H, 0.74);
    this.textC(t, S.mapTitle, W / 2, 6, 2, this.INK, null);
    const cw = Math.min(W - 24, 360), ch = Math.min(130, H - 54), cx = Math.round(W / 2 - cw / 2), cy = 26;
    this.round(t, cx + 1, cy + 2, cw, ch, 2, 'rgba(20,18,30,0.4)'); this.round(t, cx, cy, cw, ch, 2, '#e9dcb4');
    // the land: soft meadow patches, a river from the top through Riverside, painted dabs
    const R = new B.Rng(7); for (let k = 0; k < 240; k++) { t.fillStyle = ['#cfd49a', '#c4cc8c', '#d9d3a2', '#bfc98a'][k % 4]; t.fillRect(cx + 3 + Math.floor(R.next() * (cw - 9)), cy + 3 + Math.floor(R.next() * (ch - 8)), 3 + Math.floor(R.next() * 4), 2); }
    const P = B.DISTRICTS.map((D, i) => [Math.round(cx + cw * (0.12 + i * 0.19)), cy + (i % 2 ? Math.round(ch * 0.64) : Math.round(ch * 0.4))]);
    for (let y = cy + 2; y < cy + ch - 2; y++) { const x = Math.round((P[0][0] + P[1][0]) / 2 + 2 + Math.sin((y - cy) * 0.09) * 4); t.fillStyle = '#7fa6c4'; t.fillRect(x - 3, y, 6, 1); t.fillStyle = '#a9c6da'; t.fillRect(x - 1, y, 2, 1); }
    t.fillStyle = '#b89a6a'; for (let i = 0; i < n - 1; i++) for (let k = 0; k <= 16; k++) { const a = k / 16; t.fillRect(Math.round(P[i][0] + (P[i + 1][0] - P[i][0]) * a) - 1, Math.round(P[i][1] + 10 + (P[i + 1][1] - P[i][1]) * a), 3, 2); }   // the road
    B.DISTRICTS.forEach((D, i) => {
      const [x, y] = P[i], open = M.open.includes(D.id);
      this.miniature(t, D.id, x, y);
      if (D.final) { t.fillStyle = '#5a4a3a'; t.fillRect(x + 14, y - 16, 1, 9); t.fillStyle = '#c8644e'; t.fillRect(x + 15, y - 16, 5, 3); }   // the uncle's flag over his office
      if (!open) {   // mist: a pale wash broken into dabs, and a small padlock
        t.fillStyle = 'rgba(236,230,214,0.72)'; t.fillRect(x - 24, y - 18, 48, 34);
        const Rm = new B.Rng(11 + i); t.fillStyle = 'rgba(255,255,255,0.5)'; for (let k = 0; k < 14; k++) t.fillRect(x - 24 + Math.floor(Rm.next() * 44), y - 18 + Math.floor(Rm.next() * 32), 6, 2);
        t.fillStyle = '#6a5a70'; t.fillRect(x - 3, y - 1, 7, 5); t.fillRect(x - 2, y - 4, 1, 3); t.fillRect(x + 2, y - 4, 1, 3); t.fillRect(x - 2, y - 5, 5, 1);
      }
      const L2 = [[S.districts[D.id], open ? '#3b3050' : '#8a8070']];
      if (!open) L2.push([S.mapNeed.replace('{r}', D.rep.toFixed(1)).replace('{d}', D.day), '#a8782a']);
      else if (D.final) L2.push([M.done ? S.mapDone : S.mapUncle, '#8a3a6a']);
      else if (D.pay > 1) L2.push(['+' + Math.round((D.pay - 1) * 100) + '%', '#4a8a3a']);
      const y0 = i % 2 ? y + 20 : y - 22 - L2.length * 10;
      L2.forEach(([s2, c2], k) => { const hw = this.textW(s2, 1) / 2; this.textC(t, s2, Math.round(B.math.clamp(x, cx + hw + 4, cx + cw - hw - 4)), y0 + k * 10, 1, c2, null); });
    });
    this.button(t, 'mapBack', S.mapBack, W / 2, cy + ch + 6, 120, false);
  }
  // one district as a tiny painted diorama, about 44 x 30 px, centred on (x, y)
  miniature(t, id, x, y) {
    const r = (a, b, w, h, c) => { t.fillStyle = c; t.fillRect(x + a, y + b, w, h); };
    const house = (a, b, wall, roof) => { r(a, b, 8, 6, wall); r(a - 1, b - 3, 10, 3, roof); r(a + 1, b - 4, 6, 1, roof); r(a + 3, b + 2, 2, 4, '#5a4038'); };
    const tree = (a, b) => { r(a, b - 6, 5, 5, '#6f8f4a'); r(a + 1, b - 7, 3, 1, '#86a85a'); r(a + 2, b - 1, 1, 3, '#6a4a30'); };
    r(-22, 6, 44, 6, '#9fb86a'); r(-20, 4, 40, 2, '#a9c072');   // the ground the miniature stands on
    if (id === 'village') { house(-16, -1, '#e8d8b0', '#c8644e'); house(-2, 0, '#f0e2c0', '#a8582e'); tree(10, 6); tree(15, 4); for (let k = 0; k < 4; k++) r(-20 + k * 4, 8, 2, 3, '#c8b060'); }
    else if (id === 'riverside') { r(-22, 7, 44, 3, '#7fa6c4'); r(-6, 3, 12, 3, '#a08060'); r(-6, 2, 1, 4, '#7a6048'); r(5, 2, 1, 4, '#7a6048'); house(-18, -2, '#e0d4b8', '#5f7f9a'); house(9, -2, '#efe4c8', '#c8644e'); tree(-4, -2); }
    else if (id === 'oldtown') { r(-18, -6, 12, 12, '#c8b89a'); r(-18, -8, 12, 2, '#8a7a6a'); for (let k = 0; k < 3; k++) r(-16 + k * 4, -4, 2, 3, '#5a4a48'); r(-2, -14, 6, 20, '#b8a888'); r(-3, -17, 8, 3, '#7a5a4a'); r(0, -10, 2, 3, '#4a3a38'); house(8, 0, '#d8c8a8', '#a8582e'); }
    else if (id === 'hills') { for (const [a, w, c] of [[-22, 26, '#86a85a'], [-4, 26, '#7a9a50'], [-14, 20, '#95b464']]) { for (let k = 0; k < w; k++) { const hh = Math.round(Math.sin(k / w * Math.PI) * (a === -14 ? 9 : 12)); r(a + k, 6 - hh, 1, hh, c); } } tree(-14, -2); tree(8, -4); house(-2, -1, '#efe4c8', '#a8582e'); }
    else if (id === 'city') { for (const [a, h, c] of [[-20, 14, '#9aa4b4'], [-12, 22, '#b4bcc8'], [-3, 18, '#8a94a8'], [6, 26, '#a8b0c0'], [14, 12, '#c0c6d0']]) { r(a, 6 - h, 8, h, c); for (let k = 2; k < h - 2; k += 4) { r(a + 2, 6 - h + k, 1, 2, '#e8d890'); r(a + 5, 6 - h + k, 1, 2, '#e8d890'); } } }
  }

  // a condition bar: green to red, 30 px
  condBar(t, x, y, c) {
    const w = 30; t.fillStyle = 'rgba(42,36,56,0.25)'; t.fillRect(x, y, w, 4);
    t.fillStyle = c > 0.7 ? '#7fb35a' : c > 0.45 ? '#e2b84a' : '#d8553f'; t.fillRect(x, y, Math.round(w * c), 4);
  }
  // a tiny mower pictogram: a ride-on or a walk-behind, in its paint
  mowerIcon(t, x, y, id, paint = 0) {
    const P = B.PAINTS[paint].map(c => 'rgb(' + c.map(k => Math.round(k * 255)).join(',') + ')'), push = B.mowers.spec(id).kind === 'push';
    t.fillStyle = '#2a2438';
    if (push) { t.fillRect(x + 1, y + 7, 3, 3); t.fillRect(x + 8, y + 7, 3, 3); t.fillStyle = P[0]; t.fillRect(x, y + 4, 12, 4); t.fillStyle = '#2a2438'; t.fillRect(x + 11, y, 1, 5); t.fillRect(x + 9, y, 3, 1); }
    else { t.fillRect(x, y + 6, 4, 4); t.fillRect(x + 10, y + 7, 3, 3); t.fillStyle = P[0]; t.fillRect(x + 1, y + 3, 12, 4); t.fillStyle = P[1]; t.fillRect(x + 8, y + 2, 5, 2); t.fillStyle = '#2a2438'; t.fillRect(x + 2, y, 3, 3); }
  }
  // the classifieds: your machine (or the rental) on top, then new and used mowers to buy
  drawMarket(t, v, W, H) {
    if (v.marketUI.tab === 'homes') { this.drawHomes(t, v, W, H); return; }
    if (v.marketUI.tab === 'garden') { this.drawGarden(t, v, W, H); return; }
    const S = this.S, o = v.marketUI, G = v.gear, ink = '#3b3050', dim = '#8a7f88', list = o.list;
    this.dim(t, W, H, 0.6);
    const rh = 14, cw = this.paperW(W), chh = 24 + 22 + list.length * rh + 6 + 26, cx = Math.round(W / 2 - cw / 2), cy = Math.max(4, Math.round(H / 2 - chh / 2));
    t.fillStyle = 'rgba(20,18,30,0.35)'; t.fillRect(cx + 3, cy + 3, cw, chh);
    t.fillStyle = '#f1ead8'; t.fillRect(cx, cy, cw, chh);
    t.fillStyle = '#d9cfb6'; for (let yy = cy + 46; yy < cy + chh - 30; yy += 2) t.fillRect(cx + 8, yy, cw - 16, 1);   // newsprint
    this.marketTabs(t, v, W, cy);
    t.fillStyle = '#3b3050'; t.fillRect(cx + 8, cy + 18, cw - 16, 1);
    // yours (or the hire shop's) on top
    let y = cy + 24; t.fillStyle = '#e4dbc2'; t.fillRect(cx + 8, y - 2, cw - 16, 18);
    this.mowerIcon(t, cx + 14, y + 1, G.id, G.paint);
    this.text(t, S.mowerNames[G.id], cx + 32, y + 4, 1, ink, null);
    const nx = cx + 32 + this.textW(S.mowerNames[G.id], 1) + 8;
    if (G.rented) this.text(t, S.rented + ' ' + o.rent + ' ' + S.perDay, nx, y + 4, 1, dim, null);
    else {
      this.condBar(t, nx, y + 6, G.cond);
      const lb = S.sell + ' ' + o.value, bw = this.textW(lb, 1) + 26, bx = cx + cw - 12 - bw;
      this.panel(t, bx, y - 1, bw, 15, 'rgba(255,255,255,0.5)', '#b9ad92'); this.text(t, lb, bx + 7, y + 3, 1, ink, null); this.coin(t, bx + bw - 13, y + 4);
      this.buttons.push({ id: 'mkSell', x: bx, y: y - 1, w: bw, h: 15 });
    }
    y += 22;
    list.forEach((l, i) => {
      const yy = y + i * rh, cost = (v.sale ? B.sale.cut(l.price) : l.price) - o.value, can = v.money >= cost;   // below zero: the trade-in is worth more, the difference comes back
      this.mowerIcon(t, cx + 14, yy + 1, l.id, l.used ? (i % 5) : 0);
      this.text(t, S.mowerNames[l.id], cx + 32, yy + 4, 1, ink, null);
      const tx = cx + 32 + Math.max(...list.map(q => this.textW(S.mowerNames[q.id], 1))) + 8;   // the tags line up in a column
      this.text(t, l.used ? S.usedTag : S.newTag, tx, yy + 4, 1, l.used ? '#a0663a' : '#5a7a3a', null);
      if (l.used) this.condBar(t, tx + this.textW(S.usedTag, 1) + 6, yy + 6, l.cond);
      const lb = cost < 0 ? '+' + -cost : '' + cost, bw = Math.max(64, this.textW(lb, 1) + 26), bx = cx + cw - 12 - bw;   // a price tag, as on the garden page
      this.panel(t, bx, yy, bw, 13, can ? '#e2b84a' : 'rgba(42,36,56,0.12)', can ? '#c69a2e' : '#b9ad92');
      this.text(t, lb, bx + 7, yy + 3, 1, can ? '#2a2438' : dim, null); this.coin(t, bx + bw - 13, yy + 4);
      if (can) this.buttons.push({ id: 'mkBuy' + i, x: bx, y: yy, w: bw, h: 13 });
    });
    { const bw = 110, bx = Math.round(W / 2 - bw / 2), by = cy + chh - 24; this.panel(t, bx, by, bw, 18, 'rgba(42,36,56,0.08)', '#b9ad92'); this.textC(t, S.close2, W / 2, by + 6, 1, ink, null); this.buttons.push({ id: 'mkClose', x: bx, y: by, w: bw, h: 18 }); }
  }
  // the newspaper's two pages, mowers and homes: two headings either side of the centre, the open one underlined
  marketTabs(t, v, W, cy) {
    const S = this.S, tab = v.marketUI.tab || 'mowers';
    const tabs = v.has.garden ? [['mowers', S.marketTitle, -1], ['homes', S.homesTitle, 0], ['garden', S.gardenTitle, 1]] : [['mowers', S.marketTitle, -0.5], ['homes', S.homesTitle, 0.5]];   // the garden page comes with its letter
    tabs.forEach(([id, label, side]) => {
      const tw = this.textW(label, 1), x = Math.round(W / 2 + side * 100 - tw / 2), on = tab === id;
      this.text(t, label, x, cy + 6, 1, on ? '#3b3050' : '#8a7f88', null);
      if (on) { t.fillStyle = '#c69a2e'; t.fillRect(x, cy + 14, tw, 2); }
      this.buttons.push({ id: 'mkTab_' + id, x: x - 8, y: cy, w: tw + 16, h: 18 });
    });
    t.fillStyle = '#b9ad92'; if (v.has.garden) { t.fillRect(W / 2 - 50, cy + 5, 1, 9); t.fillRect(W / 2 + 50, cy + 5, 1, 9); } else t.fillRect(W / 2, cy + 5, 1, 9);
  }
  // the garden page: things for your yard in two columns, bought ones ticked (core/garden.js)
  // the newspaper is one size on every page: as wide as fits, at most 340
  paperW(W) { return Math.min(340, W - 8); }
  // the garden page: one row per thing (like the mowers page), bought ones marked (core/garden.js)
  drawGarden(t, v, W, H) {
    const S = this.S, ink = '#3b3050', dim = '#8a7f88', G = B.GARDEN, rh = 13, cw = this.paperW(W);
    this.dim(t, W, H, 0.6);
    const chh = 24 + G.length * rh + 16 + 26, cx = Math.round(W / 2 - cw / 2), cy = Math.max(2, Math.round(H / 2 - chh / 2));
    t.fillStyle = 'rgba(20,18,30,0.35)'; t.fillRect(cx + 3, cy + 3, cw, chh);
    t.fillStyle = '#f1ead8'; t.fillRect(cx, cy, cw, chh);
    t.fillStyle = '#d9cfb6'; for (let yy = cy + 24; yy < cy + chh - 30; yy += 2) t.fillRect(cx + 8, yy, cw - 16, 1);
    this.marketTabs(t, v, W, cy);
    t.fillStyle = '#3b3050'; t.fillRect(cx + 8, cy + 18, cw - 16, 1);
    G.forEach((it, i) => {
      const y = cy + 24 + i * rh, own = v.garden.includes(it.id), cost = v.sale ? B.sale.cut(it.price) : it.price, can = !own && v.money >= cost;
      this.text(t, S.gardenNames[it.id], cx + 14, y + 3, 1, ink, null);
      const lb = '' + cost, bw = Math.max(64, this.textW(lb, 1) + 26), bx = cx + cw - 12 - bw;
      if (own) { this.textC(t, S.gardenOwned, Math.round(bx + bw / 2), y + 3, 1, '#5a7a3a', null); return; }
      this.panel(t, bx, y, bw, 12, can ? '#e2b84a' : 'rgba(42,36,56,0.12)', can ? '#c69a2e' : '#b9ad92');
      this.text(t, lb, bx + 7, y + 2, 1, can ? '#2a2438' : dim, null); this.coin(t, bx + bw - 13, y + 3);
      if (can) this.buttons.push({ id: 'mkGarden_' + it.id, x: bx, y, w: bw, h: 12 });
    });
    this.textC(t, S.gardenNote, W / 2, cy + chh - 36, 1, dim, null);
    { const bw = 110, bx = Math.round(W / 2 - bw / 2), by = cy + chh - 24; this.panel(t, bx, by, bw, 18, 'rgba(42,36,56,0.08)', '#b9ad92'); this.textC(t, S.close2, W / 2, by + 6, 1, ink, null); this.buttons.push({ id: 'mkClose', x: bx, y: by, w: bw, h: 18 }); }
  }
  // a tiny house pictogram in the colours of each home
  homeIcon(t, x, y, i) {
    const C = [['#d8c9a0', '#8a5a3a', '#6f8a7a'], ['#c7d6b0', '#a0463a', '#f1ead8'], ['#a9bcd0', '#3b3050', '#e2b84a']][i];
    t.fillStyle = C[1]; for (let k = 0; k < 5; k++) t.fillRect(x + 5 - k * 1.2 | 0, y + k, 6 + k * 2.4 | 0, 1);
    t.fillStyle = C[0]; t.fillRect(x + 1, y + 5, 14, 8); t.fillStyle = C[2]; t.fillRect(x + 3, y + 7, 3, 3);
    if (i >= 1) t.fillRect(x + 10, y + 7, 3, 3);
    t.fillStyle = '#5a3a2a'; t.fillRect(x + 7, y + 8, 2, 5); if (i === 2) { t.fillStyle = '#6f9a4a'; t.fillRect(x - 2, y + 10, 3, 3); t.fillRect(x + 15, y + 10, 3, 3); }
  }
  // the property page: the three homes, where you live now, and a removal fee to move up
  // the homes page: tap an advert to look at it, then Move in under the list (moving is a big
  // step, so it is never one stray tap); the home you live in is tinted and picked at first
  drawHomes(t, v, W, H) {
    const S = this.S, o = v.marketUI, ink = '#3b3050', dim = '#8a7f88', rh = 30, n = B.HOMES.length, cw = this.paperW(W);
    const pick = o.pick == null ? v.home : o.pick, nameW = Math.max(...B.HOMES.map(q => this.textW(S.homeNames[q.id], 1)));
    this.dim(t, W, H, 0.6);
    const chh = 24 + n * rh + 4 + 26, cx = Math.round(W / 2 - cw / 2), cy = Math.max(4, Math.round(H / 2 - chh / 2));
    t.fillStyle = 'rgba(20,18,30,0.35)'; t.fillRect(cx + 3, cy + 3, cw, chh);
    t.fillStyle = '#f1ead8'; t.fillRect(cx, cy, cw, chh);
    t.fillStyle = '#d9cfb6'; for (let yy = cy + 24; yy < cy + chh - 30; yy += 2) t.fillRect(cx + 8, yy, cw - 16, 1);
    this.marketTabs(t, v, W, cy);
    t.fillStyle = '#3b3050'; t.fillRect(cx + 8, cy + 18, cw - 16, 1);
    B.HOMES.forEach((h, i) => {
      const y = cy + 23 + i * rh, here = i === v.home, x0 = cx + 8, w0 = cw - 16;
      if (here) { t.fillStyle = '#e4dbc2'; t.fillRect(x0, y, w0, rh - 2); }
      if (i === pick) this.panel(t, x0, y, w0, rh - 2, 'rgba(0,0,0,0)', '#c69a2e');
      this.homeIcon(t, cx + 16, y + 6, i);
      this.text(t, S.homeNames[h.id], cx + 42, y + 4, 1, ink, null);
      this.text(t, S.homePerks[h.id], cx + 42, y + 16, 1, dim, null);
      const rent = '' + h.rent, rw = this.textW(rent, 1), pw = this.textW(S.perMonth, 1), rx = Math.min(cx + 42 + nameW + 10, cx + cw - 14 - rw - 10 - pw);
      this.text(t, rent, rx, y + 4, 1, '#a0663a', null); this.coin(t, rx + rw + 2, y + 5); this.text(t, S.perMonth, rx + rw + 10, y + 4, 1, '#a0663a', null);
      if (here) this.text(t, S.youLiveHere, cx + cw - 14 - this.textW(S.youLiveHere, 1), y + 4, 1, '#5a7a3a', null);
      this.buttons.push({ id: 'mkPick' + i, x: x0, y, w: w0, h: rh - 2 });
    });
    // Close on the left, Move in (with the fee) on the right: two equal buttons
    const h = B.HOMES[pick], here = pick === v.home, fee = pick > v.home ? h.fee : 0, can = !here && v.money >= fee;
    const lb = here ? S.youLiveHere : fee ? S.moveIn + ' ' + fee : S.moveIn, bw = Math.max(110, this.textW(lb, 1) + (fee ? 30 : 18), this.textW(S.close2, 1) + 18), by = cy + chh - 24, gap = 8;
    const bx1 = Math.round(W / 2 - gap / 2 - bw), bx2 = Math.round(W / 2 + gap / 2);
    this.panel(t, bx1, by, bw, 18, 'rgba(42,36,56,0.08)', '#b9ad92'); this.textC(t, S.close2, bx1 + bw / 2, by + 6, 1, ink, null); this.buttons.push({ id: 'mkClose', x: bx1, y: by, w: bw, h: 18 });
    this.panel(t, bx2, by, bw, 18, can ? '#e2b84a' : 'rgba(42,36,56,0.12)', can ? '#c69a2e' : '#b9ad92');
    const tw = this.textW(lb, 1) + (fee ? 12 : 0), tx = Math.round(bx2 + bw / 2 - tw / 2);
    this.text(t, lb, tx, by + 5, 1, can ? '#2a2438' : dim, null); if (fee) this.coin(t, tx + tw - 8, by + 6);
    if (can) this.buttons.push({ id: 'mkMove' + pick, x: bx2, y: by, w: bw, h: 18 });
  }
  // the garage close-up: two equal cards either side of the mower — looks on the left,
  // the workbench on the right (wash, whetstone, engine) — and Done centred under the mower
  drawTune(t, v, W, H) {
    const S = this.S, T = v.tuneUI, G = v.gear, P = v.tunePrice;
    const left = [['paint', S.paint], ['sticker', S.stickers], ['spoiler', S.spoiler], ['engine', S.engine]];
    const right = [['wash', T.washing ? S.washing : S.wash], ['sharpen', S.sharpen], ['fix', S.repairBtn], ['cond', S.condition]];
    const cw = Math.min(140, Math.floor((W - 24) * 0.36)), rh = 24, chh = 30 + 4 * rh + 4, cy = Math.round((H - 26) / 2 - chh / 2);
    const card = (cx, title, rows) => {
      this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.88)', this.LINE);
      this.textC(t, title, cx + cw / 2, cy + 9, 1, this.INK, null);
      rows.forEach(([id, label], i) => {
        const y = cy + 26 + i * rh, price = P[id] == null ? 0 : P[id], rx = cx + cw - 15;
        if (id === 'cond') { const s2 = S.condition + ' ' + Math.round(G.cond * 100) + '%'; this.textC(t, s2, cx + cw / 2, y + 7, 1, G.cond < 0.6 ? '#e8a06a' : '#d6d2e6', null); return; }
        const on = id === 'wash' && T.washing, can = price <= 0 ? price === 0 : v.money >= price;
        const idle = id === 'fix' && price === 0 && G.cond >= 0.89 || id === 'sharpen' && G.sharp >= 0.995;
        this.panel(t, cx + 8, y, cw - 16, 20, on ? '#e2b84a' : 'rgba(255,255,255,0.08)', on ? '#f3dc9a' : this.LINE);
        this.text(t, label, cx + 15, y + 7, 1, on ? '#2a2438' : (can && !idle || price < 0 ? this.INK : '#8a869a'), null);
        const val = (s2, c) => this.text(t, s2, rx - this.textW(s2, 1), y + 7, 1, c, null);
        if (id === 'paint') B.PAINTS[G.paint].forEach((c, k) => { t.fillStyle = 'rgb(' + c.map(q => Math.round(q * 255)).join(',') + ')'; t.fillRect(rx - 24 + k * 8, y + 6, 7, 8); });
        else if (price > 0) { const s2 = String(price), w2 = this.textW(s2, 1); this.text(t, s2, rx - 10 - w2, y + 7, 1, can ? '#f3dc9a' : '#8a869a', null); this.coin(t, rx - 7, y + 8); }
        else if (id === 'engine') val('+' + G.engine, '#b8d68a');
        else if (id === 'wash') val(Math.round(G.dirt * 100) + '%', on ? '#2a2438' : '#d6d2e6');
        else if (id === 'sharpen') val(Math.round(G.sharp * 100) + '%', G.sharp < 0.6 ? '#e8a06a' : '#d6d2e6');
        else if (id === 'fix') val(Math.round(G.cond * 100) + '%', '#8a869a');
        else val(id === 'sticker' ? String(G.sticker) : (G.spoiler ? S.yes : S.no), '#d6d2e6');
        if (can && !idle || id === 'wash') this.buttons.push({ id: 'tune_' + id, x: cx + 8, y, w: cw - 16, h: 20 });
      });
    };
    card(12, S.tuning, left); card(W - 12 - cw, S.workbench, right);
    this.button(t, 'tuneDone', S.done2, W / 2, H - 26, cw, true);
    if (T.washing) {
      this.textC(t, S.washHint, W / 2, 12, 1, this.INK, this.SHADE);
      if (v.point && v.hold) { const x = Math.round(v.point.u * W), y = Math.round(v.point.v * H); t.fillStyle = '#e8c24a'; t.fillRect(x - 6, y - 4, 12, 8); t.fillStyle = '#c9a23a'; t.fillRect(x - 6, y + 2, 12, 2); t.fillStyle = '#f4f1e6'; t.fillRect(x - 3, y - 6, 2, 2); t.fillRect(x + 2, y - 7, 2, 2); }
    }
  }
  // the workbench minigames (core/repair.js): one card, drawn in the same card units as core
  drawRepair(t, v, W, H) {
    const S = this.S, R = v.repairUI, K = B.repair, k = K.CARD * H, X = x => W / 2 + x * k, Y = y => H / 2 + y * k;
    const blade = R.kind === 'blade', cw = Math.min(W - 16, Math.max(Math.round(1.5 * k), ...(blade ? [S.bladeHint, S.tooFast, S.offEdge] : [S.engineHint, S.plugHint, S.boltsFirst]).map(s2 => this.textW(s2, 1) + 28))), chh = H - 8, cx = Math.round(W / 2 - cw / 2), cy = 4;
    this.dim(t, W, H, 0.55);
    this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.95)', this.LINE);
    this.textC(t, blade ? S.bladeTitle : S.engineTitle, W / 2, cy + 9, 1, this.INK, null);
    const msg = R.done ? (blade ? S.sharpDone : S.fixDone) : R.msgT > 0 ? S[R.msg] : blade ? S.bladeHint : (R.cond0 < 0.6 && R.bolts.every(b => b.turn >= 1) ? S.plugHint : S.engineHint);
    this.textC(t, msg, W / 2, cy + 22, 1, R.done ? '#b8d68a' : R.msgT > 0 ? '#e8a06a' : '#d6d2e6', null);
    // the bench top: warm wood with planks
    const bx0 = cx + 6, bx1 = cx + cw - 6, by0 = Math.round(Y(-0.3)), by1 = cy + chh - 32;
    t.fillStyle = '#6e5038'; t.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
    t.fillStyle = '#5e4330'; for (let y = by0 + 11; y < by1; y += 12) t.fillRect(bx0, y, bx1 - bx0, 1);
    t.fillStyle = '#7c5b40'; for (let y = by0 + 3; y < by1; y += 12) t.fillRect(bx0 + ((y * 7) % 23), y, 14, 1);
    if (blade) this.drawWhetstone(t, R, X, Y, k); else this.drawBench(t, R, X, Y, k, v);
    // progress strip and Done
    const p = B.modes.repair.progress(R), pw = Math.floor((cw - 36) / 2), px0 = cx + 12;
    this.panel(t, px0, cy + chh - 26, pw, 20, 'rgba(255,255,255,0.08)', this.LINE);
    t.fillStyle = '#b8d68a'; t.fillRect(px0 + 3, cy + chh - 23, Math.round((pw - 6) * p), 14);
    this.button(t, 'rpDone', S.done2, cx + cw - 12 - pw / 2, cy + chh - 26, pw, R.done);
  }
  drawWhetstone(t, R, X, Y, k) {
    const K = B.repair, x0 = Math.round(X(K.X0)), x1 = Math.round(X(K.X1)), top = Math.round(Y(-0.07)), edge = Math.round(Y(K.EDGE_Y));
    // the blade: a long steel bar with a bolt hole, the bevel along its lower edge
    t.fillStyle = '#4a4c58'; t.fillRect(x0 - 2, top + 2, x1 - x0 + 4, edge - top + 2);          // shadow
    t.fillStyle = '#7c8090'; t.fillRect(x0, top, x1 - x0, edge - top - 4);
    t.fillStyle = '#9498a8'; t.fillRect(x0, top, x1 - x0, 2);
    t.fillStyle = '#5c606e'; t.fillRect(x0, edge - 6, x1 - x0, 2);
    this.disc(t, X(0), (top + edge) / 2 - 2, 4, '#2e2a3a'); this.ring(t, X(0), (top + edge) / 2 - 2, 5, '#5c606e');
    const sw = (x1 - x0) / K.N;
    R.edge.forEach((e, i) => {
      const a = Math.round(x0 + i * sw), b = Math.round(x0 + (i + 1) * sw);
      const q = B.math.clamp((e - 0.45) / 0.55, 0, 1), mix = (c0, c1) => 'rgb(' + c0.map((c, j) => Math.round(c + (c1[j] - c) * q)).join(',') + ')';
      t.fillStyle = mix([128, 96, 72], [214, 222, 232]); t.fillRect(a, edge - 4, b - a, 4);
      t.fillStyle = mix([104, 78, 60], [178, 186, 200]); t.fillRect(a, edge, b - a, 2);
      if (e > 0.95 && ((R.t * 3 + i * 0.37) % 1) < 0.25) { t.fillStyle = '#ffffff'; t.fillRect(a + (sw >> 1), edge - 4, 2, 2); }
      else if (e < 0.6) { t.fillStyle = '#6e5242'; t.fillRect(a + ((i * 5) % Math.max(1, sw - 3)), edge - 2, 3, 1); }
    });
    for (const s of R.sparks) { const q = s.t / 0.4; t.fillStyle = q < 0.5 ? '#ffe08a' : '#e88a3a'; t.fillRect(Math.round(X(s.x + s.vx * s.t)), Math.round(Y(s.y + s.vy * s.t + 1.6 * s.t * s.t)), 2, 2); }
    // the stone: under the finger, or resting on the bench
    const sx = R.stone ? X(R.stone.x) : X(0), sy = R.stone ? Y(R.stone.y) : Y(0.3), w = Math.round(0.2 * k), h = Math.round(0.07 * k);
    t.fillStyle = '#3a3448'; t.fillRect(Math.round(sx - w / 2) + 2, Math.round(sy - h / 2) + 2, w, h);
    t.fillStyle = '#6a7894'; t.fillRect(Math.round(sx - w / 2), Math.round(sy - h / 2), w, h);
    t.fillStyle = '#8494b0'; t.fillRect(Math.round(sx - w / 2), Math.round(sy - h / 2), w, 2);
    t.fillStyle = '#56627c'; for (let i = 3; i < w - 2; i += 5) t.fillRect(Math.round(sx - w / 2) + i, Math.round(sy - h / 2) + 3 + (i % 3), 1, 1);
  }
  drawBench(t, R, X, Y, k, v) {
    const K = B.repair, S = this.S;
    // the engine under its cover: dark block, cooling fins, the cover plate
    const ex0 = X(-0.44), ex1 = X(0.44), ey0 = Y(-0.3), ey1 = Y(0.28);
    t.fillStyle = '#2a2632'; t.fillRect(Math.round(ex0) + 3, Math.round(ey0) + 3, Math.round(ex1 - ex0), Math.round(ey1 - ey0));
    t.fillStyle = '#4c4a58'; t.fillRect(Math.round(ex0), Math.round(ey0), Math.round(ex1 - ex0), Math.round(ey1 - ey0));
    t.fillStyle = '#3e3c4a'; for (let y = Math.round(Y(-0.13)); y < Y(0.13); y += 4) { t.fillRect(Math.round(X(-0.24)), y, Math.round(X(-0.08) - X(-0.24)), 2); t.fillRect(Math.round(X(0.08)), y, Math.round(X(0.24) - X(0.08)), 2); }
    t.fillStyle = '#5e5c6c'; t.fillRect(Math.round(ex0), Math.round(ey0), Math.round(ex1 - ex0), 2);
    // the plug socket
    this.disc(t, X(K.PLUG[0]), Y(K.PLUG[1]), 6, '#24202c');
    const plug = (x, y, old, lift) => {
      x = Math.round(x); y = Math.round(y - lift);
      t.fillStyle = '#efe8da'; t.fillRect(x - 3, y - 12, 6, 9);                 // ceramic
      t.fillStyle = '#c8c0b0'; t.fillRect(x + 1, y - 12, 2, 9);
      t.fillStyle = '#9aa0ac'; t.fillRect(x - 2, y - 14, 4, 2);                 // terminal
      t.fillStyle = '#7c8090'; t.fillRect(x - 5, y - 3, 10, 4);                 // hex
      t.fillStyle = old ? '#1c1a20' : '#b0b4c0'; t.fillRect(x - 2, y + 1, 4, 4); // tip: soot or clean
      if (old) { t.fillStyle = '#3a3640'; t.fillRect(x - 5, y - 1, 3, 2); }
    };
    const need = R.cond0 < 0.6;
    if (need) {
      // the tray with the new plug, and where the old one is put
      const tx = X(K.TRAY[0]), ty = Y(K.TRAY[1]), ox = X(-K.TRAY[0]);
      this.round(t, Math.round(tx - 16), Math.round(ty - 6), 32, 14, 3, '#3a3448'); this.round(t, Math.round(ox - 16), Math.round(ty - 6), 32, 14, 3, '#3a3448');
      if (R.plug === 'old') { plug(X(R.px), Y(R.py), true, R.held === 'old' ? 4 : 0); plug(tx, ty + 4, false, 0); }
      else { plug(ox, ty + 4, true, 0); plug(X(R.px), Y(R.py) + (R.plug === 'ok' || R.held ? 0 : 4), false, R.held === 'new' ? 4 : 0); }
      if (R.plug === 'out' || R.plug === 'old') { const s2 = String(R.cost), w2 = this.textW(s2, 1) + 10; this.text(t, s2, Math.round(tx - w2 / 2), Math.round(ty + 14), 1, '#f3dc9a', this.SHADE); this.coin(t, Math.round(tx + w2 / 2 - 7), Math.round(ty + 15)); }
    } else plug(X(K.PLUG[0]), Y(K.PLUG[1]), false, 0);
    // bolts: loose ones stand proud and glint; the turning slot shows the angle
    const first = R.bolts.find(b => b.turn < 1);
    R.bolts.forEach(b => {
      const x = Math.round(X(b.x)), y = Math.round(Y(b.z)), up = Math.round((1 - b.turn) * 3);
      t.fillStyle = '#24202c'; this.disc(t, x + 1, y + 1, 6, '#24202c');
      this.disc(t, x, y - up, 6, b.turn >= 1 ? '#8a8e9c' : '#b4b8c4'); this.ring(t, x, y - up, 6, '#5c606e');
      t.fillStyle = '#3a3640'; for (let r = -4; r <= 4; r++) t.fillRect(Math.round(x + Math.cos(b.a) * r), Math.round(y - up + Math.sin(b.a) * r), 1, 1);
      if (b.turn < 1 && b.turn > 0) { t.fillStyle = '#b8d68a'; for (let a = 0; a < b.turn * Math.PI * 2; a += 0.15) t.fillRect(Math.round(x + Math.cos(a - Math.PI / 2) * 10), Math.round(y - up + Math.sin(a - Math.PI / 2) * 10), 1, 1); }
      if (b === first && !R.bolt && (R.t * 2 | 0) % 2 === 0) {   // the circling hint: a clockwise arc with an arrowhead
        t.fillStyle = '#f3dc9a'; for (let a = -1.2; a < 1.6; a += 0.12) t.fillRect(Math.round(x + Math.cos(a) * 12), Math.round(y - up + Math.sin(a) * 12), 1, 1);
        const ax = x + Math.cos(1.6) * 12, ay = y - up + Math.sin(1.6) * 12; t.fillRect(Math.round(ax) - 1, Math.round(ay) - 2, 3, 1); t.fillRect(Math.round(ax) + 1, Math.round(ay) - 3, 1, 3);
      }
    });
    if (v.point && v.hold && !R.held) { const x = Math.round(v.point.u * v.w), y = Math.round(v.point.v * v.h); this.ring(t, x, y, 4, 'rgba(243,220,154,0.8)'); }
  }
  // settings: language as three equal segments, vibration as a switch, then Done
  drawSettings(t, v, W, H) {
    const S = this.S, st = v.settings, ink = this.INK;
    this.buttons = [];
    this.dim(t, W, H, 0.7);
    const LN = ['English', 'Русский', 'Azərbaycan'], cw = Math.max(240, 3 * (Math.max(...LN.map(n => this.textW(n, 1))) + 16) + 32), chh = v.settings.page === 'gfx' ? Math.min(H - 6, 176) : 166, cx = Math.round(W / 2 - cw / 2), cy = Math.round(H / 2 - chh / 2);
    this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.95)', this.LINE);
    this.textC(t, S.settings, W / 2, cy + 12, 2, ink, null);
    // language
    this.text(t, S.language, cx + 16, cy + 40, 1, '#d6d2e6', null);
    const langs = [['en', 'English'], ['ru', 'Русский']], sw = Math.floor((cw - 32) / 2), sy = cy + 52;   // Azerbaijani is off for now (user, 2026-12-07); its strings stay in the code
    langs.forEach(([id, name], i) => {
      const x = cx + 16 + i * sw, on = st.lang === id;
      this.panel(t, x, sy, sw - (i < 1 ? 2 : 0), 18, on ? '#e2b84a' : 'rgba(255,255,255,0.06)', on ? '#f3dc9a' : 'rgba(201,197,230,0.5)');
      this.textC(t, name, x + (sw - 2) / 2, sy + 6, 1, on ? '#2a2438' : ink, null);
      this.buttons.push({ id: 'lang_' + id, x, y: sy, w: sw - 2, h: 18 });
    });
    // switches, one row each: sound, vibration; then the graphics row that opens its own card
    const sw2 = (id, label, on, vy) => {
      const tx = cx + cw - 16 - 26;
      this.text(t, label, cx + 16, vy + 4, 1, '#d6d2e6', null);
      this.round(t, tx, vy, 26, 14, 4, on ? '#7fb35a' : '#5a5966');
      this.disc(t, on ? tx + 19 : tx + 7, vy + 7, 5, '#f2efe6');
      this.buttons.push({ id, x: cx + 10, y: vy - 3, w: cw - 20, h: 20 });
    };
    [['sound', S.sound, st.sound], ['vibro', S.vibration, st.vibro]].forEach(([id, label, on], i) => sw2(id, label, on, cy + 78 + i * 19));
    { const vy = cy + 78 + 2 * 19, val = S.quality[st.gfx] + '  >', vw = this.textW(val, 1);
      this.text(t, S.graphics, cx + 16, vy + 4, 1, '#d6d2e6', null);
      this.text(t, val, cx + cw - 16 - vw, vy + 4, 1, '#e2b84a', null);
      this.buttons.push({ id: 'gfxOpen', x: cx + 10, y: vy - 3, w: cw - 20, h: 20 }); }
    // bottom row: send the heat log (secondary), done (primary); equal widths
    const bw = Math.max(96, this.textW(S.shareLog, 1) + 20, this.textW(S.done2, 1) + 20), by = cy + chh - 28;
    this.button(t, 'shareLog', S.shareLog, W / 2 - bw / 2 - 4, by, bw, false);
    this.button(t, 'setDone', S.done2, W / 2 + bw / 2 + 4, by, bw, true);
    if (st.page === 'gfx') this.drawGraphics(t, v, cx, cy, cw, chh, sw2);
  }
  // the graphics card, over the settings card and the same size: the quality preset as four
  // equal segments, then shadows, wind, effects and the battery saver as switches
  drawGraphics(t, v, cx, cy, cw, chh, sw2) {
    const S = this.S, st = v.settings, ink = this.INK;
    this.buttons = [];
    this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,1)', this.LINE);
    this.textC(t, S.graphics, cx + cw / 2, cy + 12, 2, ink, null);
    const Q = ['auto', 'low', 'med', 'high'], sw = Math.floor((cw - 32) / 4), sy = cy + 36;
    Q.forEach((id, i) => {
      const x = cx + 16 + i * sw, on = st.gfx === id, w = sw - (i < 3 ? 2 : 0);
      this.panel(t, x, sy, w, 18, on ? '#e2b84a' : 'rgba(255,255,255,0.06)', on ? '#f3dc9a' : 'rgba(201,197,230,0.5)');
      this.textC(t, S.quality[id], x + w / 2, sy + 6, 1, on ? '#2a2438' : ink, null);
      this.buttons.push({ id: 'q_' + id, x, y: sy, w, h: 18 });
    });
    [['shadows', S.shadows, st.shadows], ['wind', S.wind, st.wind], ['fx', S.effects, st.fx], ['saver', S.saver, st.saver], ['replays', S.replays, st.replays !== false]].forEach(([id, label, on], i) => sw2(id, label, on, cy + 60 + i * 17));
    const bw = Math.max(96, this.textW(S.back, 1) + 20);
    this.button(t, 'gfxBack', S.back, cx + cw / 2, cy + chh - 28, bw, true);
  }
  // the evening receipt: what the day brought and what living costs, then the calendar
  drawDayEnd(t, v, W, H) {
    const d = v.dayUI, S = this.S, B0 = d.bill, rh = 10, ink = '#3b3050', dim = '#8a7f88';
    this.dim(t, W, H, 0.6);
    const valW = l => this.textW(String(l.v > 0 ? '+' + l.v : l.v), 1) + 10;
    const cw = Math.max(150, ...B0.lines.map(l => this.textW(S[l.id], 1) + valW(l) + 30), this.textW(S.dayTotal, 1) + 60), ph = 40 + B0.lines.length * rh + 34, bh = 20, total = ph + 8 + bh;
    const EX = B.economy.extras(v.inv, v.season, v.gear), lw2 = Math.max(...EX.map(e => this.textW(S.extrasNames[e.id], 1))) + 58, gap = 6;
    // side by side where both fit; on a narrow screen one at a time (Shopping list <-> receipt)
    const both = cw + gap + lw2 <= W - 6, sheet = both ? 'both' : d.sheet === 'list' ? 'list' : 'receipt';
    const cx = Math.round(W / 2 - (both ? cw + gap + lw2 : sheet === 'list' ? lw2 : cw) / 2), cy = Math.max(4, Math.round(H / 2 - total / 2));
    if (sheet !== 'list') {
      // the paper strip with torn zigzag edges top and bottom, and a soft shadow
      t.fillStyle = 'rgba(20,18,30,0.35)'; t.fillRect(cx + 2, cy + 3, cw, ph);
      t.fillStyle = '#f7f1e3'; t.fillRect(cx, cy + 2, cw, ph - 4);
      for (let x = 0; x < cw; x += 4) { t.fillRect(cx + x + 1, cy, 2, 2); t.fillRect(cx + x, cy + 1, 4, 1); t.fillRect(cx + x + 1, cy + ph - 2, 2, 2); t.fillRect(cx + x, cy + ph - 2, 4, 1); }
      const dash = y => { t.fillStyle = '#c9bfae'; for (let x = 10; x < cw - 10; x += 4) t.fillRect(cx + x, y, 2, 1); };
      this.textC(t, S.dayEnd, cx + cw / 2, cy + 9, 1, ink, null);
      this.textC(t, S.dayN + ' ' + (d.day % 365 + 1) + ', ' + S.seasons[d.season].toLowerCase(), cx + cw / 2, cy + 20, 1, dim, null);
      dash(cy + 31);
      const lx = cx + 12, lw = cw - 24; let y = cy + 37;
      for (const l of B0.lines) { this.money(t, S[l.id], l.v, lx, lw, y, l.v < 0 ? '#a0463a' : (l.v > 0 ? '#4a7a3a' : dim), true); y += rh; }
      dash(y + 1); y += 6;
      this.money(t, S.dayTotal, B0.day, lx, lw, y, B0.day < 0 ? '#a0463a' : '#4a7a3a', true); y += rh;
      this.money(t, S.wallet, B0.balance, lx, lw, y, ink, false);
    }
    if (sheet !== 'receipt') {
      // the shopping list beside it: tick what to bring home tomorrow
      const sx = both ? cx + cw + gap : cx, sh = ph;   // as tall as the receipt
      t.fillStyle = 'rgba(20,18,30,0.35)'; t.fillRect(sx + 2, cy + 3, lw2, sh);
      t.fillStyle = '#fbf3c8'; t.fillRect(sx, cy, lw2, sh);
      t.fillStyle = '#e9dc9c'; for (let k = 0; cy + 37 + k * 14 < cy + sh - 4; k++) t.fillRect(sx + 4, cy + 37 + k * 14, lw2 - 8, 1);
      t.fillStyle = '#d98a7a'; t.fillRect(sx + 9, cy, 1, sh);
      this.textC(t, S.shopList, sx + lw2 / 2, cy + 9, 1, ink, null);
      EX.forEach((e, k) => {
        const ep = v.sale ? B.sale.cut(e.price) : e.price, yy = cy + 26 + k * 14, on = B0.ticked.includes(e.id), can = on || B0.balance - ep >= 0, col = can ? ink : '#b8aea0';
        t.fillStyle = col; t.fillRect(sx + 13, yy, 7, 1); t.fillRect(sx + 13, yy + 6, 7, 1); t.fillRect(sx + 13, yy, 1, 7); t.fillRect(sx + 19, yy, 1, 7);
        if (on) { t.fillStyle = '#4a7a3a'; t.fillRect(sx + 14, yy + 3, 1, 2); t.fillRect(sx + 15, yy + 4, 1, 2); t.fillRect(sx + 16, yy + 3, 1, 2); t.fillRect(sx + 17, yy + 1, 1, 3); t.fillRect(sx + 18, yy - 1, 1, 3); }
        this.text(t, S.extrasNames[e.id], sx + 24, yy - 1, 1, col, null);
        const ps = String(ep); this.text(t, ps, sx + lw2 - 13 - this.textW(ps, 1), yy - 1, 1, col, null); this.coin(t, sx + lw2 - 11, yy);
        this.buttons.push({ id: 'tick_' + e.id, x: sx, y: yy - 4, w: lw2, h: 13 });
      });
    }
    const by = cy + ph + 8;
    if (both) { this.button(t, 'tear', S.tear, W / 2, by, Math.max(110, this.textW(S.tear, 1) + 24), true); return; }
    // one sheet at a time: two equal buttons, the other sheet on the left, tearing the page on the right
    const other = sheet === 'list' ? S.dayEnd : S.shopList + (B0.ticked.length ? ' (' + B0.ticked.length + ')' : '');
    const bw = Math.max(100, this.textW(other, 1) + 20, this.textW(S.tear, 1) + 20);
    this.button(t, sheet === 'list' ? 'billBack' : 'billList', other, W / 2 - bw / 2 - 4, by, bw, false);
    this.button(t, 'tear', S.tear, W / 2 + bw / 2 + 4, by, bw, true);
  }
  // one sheet of the tear-off wall calendar, drawn at 1x into its own canvas
  calSheet(p, w, h, date, season, day, S) {
    p.clearRect(0, 0, w, h);
    this.round(p, 1, 3, w - 1, h - 3, 3, 'rgba(20,18,30,0.35)');
    this.round(p, 0, 0, w, h - 2, 3, '#f4ecd6');
    const band = { spring: '#7fa25a', summer: '#d9a640', autumn: '#c2603f', winter: '#5d7fae' }[season];
    this.round(p, 0, 0, w, 22, 3, band); p.fillStyle = band; p.fillRect(0, 12, w, 10);
    this.textC(p, S.months[date.month], w / 2, 7, 1, '#fbf6e8', null);
    const n = String(date.dom);
    this.textC(p, n, w / 2, 34, 5, '#3b3050', null);
    this.textC(p, S.seasons[season], w / 2, h - 30, 1, '#6a5a70', null);
    this.textC(p, S.dayN + ' ' + (day % 365 + 1), w / 2, h - 18, 1, '#9a8a90', null);
  }
  // the evening: today's page is torn off and falls away, tomorrow is underneath
  drawCalendar(t, v, W, H) {
    const c = v.calUI, S = this.S, w = 96, h = 112;
    this.dim(t, W, H, 0.72);
    if (!this.cA) { this.cA = document.createElement('canvas'); this.cB = document.createElement('canvas'); }
    for (const cv of [this.cA, this.cB]) { cv.width = w; cv.height = h; }
    this.calSheet(this.cA.getContext('2d'), w, h, c.from.date, c.from.season, c.from.day, S);
    this.calSheet(this.cB.getContext('2d'), w, h, c.to.date, c.to.season, c.to.day, S);
    const sc = Math.max(1, Math.min(2, Math.floor((H - 30) / (h + 14)))), x = Math.round(W / 2 - w * sc / 2), y = Math.round(H / 2 - h * sc / 2) + 4;
    t.imageSmoothingEnabled = false;
    // binding on the wall: a wooden bar with two rings
    this.round(t, x - 4 * sc, y - 7 * sc, (w + 8) * sc, 6 * sc, 2, '#8a5a36');
    t.drawImage(this.cB, x, y, w * sc, h * sc);
    const k = Math.max(0, Math.min(1, (c.t - 0.7) / 0.9));          // 0.7 s pause, then the tear
    if (k < 1) {
      const e = k * k, ang = e * 0.5 * (c.t % 2 ? 1 : 1), dy = e * H * 0.9, dx = e * w * sc * 0.35;
      t.save(); t.globalAlpha = 1 - e * 0.5;
      t.translate(x + w * sc + dx, y + dy); t.rotate(ang);
      t.drawImage(this.cA, -w * sc, 0, w * sc, h * sc);
      t.restore(); t.globalAlpha = 1;
      if (k > 0) {   // the torn stub left under the binding
        t.fillStyle = '#f4ecd6';
        for (let i = 0; i < w * sc; i += 2 * sc) t.fillRect(x + i, y - 1 * sc, 2 * sc, ((i / sc / 2) % 2 ? 2 : 3) * sc);
      }
    }
    for (const rx of [x + 22 * sc, x + (w - 26) * sc]) { this.round(t, rx, y - 9 * sc, 4 * sc, 9 * sc, 2, '#c9c5cc'); }
    if (c.t > 1.9) this.textC(t, S.tapDay, W / 2, H - 14, 1, '#f3dc9a', this.SHADE);
  }
  // pause menu: the pager comes up from the corner to the middle, bigger, as if
  // the gardener lifted it to their face. Pages: job, continue, restart, settings, exit.
  drawMenu(t, v, W, H, from) {
    const m = v.menu, a = m.a, e = a * a * (3 - 2 * a);
    this.dim(t, W, H, 0.5 * e);
    const bw = 150, bh = 84;
    if (!this.pc) { this.pc = document.createElement('canvas'); }
    const pc = this.pc; pc.width = bw; pc.height = bh; const p = pc.getContext('2d');
    this.pager(p, 0, 0, bw, bh, v.wall, true);
    // the LCD page
    const LCD = '#2c3a24', lx = 7, ly = 5, lw = bw - 14, lh = bh - 25, cx = bw / 2, S = this.S;
    const page = m.confirm ? -1 : m.page;
    if (page === 0 && (v.mode === 'home' || v.mode === 'yard')) {
      this.textC(p, v.mode === 'yard' ? S.inYard : S.atHome, cx, ly + 6, 1, LCD, null);
      p.fillStyle = LCD; p.fillRect(lx + 6, ly + 14, lw - 12, 1);
      const s2 = String(v.money), sw = this.textW(s2, 1);
      this.text(p, s2, Math.round(cx - (sw + 9) / 2), ly + 22, 1, LCD, null);
      this.disc(p, Math.round(cx + (sw + 9) / 2 - 3), ly + 25, 3, LCD); this.disc(p, Math.round(cx + (sw + 9) / 2 - 3), ly + 25, 1, '#a9b97c');
    } else if (page === 0) {
      const c = v.contract, pct = Math.min(100, Math.floor(v.progress * 100));
      this.textC(p, S.job, cx, ly + 6, 1, LCD, null);
      p.fillStyle = LCD; p.fillRect(lx + 6, ly + 14, lw - 12, 1);
      this.text(p, pct + '%', lx + 8, ly + 18, 1, LCD, null);
      if (c) {
        this.text(p, S.by[c.deadlineId], lx + 8, ly + 29, 1, LCD, null);
        const s2 = String(c.base); this.text(p, s2, lx + lw - 18 - this.textW(s2, 1), ly + 18, 1, LCD, null);
        this.disc(p, lx + lw - 11, ly + 21, 3, LCD); this.disc(p, lx + lw - 11, ly + 21, 1, '#a9b97c');
      }
    } else if (page > 0) {
      const label = [null, S.cont, S.restart, S.settings, S.exit][page];
      this.textC(p, label, cx, ly + lh / 2 - 6, 1, LCD, null);
      // page 3 opens the settings card
    } else {
      this.textC(p, S.save, cx, ly + 9, 1, LCD, null);
      const opts = [S.yes, S.no], ow = 40;
      opts.forEach((o, i) => {
        const ox = Math.round(cx + (i ? 6 : -6 - ow)), oy = ly + 26;
        if (m.sel === i) { this.round(p, ox, oy - 3, ow, 13, 1, LCD); this.textC(p, o, ox + ow / 2, oy + 1, 1, '#a9b97c', null); }
        else this.textC(p, o, ox + ow / 2, oy + 1, 1, LCD, null);
      });
    }
    if (!m.confirm) for (let i = 0; i < 5; i++) {   // page dots
      p.fillStyle = i === m.page ? LCD : 'rgba(44,58,36,0.3)'; p.fillRect(cx - 14 + i * 6, ly + lh - 5, 3, 3);
    }
    // place it: from the corner to the middle, scaled up
    const sc = Math.min(2, (H - 30) / bh, (W - 20) / bw), tw = bw * sc, th = bh * sc;
    const x = from.x + (W / 2 - tw / 2 - from.x) * e, y = from.y + (H / 2 - th / 2 - from.y) * e;
    const w = from.w + (tw - from.w) * e, h = from.h + (th - from.h) * e;
    t.imageSmoothingEnabled = false; t.drawImage(pc, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    if (a >= 0.99) {
      const k = w / bw, ky = y + (bh - 12) * k, kw = 22 * k, kh = 10 * k;
      this.buttons = [{ id: 'pgL', x: x + 12 * k, y: ky, w: kw, h: kh }, { id: 'pgOK', x: x + (bw / 2 - 11) * k, y: ky, w: kw, h: kh },
        { id: 'pgR', x: x + (bw - 34) * k, y: ky, w: kw, h: kh }, { id: 'pgOK', x: x + lx * k, y: y + ly * k, w: lw * k, h: lh * k }];
    }
  }
  // main menu over a live level that the mower mows by itself
  drawTitle(t, v, W, H) {
    const m = v.menu, S = this.S;
    // a soft dark band on the left holds the menu; the mower keeps mowing on the right
    const colW = Math.min(170, Math.max(160, Math.round(W * 0.42)));   // never narrower than the title
    { const I = this.ins; t.fillStyle = 'rgba(20,18,30,0.62)'; t.fillRect(-I.l, -I.t, I.l, H + I.t + I.b);
      for (let x = 0; x < colW + 40; x++) { t.fillStyle = `rgba(20,18,30,${0.62 * Math.min(1, (colW + 40 - x) / 40)})`; t.fillRect(x, -I.t, 1, H + I.t + I.b); } }
    const cx = Math.round(colW / 2 + 8);
    this.textC(t, 'Lawn', cx, 12, 3, '#f3dc9a', 'rgba(20,18,30,0.8)');
    this.textC(t, 'Seasons', cx, 38, 3, '#e8c870', 'rgba(20,18,30,0.8)');
    const items = (m.hasSave ? [['cont', S.cont]] : []).concat([['new', S.newGame], ['settings', S.settings], ['quit', S.quit]]);
    const bw = 124, gap = 7, bh = 20, y0 = Math.max(74, Math.round(H / 2 - (items.length * (bh + gap) - gap) / 2 + 18));
    items.forEach(([id, label], i) => {
      if (i === 0) this.button(t, id, label, cx, y0 + i * (bh + gap), bw, true);
      else {
        const x = Math.round(cx - bw / 2), y = y0 + i * (bh + gap);
        this.panel(t, x, y, bw, bh, 'rgba(26,24,42,0.92)', this.LINE);
        this.textC(t, label, cx, y + 7, 1, this.INK, null);
        this.buttons.push({ id, x, y, w: bw, h: bh });
      }
    });
    if (m.toast) this.textC(t, m.toast, cx, H - 16, 1, '#d6d2e6', this.SHADE);
    if (m.newAsk) this.ask(t, W, H, S.newAsk, [S.newLose, S.newSaved.replace('{d}', m.newAsk.day + 1).replace('{m}', m.newAsk.money)], ['newNo', S.cancel], ['newYes', S.newYes]);
  }
  // a question card in the middle: title, a line or two, two equal buttons (left keeps things
  // as they are, right goes ahead); the same shape as the settings card
  ask(t, W, H, title, lines, no, yes) {
    this.buttons = [];   // a question is modal: nothing underneath takes a tap
    this.dim(t, W, H, 0.6);
    const bw = Math.max(84, this.textW(no[1], 1) + 20, this.textW(yes[1], 1) + 20);
    const cw = Math.max(this.textW(title, 2) + 40, ...lines.map(l => this.textW(l, 1) + 40), 2 * bw + 8 + 40), chh = 52 + lines.length * 12 + 30;
    const cx = Math.round(W / 2 - cw / 2), cy = Math.round(H / 2 - chh / 2);
    this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.95)', this.LINE);
    this.textC(t, title, W / 2, cy + 12, 2, this.INK, null);
    lines.forEach((l, i) => this.textC(t, l, W / 2, cy + 40 + i * 12, 1, i ? '#d6d2e6' : '#e8a48c', null));
    const by = cy + chh - 28;
    this.button(t, no[0], no[1], W / 2 - bw / 2 - 4, by, bw, false);
    this.button(t, yes[0], yes[1], W / 2 + bw / 2 + 4, by, bw, true);
  }
  // darken the whole screen, the strips beside a camera cutout included
  dim(t, W, H, a) { const I = this.ins || { l: 0, t: 0, r: 0, b: 0 }; t.fillStyle = `rgba(20,18,30,${a})`; t.fillRect(-I.l, -I.t, W + I.l + I.r, H + I.t + I.b); }
  // a filled convex polygon, row by row (the HUD target only knows fillRect)
  poly(t, pts, col) {
    if (pts.length < 3) return;
    t.fillStyle = col;
    let y0 = Infinity, y1 = -Infinity; for (const p of pts) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let y = Math.round(y0); y <= Math.round(y1); y++) {
      const yc = y + 0.5; let a = Infinity, b = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], q = pts[(i + 1) % pts.length];
        if ((p[1] <= yc && q[1] > yc) || (q[1] <= yc && p[1] > yc)) { const x = p[0] + (yc - p[1]) / (q[1] - p[1]) * (q[0] - p[0]); a = Math.min(a, x); b = Math.max(b, x); }
      }
      if (b >= a) t.fillRect(Math.round(a), y, Math.max(1, Math.round(b) - Math.round(a)), 1);
    }
  }
  // the part of a convex polygon below the line y = Y (the petrol inside a tipped can)
  below(pts, Y) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], pi = p[1] >= Y, qi = q[1] >= Y;
      if (pi) out.push(p);
      if (pi !== qi) { const k = (Y - p[1]) / (q[1] - p[1]); out.push([p[0] + k * (q[0] - p[0]), Y]); }
    }
    return out;
  }
  ellipse(t, cx, cy, rx, ry, col) { t.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); t.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2 + 1, 1); } }
  // refuelling close-up: the mower's bodywork with the filler neck, the jerry can in your
  // fingers, the petrol falling as drops, wet stains where it missed, the tank gauge
  drawRefuel(t, v, W, H) {
    const r = v.refuel, RF = B.modes.refuel; if (!r || !r.neck) return;
    const S = this.S, N = r.neck, nx = Math.round(N.x * H), ny = Math.round(N.y * H);
    const pw = Math.round(Math.min(W - 12, H * 1.62)), px = Math.round(W / 2 - pw / 2), py = 6, ph = H - 12;
    this.panel(t, px, py, pw, ph, 'rgba(26,24,42,0.93)', this.LINE);
    this.textC(t, S.refTitle, W / 2, py + 10, 2, this.INK, null);
    // the mower's bodywork: a red hood with a highlight, the black neck in a chrome ring, its cap on a chain
    const hy = ny - 8;
    t.fillStyle = '#7e2f28'; t.fillRect(px + 2, hy, pw - 4, py + ph - 2 - hy);
    t.fillStyle = '#c4553f'; t.fillRect(px + 2, hy + 2, pw - 4, py + ph - 4 - hy - 2);
    t.fillStyle = '#e88a6a'; t.fillRect(px + 6, hy + 4, pw - 12, 2);
    t.fillStyle = '#a8463a'; t.fillRect(px + 2, py + ph - 8, pw - 4, 6);
    for (const s of r.stains) this.ellipse(t, Math.round(s.x * H), Math.round(s.y * H), Math.round(s.r * H * 1.6), Math.max(1, Math.round(s.r * H * 0.6)), '#9a3e2c');
    const nr = Math.round(RF.NECK_R * H);
    this.ellipse(t, nx, ny, nr + 3, Math.round((nr + 3) * 0.45), '#d8d4e2'); this.ellipse(t, nx, ny + 1, nr + 1, Math.round((nr + 1) * 0.45), '#8f8ba0');
    this.ellipse(t, nx, ny + 1, nr, Math.round(nr * 0.4), '#141218');
    this.ellipse(t, nx + nr + 16, ny + 6, 6, 3, '#2a2830'); this.ellipse(t, nx + nr + 16, ny + 5, 5, 2, '#4a4852');
    t.fillStyle = '#8f8ba0'; for (let i = 0; i < 4; i++) t.fillRect(nx + nr + 3 + i * 3, ny + 2 + (i % 2), 2, 1);
    // the tank gauge on the right: how full, and the full mark
    const gx = px + pw - 16, gy = py + 26, gh = hy - gy - 8;
    this.panel(t, gx, gy, 8, gh, 'rgba(255,255,255,0.08)', this.LINE);
    const fh = Math.round((gh - 4) * Math.min(1, v.fuel));
    t.fillStyle = r.overflow ? '#e8a48c' : '#e2b84a'; t.fillRect(gx + 2, gy + gh - 2 - fh, 4, fh);
    t.fillStyle = '#b8d68a'; t.fillRect(gx - 2, gy + 2 + Math.round((gh - 4) * 0.1), 12, 1);
    this.can(t, gx, gy - 11);
    // the drops of petrol
    t.fillStyle = '#f0c24e';
    for (const d of r.drops) t.fillRect(Math.round(d.x * H), Math.round(d.y * H), 2, 2);
    // the can: body, embossed cross, handle, spout; the petrol inside stays level
    const Wp = (lx, ly) => { const p = RF.world(r, lx, ly); return [p[0] * H, p[1] * H]; };
    const bw = RF.BODY.w / 2, bh = RF.BODY.h / 2;
    const quad = (x0, y0, x1, y1) => [Wp(x0, y0), Wp(x1, y0), Wp(x1, y1), Wp(x0, y1)];
    const bar = (x0, y0, x1, y1, th) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx2 = -dy / l * th / 2, ny2 = dx / l * th / 2; return [Wp(x0 + nx2, y0 + ny2), Wp(x1 + nx2, y1 + ny2), Wp(x1 - nx2, y1 - ny2), Wp(x0 - nx2, y0 - ny2)]; };
    this.poly(t, bar(-0.07, -0.11, RF.SPOUT[0], RF.SPOUT[1], 0.045), '#2a2830');
    this.poly(t, bar(-0.07, -0.11, RF.SPOUT[0] + 0.01, RF.SPOUT[1] + 0.006, 0.03), '#e2b84a');
    this.poly(t, quad(-bw, -bh, bw, bh), '#7e2f28');
    const body = quad(-bw + 0.008, -bh + 0.008, bw - 0.008, bh - 0.008);
    this.poly(t, body, '#c4553f');
    this.poly(t, bar(-bw + 0.04, -bh + 0.05, bw - 0.04, bh - 0.05, 0.022), '#a8463a');
    this.poly(t, bar(bw - 0.04, -bh + 0.05, -bw + 0.04, bh - 0.05, 0.022), '#a8463a');
    const fill = Math.max(0, r.can / RF.CAN), lvl = Wp(0, bh - 0.008 - fill * (RF.BODY.h - 0.016))[1];
    if (fill > 0.001) { t.globalAlpha = 0.5; this.poly(t, this.below(body, lvl), '#f0a03a'); t.globalAlpha = 1; }
    this.poly(t, quad(-bw + 0.012, -bh + 0.012, -bw + 0.03, bh - 0.03), '#e88a6a');   // the light on its edge
    this.poly(t, quad(-0.02, -bh - 0.05, 0.12, -bh + 0.004), '#7e2f28');                // the handle
    this.poly(t, quad(0.0, -bh - 0.035, 0.1, -bh - 0.008), 'rgba(26,24,42,1)');
    // where to tip it: a pulsing ring on the bottom corner until it is held there
    if (!r.tip && !r.done) { const c = Wp(RF.CORNER[0], RF.CORNER[1]); this.ring(t, c[0], c[1], 6 + Math.round(Math.abs(Math.sin(v.wall * 3)) * 2), '#f3dc9a'); this.disc(t, c[0], c[1], 2, '#f3dc9a'); }
    // what happened, or what to do
    const lostPct = Math.round(r.lost / RF.CAN * 100);
    const msg = r.done ? (r.spilled ? S.spilled : lostPct > 5 ? S.lostSome + ' ' + lostPct + '%' : (r.empty ? S.canEmpty : S.full)) : r.spilling ? S.tooTilted : r.pouring ? S.pouring : r.tip ? S.pourHint : S.hold;
    if (!r.done) { const bw = Math.max(56, this.textW(S.stopPour, 1) + 20); this.button(t, 'rfDone', S.stopPour, px + 8 + bw / 2, py + 8, bw, false); }
    this.textC(t, msg, W / 2, py + 30, 1, r.done ? (r.spilled || lostPct > 5 ? '#e8a48c' : '#b8d68a') : r.spilling ? '#e8a48c' : '#d6d2e6', null);
  }
  // a tap inside a button is that button; a tap just beside one (a finger is wider than a pixel)
  // goes to the nearest button within 4 UI pixels, never to two at once
  hit(x, y) {
    const inside = this.buttons.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); if (inside) return inside.id;
    let best = null, bd = 4.01;
    for (const b of this.buttons) { const d = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)); if (d < bd) { bd = d; best = b; } }
    return best ? best.id : null;
  }
};
