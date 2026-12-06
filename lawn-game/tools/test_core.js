// Headless check of the core layer (no DOM, no GL): determinism and a scripted job.
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'src');
const files = fs.readFileSync(path.join(src, 'manifest.txt'), 'utf8').split('\n').filter(f => f.startsWith('core/'));
const B = {}; eval(files.map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n'));
function run(seed, steps) {
  const g = new B.Game(seed);
  for (let i = 0; i < steps; i++) {
    const t = i / 60, steer = { x: Math.sin(t * 0.7) * 20, y: Math.cos(t * 0.5) * 20, mag: 1 };
    g.update(1 / 60, { steer });
  }
  return { pct: g.grass.progress, x: g.mower.x.toFixed(4), z: g.mower.z.toFixed(4), phase: g.job.phase };
}
let ok = true;
for (const seed of [1, 2, 3, 42]) {
  const a = run(seed, 1800), b = run(seed, 1800);
  const same = JSON.stringify(a) === JSON.stringify(b);
  console.log('seed', seed, a, same ? 'deterministic' : 'MISMATCH');
  if (!same || !(a.pct > 0.02)) ok = false;
}
const L1 = JSON.stringify(B.levelgen.generate(5)), L2 = JSON.stringify(B.levelgen.generate(5));
console.log('levelgen deterministic:', L1 === L2);
// the day cycle through core/dayflow.js: board -> job -> home -> bill -> calendar -> morning
{
  const g = new B.Game(1), f = g.flow; f.newGame();
  console.log('morning', g.modeName, f.overlay.kind, f.overlay.offers.map(o => [o.size, o.base, o.deadlineId, o.tall].join('/')).join('  '));
  const want = f.overlay.offers[0]; f.take(0); g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  if (g.contract.base !== want.base || g.modeName !== 'mow') ok = false;
  g.cal.money += 75; g.cal.today += 75; g.inv.cans = 0;
  f.openBoard('more'); console.log('more offers', f.overlay.offers.length); f.goHome();
  for (let i = 0; i < 600; i++) g.update(1 / 60, { steer: { x: -20, y: -20, mag: 1 } });
  console.log('home walker', g.walker.x.toFixed(2), g.walker.z.toFixed(2), 'cat', g.cat.state, 'sun', g.day.frac.toFixed(3));
  if (g.level.rects.some(q => g.walker.x > q.x0 + 0.05 && g.walker.x < q.x1 - 0.05 && g.walker.z > q.z0 + 0.05 && g.walker.z < q.z1 - 0.05)) ok = false;
  // shopping: a rug for 20, then a computer that is too dear
  g.cal.money = 30; const rugOk = B.modes.home.buy(g, 'rug'), pcOk = B.modes.home.buy(g, 'pc');
  console.log('buy rug', rugOk, 'pc', pcOk, 'money', g.cal.money, 'owned', g.owned.join(','));
  if (!rugOk || pcOk || g.cal.money !== 10) ok = false;
  g.cal.money = 30;
  f.endDay(); f.tick('treat'); const nitroOk = f.tick('nitro');
  console.log('ticked', f.overlay.bill.ticked.join(','), 'nitro allowed', nitroOk, 'balance', f.overlay.bill.balance);
  const bal = f.overlay.bill.balance; f.tear(); if (g.inv.treats !== 1 || g.cal.money !== bal) ok = false;
  f.step(2); f.startDay(); f.stayHome();
  // the treat minigame: hold the pouch at the cat's mouth until the hearts are full
  B.modes.home.treat(g);
  for (let i = 0; i < 60 * 8 && g.modeName === 'treat'; i++) { const mo = g.treatGame.mouth || { u: 0.5, v: 0.5 }; g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, point: mo, hold: true, aspect: 2 }); }
  console.log('treat game ->', g.modeName, 'treats left', g.inv.treats, 'cat purr', g.cat.purr.toFixed(1));
  if (g.inv.treats !== 0 || g.modeName !== 'home') ok = false;
  for (let d = 0; d < 30; d++) {
    f.endDay(); if (d === 0 || f.overlay.bill.lines.some(l => l.id === 'rent')) console.log('day', g.cal.day, 'bill', f.overlay.bill.lines.map(l => l.id + l.v).join(' '), 'balance', f.overlay.bill.balance);
    f.tear(); if (f.startDay()) ok = false; f.step(2); if (!f.startDay()) ok = false; f.stayHome();
  }
  // doors and the yard: open the front door, walk out, ride back in through the garage
  g.goHome(0.5); B.modes.home.toggleDoor(g, 'entry'); g.walker.place(2.35, -2.9, Math.PI);
  for (let i = 0; i < 60 && g.modeName === 'home'; i++) g.update(1 / 60, { steer: { x: 0, y: -20, mag: 1 } });
  console.log('out the front door ->', g.modeName);
  if (g.modeName !== 'yard') ok = false;
  g.goHome(0.5); g.doors.garage = true; B.modes.home.mount(g);
  for (let i = 0; i < 400 && g.modeName === 'home'; i++) g.update(1 / 60, { steer: { x: 20, y: 0, mag: 1 } });
  console.log('drive out the garage ->', g.modeName, g.control, g.mowerIn);
  if (g.modeName !== 'yard' || g.control !== 'mower') ok = false;
  for (let i = 0; i < 400 && g.modeName === 'yard'; i++) g.update(1 / 60, { steer: { x: (2.2 - g.mower.x) * 10, y: -20, mag: 1 } });
  console.log('drive back in ->', g.modeName, g.control, g.mowerIn, 'cut in yard before', g.grass.cut === undefined ? '-' : 'ok');
  if (g.modeName !== 'home' || g.mowerIn !== 'home') ok = false;
  // the yard keeps its stripes between visits, and some grass grows back overnight
  g.goYard({ walker: [0, 0, 0] }, false); const cutBefore = g.grass.cut;
  g.goHome(0.5); g.goYard({ walker: [0, 0, 0] }, false); const cutSame = g.grass.cut;
  g.cal.advance(); g.goYard({ walker: [0, 0, 0] }, false); const cutNext = g.grass.cut;
  console.log('yard cut cells', cutBefore, '-> same day', cutSame, '-> next day', cutNext);
  if (!(cutBefore > 0) || cutSame !== cutBefore || !(cutNext < cutBefore && cutNext > 0)) ok = false;
  // a save and a fresh game restore the yard's stripes and the doors
  // the mower parked right in the front doorway still offers a ride, not just the door
  g.mowerIn = 'yard'; g.goYard({ walker: [-2.0, -1.9, Math.PI], mower: [-2.0, -2.7, 0] }, false); g.doors.entry = true;
  g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  console.log('mower in the doorway -> near', g.near); if (g.near !== 'mount') ok = false;
  B.modes.yard.mount(g); g.goHome(0.5); g.mowerIn = 'home';
  // engine heat: a mower worked hard in thick grass stalls, then cools down
  { const h = new B.Game(7, { tall: true }); h.load(7); const p = h.level.growth.patches[0]; let st = false;
    for (let i = 0; i < 60 * 20; i++) { const m = h.mower; h.update(1 / 60, { steer: { x: (p.x - m.x) * 5, y: (p.z - m.z) * 5, mag: 1 } }); if (h.job.stall) st = true; }
    for (let i = 0; i < 60 * 15; i++) h.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
    console.log('heat: tall patch stalls', st, 'then cools', h.job.heat.toFixed(2), 'stalled', h.job.stall, 'tall left', h.grass.tallLeft); if (!st || h.job.stall) ok = false; }
  { const r = new B.Game(1); const base = r.offers()[0].base; r.rep = 5; const hi = r.offers()[0].base; r.rep = 1.5; const lo = r.offers()[0].base;
    console.log('rep offers', lo, base, hi, 'rate perfect', B.reputation.rate({ flowers: 0, spills: 0, borrowed: 0, stalls: 0 }, true), 'rate bad', B.reputation.rate({ flowers: 5, spills: 1, borrowed: 0, stalls: 2 }, false));
    if (!(lo < base && base < hi)) ok = false; }
  // colourings: recolour the rug twice and the bed once, walk up to the rug and see it offered
  g.goHome(0.5); B.modes.home.restyle(g, 'rug'); B.modes.home.restyle(g, 'rug'); B.modes.home.restyle(g, 'bed');
  const pcStyle = B.modes.home.restyle(g, 'pc'), sofaStyle = B.modes.home.restyle(g, 'sofa');
  g.walker.place(-2.6, 1.2, 0); g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  console.log('style', JSON.stringify(g.style), 'room', JSON.stringify(g.level.home.style), 'near', g.near, 'pc', pcStyle, 'unowned sofa', sofaStyle);
  if (g.style.rug !== 2 || g.style.bed !== 1 || g.level.home.style.rug !== 2 || pcStyle || sofaStyle || g.near !== 'style:rug') ok = false;
  g.goHome(0.5); g.doors.entry = true;
  const sv = JSON.parse(JSON.stringify(g.serialize(), (k, v) => v instanceof Uint8Array ? Array.from(v) : v));
  sv.cells = new Uint8Array(sv.cells); if (sv.yard) sv.yard.bits = new Uint8Array(sv.yard.bits);
  const g2 = new B.Game(1); g2.restore(sv); g2.goYard({ walker: [0, 0, 0] }, false);
  console.log('restored yard cut', g2.grass.cut, '(was', cutNext + ')', 'doors', JSON.stringify(g2.doors));
  if (g2.grass.cut !== cutNext || !g2.doors.entry) ok = false;
  g2.goHome(0.5); console.log('restored style', JSON.stringify(g2.level.home.style)); if (g2.level.home.style.rug !== 2) ok = false;
  g.goHome(0.06);
  console.log('day', g.cal.day, g.modeName, 'saved', JSON.stringify(g.serialize()).length);
  if (g.cal.day !== 32 || g.modeName !== 'home' || !g.owned.includes('rug')) ok = false;
}
process.exit(ok && L1 === L2 ? 0 : 1);
