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
  B.modes.home.treat(g); if (g.inv.treats !== 0 || !(g.cat.eat > 0)) ok = false;
  for (let d = 0; d < 30; d++) {
    f.endDay(); if (d === 0 || f.overlay.bill.lines.some(l => l.id === 'rent')) console.log('day', g.cal.day, 'bill', f.overlay.bill.lines.map(l => l.id + l.v).join(' '), 'balance', f.overlay.bill.balance);
    f.tear(); if (f.startDay()) ok = false; f.step(2); if (!f.startDay()) ok = false; f.stayHome();
  }
  console.log('day', g.cal.day, g.modeName, 'saved', JSON.stringify(g.serialize()).length);
  if (g.cal.day !== 31 || g.modeName !== 'home' || !g.owned.includes('rug')) ok = false;
}
process.exit(ok && L1 === L2 ? 0 : 1);
