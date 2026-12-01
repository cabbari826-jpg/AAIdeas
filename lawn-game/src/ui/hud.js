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
  // can + 5 segments; low fuel blinks
  fuelGauge(t, x, y, f, blink) {
    this.can(t, x, y);
    for (let i = 0; i < 5; i++) {
      const on = f > i * 0.2 + 0.02;
      t.fillStyle = on ? (f < 0.25 ? (blink ? '#f08a6a' : '#b8524a') : '#e2b84a') : 'rgba(255,255,255,0.22)';
      t.fillRect(x + 10 + i * 5, y + 2, 4, 5);
    }
  }
  // a gasoline gauge: half dial E..F, red reserve zone, needle, pump icon
  gasGauge(t, cx, cy, f, blink) {
    const R = 22, px = (x, y, c) => { t.fillStyle = c; t.fillRect(Math.round(x), Math.round(y), 1, 1); };
    for (let a = 0; a <= 180; a += 2) {
      const q = Math.PI - a / 180 * Math.PI, red = a < 45;
      const col = red ? (blink ? '#f08a6a' : '#b8524a') : '#c9c5e6';
      px(cx + Math.cos(q) * R, cy - Math.sin(q) * R, col);
      if (red) px(cx + Math.cos(q) * (R - 1), cy - Math.sin(q) * (R - 1), col);
    }
    for (let i = 0; i <= 4; i++) {
      const q = Math.PI - i / 4 * Math.PI;
      for (let r = R - 4; r <= R - 2; r++) px(cx + Math.cos(q) * r, cy - Math.sin(q) * r, '#c9c5e6');
    }
    this.text(t, 'E', cx - R - 2, cy - 2, 1, '#e8a48c', null);
    this.text(t, 'F', cx + R - 3, cy - 2, 1, this.INK, null);
    const q = Math.PI - Math.max(0, Math.min(1, f)) * Math.PI;
    for (let r = 0; r <= R - 5; r += 0.5) px(cx + Math.cos(q) * r, cy - Math.sin(q) * r, '#f3dc9a');
    this.disc(t, cx, cy, 2, '#e2b84a');
    // little pump under the hub
    t.fillStyle = '#c4553f'; t.fillRect(cx - 3, cy + 4, 5, 6); t.fillRect(cx + 2, cy + 5, 2, 1); t.fillRect(cx + 3, cy + 6, 1, 3);
    t.fillStyle = '#f2efe6'; t.fillRect(cx - 2, cy + 5, 3, 2);
  }
  button(t, id, label, cx, y, w, primary) {
    const x = Math.round(cx - w / 2), h = 20;
    this.panel(t, x, y, w, h, primary ? '#e2b84a' : 'rgba(255,255,255,0.08)', primary ? '#f3dc9a' : this.LINE);
    this.textC(t, label, cx, y + 7, 1, primary ? '#2a2438' : this.INK, null);
    this.buttons.push({ id, x, y, w, h });
  }
  static fmtTime(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // view = { w, h, progress, phase, doneT, jobTime, showHint, stick: {ox,oy,x,y}|null }
  draw(t, v) {
    const pct = Math.min(100, Math.floor(v.progress * 100));
    const low = v.fuel < 0.25, blink = low && (v.wall * 2.5 | 0) % 2 === 0;
    const key = [pct, v.phase, v.showHint, v.w, v.h, v.contract && v.contract.base, Math.ceil(v.fuel * 5), v.fuel > 0, blink, v.mode, v.ctx, !!v.tallHint, v.foot, !!v.tallLeft].join();
    if (!this.dirty && key === this.last && !v.stick && v.phase !== 'done' && v.mode !== 'refuel') return;
    this.last = key; this.dirty = false; this.buttons = [];
    const W = v.w, H = v.h;
    t.clearRect(0, 0, W, H);
    // two equal corner panels: the job on the left, the fuel gauge on the right
    const PW = 104, PH = 42, M = 6, lx = M, rx = W - M - PW, py = M;
    this.panel(t, lx, py, PW, PH, this.PANEL, this.LINE);
    this.text(t, pct + '%', lx + 8, py + 5, 1, this.INK, null);
    const bx0 = lx + 8 + this.textW('100%', 1) + 6, bw = lx + PW - 8 - bx0, fill = Math.round(bw * pct / 100);
    t.fillStyle = 'rgba(255,255,255,0.18)'; t.fillRect(bx0, py + 8, bw, 3);
    t.fillStyle = '#e2b84a'; t.fillRect(bx0, py + 8, fill, 3);
    if (v.contract) {
      const c = v.contract, s1 = this.S.by[c.deadlineId], s2 = String(c.base);
      this.text(t, s1, lx + 8, py + 19, 1, '#d6d2e6', null);
      this.text(t, s2, lx + 8, py + 30, 1, this.INK, null);
      this.coin(t, lx + 8 + this.textW(s2, 1) + 3, py + 31);
    }
    this.panel(t, rx, py, PW, PH, this.PANEL, this.LINE);
    this.gasGauge(t, rx + PW / 2, py + 30, v.fuel, blink);
    if (v.mode === 'mow' && v.phase === 'play' && v.fuel < 1) this.buttons.push({ id: 'refuel', x: rx, y: py, w: PW, h: PH });
    // an empty tank says so in the middle and points at the gauge
    if (v.mode === 'mow' && v.phase === 'play' && v.fuel <= 0) {
      this.textC(t, this.S.empty, W / 2, H - 52, 1, this.INK, this.SHADE);
      this.textC(t, this.S.tapGauge, W / 2, H - 38, 1, '#f3dc9a', this.SHADE);
    }
    // on foot / off the mower: one context button at the bottom centre
    if (v.mode === 'mow' && v.phase === 'play' && v.fuel > 0) {
      if (v.ctx === 'dismount') this.button(t, 'dismount', this.S.getOff, W / 2, H - 38, 96, true);
      else if (v.ctx === 'mount') this.button(t, 'mount', this.S.getOn, W / 2, H - 38, 96, true);
      if (v.tallHint && v.ctx !== 'mount') this.textC(t, this.S.tooTall, W / 2, H - 52, 1, this.INK, this.SHADE);
      else if (v.foot && v.ctx !== 'mount' && !v.tallLeft) this.textC(t, this.S.back, W / 2, H - 52, 1, this.INK, this.SHADE);
    }
    if (v.mode === 'refuel' && v.refuel) this.drawRefuel(t, v, W, H);
    if (v.showHint) this.textC(t, this.S.hint, W / 2, H - 20, 1, this.INK, this.SHADE);
    if (v.stick) {
      const s = v.stick; this.ring(t, s.ox, s.oy, 22, 'rgba(244,241,230,0.55)');
      let dx = s.x - s.ox, dy = s.y - s.oy; const l = Math.hypot(dx, dy);
      if (l > 22) { dx *= 22 / l; dy *= 22 / l; }
      this.disc(t, s.ox + dx, s.oy + dy, 7, 'rgba(244,241,230,0.8)');
    }
    if (v.phase === 'done' && v.doneT > 1.0) {
      t.globalAlpha = Math.min(1, (v.doneT - 1.0) * 3);
      const sub = this.S.sub + B.Hud.fmtTime(v.jobTime), P = v.payout || { lines: [], total: 0 };
      const cw = Math.max(this.textW(this.S.done, 2) + 32, 176), rows = P.lines.length, rh = 11;
      const chh = 52 + rows * rh + 16 + 30, cx = Math.round(W / 2 - cw / 2), cy = H - chh - 12;
      this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.86)', this.LINE);
      this.textC(t, this.S.done, W / 2, cy + 12, 2, this.INK, null);
      this.textC(t, sub, W / 2, cy + 34, 1, '#d6d2e6', null);
      // the pay slip: base, bonus or late cut, flower damage, total
      const lx = cx + 20, lw = cw - 40; let y = cy + 50;
      for (const l of P.lines) { this.money(t, this.S[l.id], l.v, lx, lw, y, l.v < 0 ? '#e8a48c' : (l.id === 'pay' ? this.INK : '#b8d68a'), l.id !== 'pay'); y += rh; }
      t.fillStyle = 'rgba(201,197,230,0.5)'; t.fillRect(lx, y + 1, lw, 1); y += 6;
      this.money(t, this.S.total, P.total, lx, lw, y, '#f3dc9a', false);
      // two equal buttons: replay this lawn, or a new generated one
      const bw2 = 76, bh = 20, gap = 8, by = cy + chh - bh - 10, bx1 = Math.round(W / 2 - bw2 - gap / 2), bx2 = Math.round(W / 2 + gap / 2);
      this.panel(t, bx1, by, bw2, bh, 'rgba(255,255,255,0.08)', this.LINE);
      this.textC(t, this.S.again, bx1 + bw2 / 2, by + 7, 1, this.INK, null);
      this.panel(t, bx2, by, bw2, bh, '#e2b84a', '#f3dc9a');
      this.textC(t, this.S.next, bx2 + bw2 / 2, by + 7, 1, '#2a2438', null);
      this.buttons.push({ id: 'again', x: bx1, y: by, w: bw2, h: bh }, { id: 'next', x: bx2, y: by, w: bw2, h: bh });
      t.globalAlpha = 1;
    }
  }
  drawRefuel(t, v, W, H) {
    const r = v.refuel, cw = 200, chh = 84, cx = Math.round(W / 2 - cw / 2), cy = H - chh - 12;
    this.panel(t, cx, cy, cw, chh, 'rgba(26,24,42,0.86)', this.LINE);
    this.textC(t, this.S.refTitle, W / 2, cy + 12, 2, this.INK, null);
    // the tank: a long bar with the "full" zone marked, the can tilts while pouring
    const bx = cx + 30, bw = cw - 48, by = cy + 38, bh = 12;
    this.can(t, cx + 12 + (r.pouring ? 2 : 0), by + 2 - (r.pouring ? 2 : 0));
    if (r.pouring) { t.fillStyle = '#e2b84a'; t.fillRect(cx + 21, by + 3, 1, 3); t.fillRect(cx + 22, by + 5, 1, 2); }
    this.panel(t, bx, by, bw, bh, 'rgba(255,255,255,0.08)', this.LINE);
    const zone = Math.round(bw * 0.9);
    t.fillStyle = 'rgba(184,214,138,0.28)'; t.fillRect(bx + zone, by + 1, bw - zone - 1, bh - 2);
    t.fillStyle = r.spilled ? '#e8a48c' : '#e2b84a'; t.fillRect(bx + 2, by + 2, Math.round((bw - 4) * Math.min(1, v.fuel)), bh - 4);
    t.fillStyle = '#b8d68a'; t.fillRect(bx + zone, by - 2, 1, bh + 4);
    const msg = r.done ? (r.spilled ? this.S.spilled : this.S.full) : this.S.hold;
    this.textC(t, msg, W / 2, cy + 64, 1, r.done ? (r.spilled ? '#e8a48c' : '#b8d68a') : '#d6d2e6', null);
  }
  hit(x, y) { return (this.buttons.find(b => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) || {}).id || null; }
};
