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
  static fmtTime(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  // view = { w, h, progress, phase, doneT, jobTime, showHint, stick: {ox,oy,x,y}|null }
  draw(t, v) {
    const pct = Math.min(100, Math.floor(v.progress * 100));
    const key = [pct, v.phase, v.showHint, v.w, v.h, v.contract && v.contract.base].join();
    if (!this.dirty && key === this.last && !v.stick && v.phase !== 'done') return;
    this.last = key; this.dirty = false; this.buttons = [];
    const W = v.w, H = v.h;
    t.clearRect(0, 0, W, H);
    // progress pill, top centre
    const pw = 86, ph = 24, px = Math.round(W / 2 - pw / 2), py = 6;
    this.panel(t, px, py, pw, ph, this.PANEL, this.LINE);
    this.textC(t, pct + '%', W / 2, py + 5, 2, this.INK, null);
    const bw = pw - 12, fill = Math.round(bw * pct / 100);
    t.fillStyle = 'rgba(255,255,255,0.18)'; t.fillRect(px + 6, py + ph - 4, bw, 1);
    t.fillStyle = '#e2b84a'; t.fillRect(px + 6, py + ph - 4, fill, 1);
    // the job under the pill: when the client wants it (by the sun) and the pay
    if (v.contract && v.phase === 'play') {
      const c = v.contract, s1 = this.S.by[c.deadlineId], s2 = String(c.base);
      const tw = this.textW(s1, 1) + 10 + this.textW(s2, 1) + 9, x0 = Math.round(W / 2 - tw / 2), y0 = py + ph + 6;
      this.text(t, s1, x0, y0 - 1, 1, this.INK, this.SHADE);
      const x1 = x0 + this.textW(s1, 1) + 10;
      this.text(t, s2, x1, y0 - 1, 1, this.INK, this.SHADE);
      this.coin(t, x1 + this.textW(s2, 1) + 3, y0);
    }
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
  hit(x, y) { return (this.buttons.find(b => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4) || {}).id || null; }
};
