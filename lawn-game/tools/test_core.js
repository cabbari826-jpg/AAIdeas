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
  const g = new B.Game(1), f = g.flow; f.newGame(); const flip = () => { let n = 0; while (f.is('story') && n++ < 20) f.storyNext(); return n; };
  console.log('story cards at the start', flip());
  console.log('morning', g.modeName, f.overlay.kind, f.overlay.offers.map(o => [o.size, o.base, o.deadlineId, o.tall].join('/')).join('  '));
  const want = f.overlay.offers[0]; f.take(0); g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  if (g.contract.base !== want.base || g.modeName !== 'mow') ok = false;
  g.cal.money += 75; g.cal.today += 75; g.inv.cans = 0;
  f.openBoard('more'); console.log('more offers', f.overlay.offers.length); f.goHome(); flip();
  for (let i = 0; i < 600; i++) g.update(1 / 60, { steer: { x: -20, y: -20, mag: 1 } });
  console.log('home walker', g.walker.x.toFixed(2), g.walker.z.toFixed(2), 'cat', g.cat.state, 'sun', g.day.frac.toFixed(3));
  if (g.level.rects.some(q => g.walker.x > q.x0 + 0.05 && g.walker.x < q.x1 - 0.05 && g.walker.z > q.z0 + 0.05 && g.walker.z < q.z1 - 0.05)) ok = false;
  // shopping: a rug for 20, then a computer that is too dear
  g.cal.money = 30; const rugOk = B.modes.home.buy(g, 'rug'), pcOk = B.modes.home.buy(g, 'pc');
  console.log('buy rug', rugOk, 'pc', pcOk, 'money', g.cal.money, 'owned', g.owned.join(','));
  if (!rugOk || pcOk || g.cal.money !== 10) ok = false;
  g.cal.money = 45;   // the tractor's hire is on the bill too
  f.endDay(); f.tick('treat'); const nitroOk = f.tick('nitro');
  console.log('ticked', f.overlay.bill.ticked.join(','), 'nitro allowed', nitroOk, 'balance', f.overlay.bill.balance);
  const bal = f.overlay.bill.balance; f.tear(); if (g.inv.treats !== 1 || g.cal.money !== bal) ok = false;
  f.step(2); f.startDay(); flip(); f.stayHome();
  // the treat minigame: hold the pouch at the cat's mouth until the hearts are full
  B.modes.home.treat(g);
  for (let i = 0; i < 60 * 8 && g.modeName === 'treat'; i++) { const mo = g.treatGame.mouth || { u: 0.5, v: 0.5 }; g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, point: mo, hold: true, aspect: 2 }); }
  console.log('treat game ->', g.modeName, 'treats left', g.inv.treats, 'cat purr', g.cat.purr.toFixed(1));
  if (g.inv.treats !== 0 || g.modeName !== 'home') ok = false;
  for (let d = 0; d < 30; d++) {
    f.endDay(); if (d === 0 || f.overlay.bill.lines.some(l => l.id === 'rent')) console.log('day', g.cal.day, 'bill', f.overlay.bill.lines.map(l => l.id + l.v).join(' '), 'balance', f.overlay.bill.balance);
    f.tear(); if (f.startDay()) ok = false; f.step(2); if (!f.startDay()) ok = false; flip(); f.stayHome();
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
  // refuel: the can held over the neck and tipped pours into the tank; held off to the side it spills
  { const RF = B.modes.refuel;
    const pour = dx => { const q = new B.Game(3); q.load(3); q.inv.cans = 1; q.mower.fuel = 0.2; q.pushMode('refuel'); const asp = 2;
      for (let i = 0; i < 60 * 10 && q.modeName === 'refuel'; i++) {
        const r = q.refuel, fingers = [];
        if (r.placed) {
          const t = i / 60, hx = r.neck.x + dx, hy = 0.5;
          fingers.push({ id: 1, u: (i < 20 ? r.x : hx) / asp, v: i < 20 ? r.y : hy });   // hold the can, carry it over
          if (t > 1) { const a = Math.min(1.0, (t - 1) * 0.8), c = Math.cos(a), s = Math.sin(a), cx = RF.CORNER[0], cy = RF.CORNER[1];
            fingers.push({ id: 2, u: (r.x + cx * c + cy * s) / asp, v: r.y - cx * s + cy * c }); }   // and lift the bottom corner
        }
        q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, hold: true, fingers, aspect: asp });
      }
      return q.mower.fuel; };
    let best = 0, bestDx = 0; for (let dx = 0.1; dx <= 0.4; dx += 0.03) { const f = pour(dx); if (f > best) { best = f; bestDx = dx; } }
    const off = pour(-0.1);
    console.log('refuel aimed', best.toFixed(2), 'at', bestDx.toFixed(2), 'off target', off.toFixed(2)); if (!(best > off + 0.2 && best > 0.45)) ok = false; }
  // mowers: a client's push mower knocked about costs a fine; the market; tuning; electric bill
  { const q = new B.Game(4); q.opts = { offer: { tool: 'clientPush', base: 60, deadlineId: 'evening', seed: 4 } }; q.load(4);
    const m = q.mower; console.log('client mower', m.model, m.kind, 'speed', m.maxSpeed.toFixed(2), 'cut', m.cutRadius);
    B.mowers.condition(m, m.cond - 0.1); B.modes.mow.settle(q, 0.5);
    const fine = q.job.payout.lines.find(l => l.id === 'damage'); console.log('fine', fine && fine.v, 'stars', q.job.stars);
    if (m.kind !== 'push' || !fine || fine.v >= 0) ok = false;
    q.cal.money = 200; q.flow.goHome(); q.flow.openMarket(); const L = q.flow.overlay.list, ei = L.findIndex(l => l.id === 'electric' && !l.used);
    const bought = q.flow.buyMower(ei); console.log('bought electric', bought, 'gear', q.gear.id, q.gear.rented, 'money', q.cal.money, 'home mower', q.mower.model);
    if (!bought || q.gear.id !== 'electric' || q.gear.rented || q.mower.model !== 'electric') ok = false;
    const lines = q.endDay().lines.map(l => l.id); console.log('bill with electric', lines.join(',')); if (!lines.includes('power') || lines.includes('mowerRent')) ok = false;
    q.flow.overlay = null; q.gear.dirt = 0.6; B.modes.home.garage(q); const st = B.modes.tune.act(q, 'sticker'), pn = B.modes.tune.act(q, 'paint');
    B.modes.tune.act(q, 'wash'); for (let i = 0; i < 400 && q.gear.dirt > 0; i++) q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, hold: true, point: { u: 0.5 + 0.1 * Math.sin(i * 0.5), v: 0.5 } });
    console.log('tune sticker', st, q.gear.sticker, 'paint', pn, q.gear.paint, 'dirt after wash', q.gear.dirt.toFixed(2), 'money', q.cal.money);
    if (!st || q.gear.paint !== 1 || q.gear.dirt > 0.02) ok = false;
    B.modes.tune.leave(q); const sold = q.flow.openMarket() || q.flow.sellMower(); console.log('sold', sold, 'gear', q.gear.id, q.gear.rented); if (!q.gear.rented) ok = false; }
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
  // the cat's food: walk to the empty bowl, fill it by hand, the cat comes and eats
  { const q = new B.Game(7); q.goHome(0.5); q.bowl = 'empty'; B.modes.home.rebuild(q); const b = B.modes.home.bowl(q), n0 = q.inv.catFood;
    q.walker.place(b.x - 0.45, b.z + 0.2, 0); q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } }); const nr = q.near;
    const fed = B.modes.home.feed(q); let t = 0; for (; t < 60 * 60 && q.bowl !== 'eaten'; t++) q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
    console.log('cat food near', nr, 'fed', fed, 'bag', n0, '->', q.inv.catFood, 'bowl', q.bowl, 'after', (t / 60).toFixed(1) + 's');
    if (nr !== 'feed' || !fed || q.inv.catFood !== n0 - 1 || q.bowl !== 'eaten') ok = false;
    // month end: rent and a tenth of the month's earnings in tax
    while (q.cal.date.dom !== B.MONTH_DAYS[q.cal.date.month]) q.cal.day++;
    q.monthEarned = 400; const bill = q.endDay(), tx = bill.lines.find(l => l.id === 'tax');
    console.log('month-end bill', bill.lines.map(l => l.id + ' ' + l.v).join(', ')); if (!tx || tx.v !== -40 || !bill.lines.find(l => l.id === 'rent')) ok = false;
    }
  // moving house: the fee, the new rent on the month's bill, an earlier morning
  { const q = new B.Game(9); q.goHome(0.5); q.cal.money = 100; const no = B.homes.move(q, 1); q.cal.money = 500; const yes = B.homes.move(q, 1);
    q.goHome(0.5); const tier = q.level.home.tier; while (q.cal.date.dom !== B.MONTH_DAYS[q.cal.date.month]) q.cal.day++;
    const rent = q.endDay().lines.find(l => l.id === 'rent'); q.nextMorning(); const down = B.homes.move(q, 0);
    console.log('move poor', no, 'move', yes, 'money', q.cal.money, 'tier', tier, 'rent', rent && rent.v, 'wake', q.day.frac.toFixed(3), 'down', down, q.home);
    if (no || !yes || tier !== 1 || !rent || rent.v !== -200 || q.day.frac > 0.04 || !down || q.home !== 0) ok = false; }
  g.goHome(0.06);
  console.log('day', g.cal.day, g.modeName, 'saved', JSON.stringify(g.serialize()).length);
  if (g.cal.day !== 32 || g.modeName !== 'home' || !g.owned.includes('rug')) ok = false;
}
// sale day: 10% off at home, gone once a job is taken
{ const q = new B.Game(5); q.cal.day = 6; q.cal.money = 100; q.taken = []; q.goHome(0.2);
  const ok1 = B.modes.home.buy(q, 'rug'), after = q.cal.money;
  q.taken = [123]; const ok2 = B.modes.home.buy(q, 'lamp'), after2 = q.cal.money;
  console.log('sale day rug', 100 - after, 'lamp after a job', after - after2); if (!(ok1 && ok2 && 100 - after === 18 && after - after2 === 25)) ok = false; }
// workbench: steady whetstone strokes sharpen the whole edge; circling the bolts and swapping
// the plug fixes the engine (to 90%) and the parts are paid
{ const q = new B.Game(4); q.goHome(0.3); q.gear = B.mowers.fresh('starter', 0.4); q.gear.sharp = 0.3; q.cal.money = 100; q.mowerHere = true;
  const toU = (x, y) => ({ u: 0.5 + x * B.repair.CARD / 2, v: 0.5 + y * B.repair.CARD });
  const run = pts => { for (const p of pts) q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, hold: !!p, point: p ? toU(p[0], p[1]) : null, aspect: 2 }); };
  B.modes.home.garage(q); B.modes.tune.act(q, 'sharpen');
  for (let s = 0; s < 14 && q.modeName === 'repair' && !q.repairUI.done; s++) { const pts = []; for (let i = 0; i <= 60; i++) pts.push([(s % 2 ? 0.5 - i / 60 : -0.5 + i / 60), 0.1]); pts.push(null); run(pts); }
  const sharp = q.gear.sharp; run(new Array(120).fill(null));
  B.modes.tune.act(q, 'fix'); const R = q.repairUI, cost = R.cost;
  for (const b of R.bolts) { const pts = []; for (let a = 0; a <= 12; a += 0.25) pts.push([b.x + Math.cos(a) * 0.06, b.z + Math.sin(a) * 0.06]); pts.push(null); run(pts); }
  const P = B.repair.PLUG, T = B.repair.TRAY, line = (a, b) => { const pts = []; for (let i = 0; i <= 20; i++) pts.push([a[0] + (b[0] - a[0]) * i / 20, a[1] + (b[1] - a[1]) * i / 20]); pts.push(null); run(pts); };
  line(P, [-0.4, 0.25]); line(T, P); const done = R.done; run(new Array(120).fill(null));
  console.log('whetstone ->', sharp.toFixed(2), 'engine', done, 'cond', q.gear.cond.toFixed(2), 'paid', 100 - q.cal.money, '(parts', cost + ')', 'mode', q.modeName);
  if (sharp < 0.99 || !done || Math.abs(q.gear.cond - 0.9) > 0.01 || 100 - q.cal.money !== cost || q.modeName !== 'tune') ok = false; }
// playing with the cat: hold the laser dot still near it and it pounces; stroke its back
{ const q = new B.Game(4); q.goHome(0.3); q.cat.x = 0.5; q.cat.z = 0.6; q.cat.state = 'sit';
  q.pushMode('catplay'); for (let i = 0; i < 30; i++) q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  const at = (x, z) => { const s = B.toScreen(q, x, 0, z, 2); return { u: s.u, v: s.v + B.modes.catplay.LIFT }; };
  const f = B.floorAt(q, B.toScreen(q, 1.2, 0, 0.9, 2).u, B.toScreen(q, 1.2, 0, 0.9, 2).v, 2);
  let t = 0; for (; t < 60 * 30 && q.catPlay.catches < 3; t++) { const k = (t / 120 | 0) % 2, p = at(k ? 1.2 : -0.2, 1.0); q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, hold: true, point: p, aspect: 2 }); }
  const caught = q.catPlay.catches;
  B.modes.catplay.toy(q, 'brush'); for (let i = 0; i < 40; i++) q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, aspect: 2 });
  for (let s = 0; s < 12 && !q.catPlay.done; s++) { const S = B.modes.catplay.backOnScreen(q, 2); for (let i = 0; i <= 30; i++) { const k = i / 30; q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, hold: true, point: { u: S.a.u + (S.b.u - S.a.u) * k, v: S.a.v + (S.b.v - S.a.v) * k }, aspect: 2 }); } q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, aspect: 2 }); }
  console.log('cat play: floor round trip', f.x.toFixed(2), f.z.toFixed(2), 'laser catches', caught, 'in', (t / 60).toFixed(1) + 's', 'brushed to', q.catPlay.joy.toFixed(2), 'done', q.catPlay.done);
  if (Math.abs(f.x - 1.2) > 0.01 || Math.abs(f.z - 0.9) > 0.01 || caught < 3 || !q.catPlay.done) ok = false;
  B.modes.catplay.leave(q); if (q.modeName !== 'home') ok = false; }
// the pool: sweep the net through every leaf, shake it into the bucket; the slip pays for it
{ const q = new B.Game(11, { pool: true }); const P = q.level.pool; q.control = 'foot'; q.walker.x = P.x; q.walker.z = P.z + P.hz + 0.7; q.pushMode('pool');
  const n0 = q.job.poolLeaves.length, step = (x, z, hold = true) => q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 }, hold, point: hold ? B.toScreen(q, x, B.POOL_Y, z, 2) : null, aspect: 2 });
  for (let i = 0; i < 30; i++) step(0, 0, false);
  for (let k = 0; k < 60 && q.modeName === 'pool' && !q.poolUI.done; k++) {
    const U = q.poolUI, L = q.job.poolLeaves;
    if (U.held >= B.pool.HOLD || (!L.length && U.held)) { step(P.bucket.x, P.bucket.z); step(P.bucket.x + 0.05, P.bucket.z); step(0, 0, false); continue; }
    const l = L[0]; for (let i = 0; i <= 12; i++) step(l.x - 0.3 + i * 0.05, l.z); step(0, 0, false);
  }
  for (let i = 0; i < 120; i++) step(0, 0, false);
  q.job.phase = 'done'; B.modes.mow.settle(q, 0.4); const line = q.job.payout.lines.find(l => l.id === 'poolLine');
  console.log('pool: leaves', n0, 'clean', !!P.clean, 'mode', q.modeName, 'slip', line && line.v);
  if (!P.clean || q.modeName !== 'mow' || !line || line.v !== B.contract.POOL) ok = false; }
// autumn leaves and winter snow: a scripted gardener blows, rakes, bags and bins; a tractor ploughs
{ const q = new B.Game(12, { kind: 'leaves', season: 'autumn' }), D = q.job.drift, G = q.grass, w = q.walker, idle = { x: 0, y: 0, mag: 0 };
  let t = 0; const stages = [], at = {}, go = (fx, fz) => { q.update(1 / 60, { steer: { x: fx * 30, y: fz * 30, mag: 0.8 } }); t++; if (!stages.includes(D.stage)) { stages.push(D.stage); at[D.stage] = t / 60 | 0; } };
  // blow: strips from far to near, each straight at its nearest tarp
  const pts = []; for (let x = -G.hx + 0.6; x < G.hx; x += 1.3) for (let z = -G.hz + 0.6; z < G.hz; z += 1.3) { const p = D.piles.reduce((a, b) => Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b); pts.push([x, z, p, Math.hypot(p.x - x, p.z - z)]); }
  pts.sort((a, b) => b[3] - a[3]);
  for (const [x, z, p, d] of pts) { if (D.stage !== 'blow') break; if (B.drift.amountAt(q, x, z) < 0.05 && d > 2) continue; const fx = (p.x - x) / d, fz = (p.z - z) / d; w.place(x, z, Math.atan2(fx, fz)); for (let i = 0; i < 480 && Math.hypot(w.x - p.x, w.z - p.z) > 1.6 && D.stage === 'blow'; i++) go(fx, fz); }
  // rake: walk the lawn in lanes
  for (let z = -G.hz + 0.6, dir = 1; z < G.hz && D.stage === 'rake'; z += 1.2, dir = -dir) { w.place(-dir * (G.hx - 0.4), z, dir > 0 ? Math.PI / 2 : -Math.PI / 2); for (let i = 0; i < 60 * 30 && Math.abs(w.x) < G.hx - 0.35 + (i < 10 ? 1 : 0) && D.stage === 'rake'; i++) go(dir, 0); }
  // bag the heaps, carry the bags
  for (let n = 0; n < 3000 && q.job.phase === 'play'; n++) {
    const pile = D.piles.find(p => p.amt > 0.01), L = q.level;
    if (D.ctx) B.drift.act(q); else if (D.carry) w.place(L.bin.x, L.bin.z - 0.9, 0); else if (pile && D.stage === 'bag') w.place(pile.x + 1.0, pile.z, 0); else if (D.bags[0]) w.place(D.bags[0].x + 0.4, D.bags[0].z, 0);
    q.update(1 / 60, { steer: idle }); t++;
  }
  for (let i = 0; i < 300 && q.job.phase !== 'done'; i++) { q.update(1 / 60, { steer: idle }); t++; }
  console.log('leaves: stages', stages.map(s => s + '@' + at[s] + 's').join(' > '), 'phase', q.job.phase, 'after', (t / 60 | 0) + 's of a', q.day.dayLen + 's day', 'thrown', D.thrown, 'pay', q.job.payout && q.job.payout.lines.map(l => l.id + ' ' + l.v).join(', '));
  if (q.job.phase !== 'done' || stages.slice(0, 3).join() !== 'blow,rake,bag' || !(q.job.payout && q.job.payout.total > 0)) ok = false; }
{ const q = new B.Game(12, { kind: 'snow', season: 'winter', kitten: false }), D = q.job.drift, m = q.mower, L = q.level.lawn; let t = 0;
  q.mower.fuel = 1; q.inv.cans = 9;
  for (let lane = -L.hx + 0.6; lane < L.hx && q.job.phase === 'play'; lane += 1.1) for (const dir of [-1, 1]) {   // push each lane off the far and near edges
    m.x = lane; m.z = dir < 0 ? L.hz - 0.8 : -L.hz + 0.8; m.a = dir < 0 ? Math.PI : 0; m.v = 0;
    for (let i = 0; i < 60 * 12 && q.job.phase === 'play'; i++, t++) { m.fuel = 1; q.update(1 / 60, { steer: { x: 0, y: dir * 30, mag: 1 } }); if (Math.abs(m.z) > L.hz - 0.75 && i > 60) break; }
  }
  for (let i = 0; i < 600 && q.job.phase !== 'done'; i++) q.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  console.log('snow: progress', (q.job.progress || 0).toFixed(2), 'phase', q.job.phase, 'banked', (D.banked || 0).toFixed(0), 'of', D.total0.toFixed(0));
  if (q.job.phase !== 'done' || q.job.sunset || (q.job.progress || 0) < 0.99) ok = false; }
// the first winter: a kitten under the snow; the tractor stops short, the shovel finds it, it comes home
{ const q = new B.Game(14, { kind: 'snow', season: 'winter' }), D = q.job.drift, K = D.kitten, m = q.mower, idle = { x: 0, y: 0, mag: 0 };
  m.x = K.x; m.z = K.z + 3; m.a = Math.PI; m.v = 0;
  for (let i = 0; i < 240; i++) { m.fuel = 1; q.update(1 / 60, { steer: { x: 0, y: -30, mag: 1 } }); }
  const kept = B.drift.amountAt(q, K.x, K.z), gap = Math.hypot(m.x - K.x, m.z - K.z);
  B.modes.mow.dismount(q); q.walker.place(K.x, K.z - 1.0, 0);   // round the far side, away from the parked tractor
  for (let i = 0; i < 300 && !K.found; i++) q.update(1 / 60, { steer: { x: 0, y: 10, mag: 0.4 } });
  console.log('kitten: heard', !!K.heard, 'tractor stopped', gap.toFixed(2) + 'm off, snow kept', kept.toFixed(2), 'found by hand', K.found, 'g.kitten', JSON.stringify(q.kitten));
  q.goHome(0.5); for (let i = 0; i < 120; i++) q.update(1 / 60, { steer: idle });
  console.log('  at home: kit', !!q.kit, 'note', q.homeNote);
  if (!K.heard || kept < 0.5 || gap < 0.7 || !K.found || !q.kitten || !q.kit || q.homeNote !== 'home') ok = false; }
// pattern orders: lanes driven the right way give the client's drawing; a pitch comes once a week and needs the roller
{ const res = [];
  for (const kind of ['stripes', 'checks']) for (const pitch of [false, true]) {
    const L = B.levelgen.generate(31, { pattern: kind, pitch }), G = new B.GrassField(L), P = L.pattern;
    const lanes = (n, w, along) => { for (let a = 0; a < n; a++) { const c = -(along ? L.lawn.hx : L.lawn.hz) + (a + 0.5) * w, d = a & 1 ? 1 : -1, far = along ? L.lawn.hz : L.lawn.hx;
      for (let s2 = -far + 0.2; s2 <= far - 0.2; s2 += 0.09) along ? G.cutCircle(c, s2, w / 2 + 0.06, 0, d, null) : G.cutCircle(s2, c, w / 2 + 0.06, -d, 0, null); } };
    lanes(P.n, P.w, true); if (kind === 'checks') lanes(P.nz, P.wz, false);
    const good = G.patternScore(P);
    const H = new B.GrassField(L); for (let z = -L.lawn.hz + 0.5; z < L.lawn.hz; z += 1.1) for (let x = -L.lawn.hx; x < L.lawn.hx; x += 0.09) H.cutCircle(x, z, 0.62, 1, 0, null);   // all one way
    const plain = H.patternScore(P);
    res.push(kind + (pitch ? '/pitch' : '') + ' ' + good.toFixed(2) + ' vs plain ' + plain.toFixed(2));
    if (good < 0.85 || plain > 0.6) ok = false;
  }
  const c = { base: 100 }; const bon = [0.5, 0.7, 0.9].map(x => B.contract.patternBonus(c, x));
  const q = new B.Game(5); q.cal.day = 4; q.gear = { id: 'deluxe', rented: false, cond: 1, sharp: 1, dirt: 0, engine: 0, bought: {} }; q.pitchRestored = true; let offers = q.offers(); const pitch = offers.find(o => o.pitch);
  const locked = pitch && pitch.locked && pitch.lock === 'roller'; q.inv.roller = 1; offers = q.offers(); const open = offers.find(o => o.pitch && !o.locked);
  console.log('patterns:', res.join(', '), '| bonus at 50/70/90%:', bon.join('/'), '| pitch on day 4:', !!pitch, 'locked without roller', !!locked, 'open with it', !!open);
  if (bon[0] !== 0 || bon[2] !== 35 || !pitch || !locked || !open) ok = false; }
// 0.30 watering: an ordered job goes play -> finishing -> water -> done with the watering paid;
// each tool can wet the lawn by a simple script; a free watering raises the rating
{
  const go = (tool, free) => {
    const g = new B.Game(5, { water: free ? false : tool, season: 'summer' }); if (!free) g.opts.water = tool;
    if (!free) g.level.water = tool; else g.level.water = null;
    const G = g.grass; for (let k = 0; k < G.nx * G.nz; k++) if (!G.cells[k * 4 + 2]) G.cells[k * 4] = 255; G.cut = G.cuttable; G.tallLeft = 0;
    if (!free) { g.contract.water = B.water.price(g.contract.area); g.contract.waterTool = tool; }
    const idle = { steer: { x: 0, y: 0, mag: 0 } };
    for (let i = 0; i < 1200 && g.job.phase !== 'water' && g.job.phase !== 'done'; i++) g.update(1 / 60, g.mower.v ? idle : idle);
    if (free) { if (g.job.phase !== 'done') return 'not done'; if (!B.water.canFree(g)) return 'no free offer'; g.rep = 4; B.water.start(g, true); }
    if (g.job.phase !== 'water') return 'phase ' + g.job.phase;
    const L = g.level.lawn, W = g.job.water, w = g.walker; let steps = 0;
    // walk a lawn-mower pattern; sprinklers are set down every 5 m and picked up after a few seconds
    const step = tool === 'hose' ? 1.4 : 6;
    outer: for (let pass = 0; pass < 3; pass++) for (let z = -L.hz + 0.8 + pass * 0.6; z <= L.hz; z += step) for (let x = -L.hx + 0.8; x <= L.hx; x += tool === 'hose' ? 0.5 : 6) {
      w.place(x, z, Math.PI / 2);
      if (W.dev) { w.a = tool === 'rover' ? 0 : Math.PI / 2; B.water.act(g, tool === 'rover' ? 'wRun' : 'wPlace'); }
      for (let i = 0; i < (tool === 'hose' ? 25 : tool === 'rover' ? 600 : 240); i++) { g.update(1 / 60, idle); steps++; if (g.job.phase !== 'water') break outer; }
      if (W.dev && W.dev.state !== 'carried') { w.place(W.dev.x + 0.5, W.dev.z, 0); B.water.act(g, 'wTake'); }
    }
    const P = g.job.payout, wl = P && P.lines.find(l => l.id === 'waterLine');
    return `${g.job.phase} wet ${(W.pct * 100).toFixed(0)}% in ${(steps / 60).toFixed(0)} s` + (free ? ` thanks ${!!g.job.thanks} rep ${g.rep.toFixed(2)}` : ` paid ${wl ? wl.v : 'none'} of ${g.contract.water}`);
  };
  const r = ['hose', 'sprinkler', 'rover'].map(t => t + ': ' + go(t)), f = go('hose', true);
  console.log('watering:', r.join(' | '), '| free:', f);
  if (r.some(s => !/done/.test(s) || /paid none/.test(s)) || !/thanks true/.test(f)) { ok = false; console.log('WATERING FAILED'); }
  const offers = []; for (let d = 60; d < 160; d++) offers.push(...B.board.offers(d, 'summer', 0.1).filter(o => o.water));
  console.log('summer offers with watering over 100 days:', offers.length, 'tools', [...new Set(offers.map(o => o.water))].join(','), 'pay e.g.', offers.slice(0, 4).map(o => o.area + 'm2=' + o.waterPay).join(' '));
}
// the story: the uncle's week (he cooks, he fills the mower), his farewell on day 7, letters later
{ const q = new B.Game(11), f = q.flow; f.newGame(); const seen = [];
  const read = () => { let n = 0; while (f.is('story') && n++ < 30) { const c = f.overlay && f.overlay.card || q.storyUI; if (c) seen.push(c.type + ':' + (c.key || '') + (c.i != null ? c.i : '')); f.storyNext(); } };
  read(); const here0 = B.story.uncleHere(q); let food0 = false, leftDay = -1;
  for (let d = 0; d < 16; d++) {
    f.endDay(); if (f.overlay.bill.lines.some(l => l.id === 'uncleFood')) food0 = true; f.tear(); f.step(2); f.startDay(); read();
    if (leftDay < 0 && q.story.left) leftDay = B.story.dayOf(q); f.stayHome();
  }
  const letters = seen.filter(s => s.startsWith('letter')).length;
  console.log('story: uncle at start', here0, 'he cooks', food0, 'left on story day', leftDay, 'letters by day 16', letters, 'cards', seen.length);
  if (!here0 || !food0 || leftDay !== 7 || letters < 2) { ok = false; console.log('STORY FAILED'); }
}
// the kitten: named on the first evening home, then the uncle writes about it
{ const q = new B.Game(13), f = q.flow; q.story = B.story.fresh(q.cal.day - 30); q.story.left = true; q.story.read = B.STORY.LETTERS.map(l => l[2]).concat(B.intro.letters(q).map(l => l[2]));
  q.kitten = { day: q.cal.day }; f.goHome(); const asked = f.is('story') && f.overlay.card.type === 'name';
  f.nameKit(3); while (f.is('story')) f.storyNext();
  let got = null; for (let d = 0; d < 5 && !got; d++) { f.endDay(); f.tear(); f.step(2); f.startDay(); if (f.is('story') && f.overlay.card.key === 'k1') got = f.overlay.card; while (f.is('story')) f.storyNext(); f.stayHome(); }
  console.log('kitten: asked', asked, 'name', q.kitten.name, 'letter k1 with', got && got.kit);
  if (!asked || q.kitten.name !== 'Snowball' || !got || got.kit !== 'Snowball') { ok = false; console.log('KITTEN NAME FAILED'); }
}
// mowing feel: drive across fresh grass and back over it: ticks while cutting, a strip chime after
{ const q = new B.Game(21, { season: 'summer', tall: false, water: false }), ev = {}; q.mower.fuel = 1;
  for (let i = 0; i < 60 * 9; i++) { const back = i > 60 * 5; q.update(1 / 60, { steer: { x: 0, y: back ? 1 : -1, mag: 1 }, point: null, hold: false, aspect: 2 }); for (const e of q.drainEvents()) ev[e.type] = (ev[e.type] || 0) + 1; }
  console.log('feel: chew', ev.chew || 0, 'strip', ev.strip || 0);
  if (!(ev.chew > 3) || !(ev.strip >= 1)) { ok = false; console.log('FEEL FAILED'); }
}
// regular clients: they call after the uncle has left, same garden, notes, a gift on the 4th visit
{ const q = new B.Game(31); q.cal.day = 190; q.story = B.story.fresh(q.cal.day - 40); q.story.left = true;
  let found = null; for (let d = 0; d < 7 && !found; d++) { const o = q.offers().find(o => o.client); if (o) found = o; else q.cal.day++; }
  const L1 = B.levelgen.generate(found.seed, { season: 'autumn', offer: found }), cans = q.inv.cans;
  const notes = []; for (let i = 0; i < 4; i++) notes.push(B.clients.visited(q, 'tom').key);
  const L4 = B.levelgen.generate(B.clients.get('tom').seed, { season: 'autumn', client: 'tom', visit: 4 });
  console.log('clients: today', found.client, 'decor', (L1.decor || []).map(d => d.type).join(','), 'tom notes', notes.join(','), 'gift cans', cans, '->', q.inv.cans, 'decor at 4', L4.decor.map(d => d.type).join(','), 'letters', B.clients.letters(q).map(l => l[2]).join(','));
  if (!found || q.inv.cans !== cans + 1 || notes[3] !== 'n_tom4' || !L4.decor.length || !B.clients.letters(q).length) { ok = false; console.log('CLIENTS FAILED'); }
}
// the town map: districts open with stars and days; the city's first job is the finale
{ const q = new B.Game(41); q.story = B.story.fresh(q.cal.day - 310); q.story.left = true; q.rep = 4.8;
  const opened = []; for (let i = 0; i < 6; i++) { const c = B.districts.unlock(q); if (c) opened.push(c.district); }
  const offers = q.offers(), cities = offers.filter(o => o.district === 'city').length;
  const fin = B.districts.finale(q, { district: 'city' }), again = B.districts.finale(q, { district: 'city' });
  console.log('districts: opened', opened.join(','), 'city cards today', cities, 'finale cards', fin && fin.length, 'again', again);
  if (opened.length !== 4 || !fin || fin.length !== 4 || again || !q.story.done) { ok = false; console.log('DISTRICTS FAILED'); }
}
// your garden: buy once, it stands in the yard and blocks the way
{ const q = new B.Game(51); q.cal.money = 100; const a = B.garden.buy(q, 'bench'), b = B.garden.buy(q, 'bench'); q.goYard({ walker: [0, 0, 0] }, false);
  const has = (q.level.decor || []).some(d => d.type === 'bench'), blocks = q.obstacles.some(o => Math.abs(o.x + 3.7) < 0.01);
  console.log('garden: bought', a, 'twice', b, 'money', q.cal.money, 'in yard', has, 'blocks', blocks);
  if (!a || b || q.cal.money !== 80 || !has || !blocks) { ok = false; console.log('GARDEN FAILED'); }
}
// 0.34 weather: same day same weather, rain grows grass and pays more, winter never rains
{ const a = B.weather.today(40, 'spring'), b = B.weather.today(40, 'spring'); ok = ok && a.kind === b.kind;
  let kinds = {}; for (let d = 0; d < 200; d++) kinds[B.weather.today(d, 'summer').kind] = 1; ok = ok && kinds.rain && kinds.hot && kinds.clear;
  for (let d = 0; d < 60; d++) ok = ok && B.weather.today(d, 'winter').kind !== 'rain';
  const dry = B.levelgen.generate(4242, { season: 'spring', kind: 'mow' }), wet = B.levelgen.generate(4242, { season: 'spring', kind: 'mow', weather: 'rain' });
  ok = ok && wet.rainy && wet.growth.base > dry.growth.base && wet.cloud > 0;
  const s = B.weather.shade(B.sunState(0.4, 'spring'), 0.45); ok = ok && s.sky.length === 3;
  console.log('weather', ok ? 'ok' : 'FAIL'); }
// 0.35 album: the path is noted while mowing, kept, replayed to the same cut lawn
{ const g = new B.Game(1); const o = g.offers().find(x => !x.locked && x.kind === 'mow'); g.startJob(o); g.update(0, { steer: { x: 0, y: 0, mag: 0 } });
  for (let i = 0; i < 1800; i++) { const t = i / 60; g.update(1 / 60, { steer: { x: Math.sin(t * 0.7) * 20, y: Math.cos(t * 0.5) * 20, mag: 1 } }); }
  const cut = g.grass.progress, pts = (g.job.path || []).length / 2;
  g.job.phase = 'done'; g.job.stars = 3; const kept = B.album.keep(g), twice = B.album.keep(g);
  B.album.start(g); const mid = g.grass.progress; for (let i = 0; i < 60 * 12 && !g.job.replay.end; i++) g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  const again = g.grass.progress; B.album.close(g);
  const e = g.album[0]; g.replay(e); for (let i = 0; i < 60 * 12 && !g.job.replay.end; i++) g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } });
  const fromAlbum = g.grass.progress, wasAlbum = g.job.replay.album; g.replayBack();
  const good = pts > 100 && kept && !twice && mid < 0.01 && Math.abs(again - cut) < 0.08 && Math.abs(fromAlbum - again) < 0.001 && wasAlbum && g.modeName === 'home';
  ok = ok && good; console.log('album: pts', pts, 'cut', cut.toFixed(3), 'replay', again.toFixed(3), 'from album', fromAlbum.toFixed(3), good ? 'ok' : 'FAIL'); }
// 0.36 helper: Sam asks once, takes the smallest plain lawn, 40% on the receipt
{ const g = new B.Game(1); g.flow.newGame(); g.story.left = true; g.rep = 4.3; g.cal.day += 70; g.story.start = g.story.start || 0;
  const c = B.helper.unlock(g), again = B.helper.unlock(g); const offs = g.offers(), mine = offs.filter(o => o.helper);
  const bill = B.economy.bill(g), line = bill.lines.find(l => l.id === 'helperPay');
  const good = c && c.key === 'helper' && !again && mine.length <= 1 && (!mine.length || mine[0].locked && line && line.v === Math.round(mine[0].base * 0.4));
  ok = ok && good; console.log('helper:', !!c, mine.length, line && line.v, good ? 'ok' : 'FAIL'); }
// 0.37 meeting: Walter waits at the City lawn; when it is done the talk happens there, once
{ const g = new B.Game(1); g.flow.newGame(); g.story.left = true; const o = Object.assign({}, g.offers().find(x => x.kind === 'mow' && !x.locked), { district: 'city', water: null, pattern: null, pat: null });
  g.flow.overlay = null; g.startJob(o); g.level.water = null; const watch = !!B.meeting.spot(g); g.grass.finishStep(1e9, () => {}); g.grass.tallLeft = 0;
  for (let i = 0; i < 400; i++) { g.update(1 / 60, { steer: { x: 0, y: 0, mag: 0 } }); g.flow.step(1 / 60); }
  const talk = g.flow.is('story') && g.flow.overlay.card.key === 'meet'; let n = 0; while (g.flow.is('story') && n++ < 10) g.flow.storyNext();
  const good = watch && talk && g.story.done && !g.focus && !B.meeting.pending(g);
  ok = ok && good; console.log('meeting:', watch, talk, n, g.job.phase, g.job.doneT, g.flow.overlay && g.flow.overlay.kind, g.modeName, good ? 'ok' : 'FAIL'); }
// 0.38 natural gates: pitch only with your own deluxe (first a restore), night needs energy, deck widens the cut
{ const g = new B.Game(1); g.flow.newGame(); g.story.left = true; let d = g.cal.day; while (d % 14 !== B.board.PITCH_DAY || g.cal.season === 'winter') d++; g.cal.day = d;
  const noPitch = !g.offers().some(o => o.pitch); g.gear = { id: 'deluxe', rented: false, cond: 1, sharp: 1, dirt: 0, engine: 0, bought: {} };
  const p = g.offers().find(o => o.pitch); const restore = !!(p && p.restore);
  g.energy = 0.2; g.inv.energy = 0; let dn = 0; for (; dn < 30; dn++) { g.cal.day = d + dn; if (g.offers().some(o => o.time === 'night')) break; }
  const nightLocked = g.offers().filter(o => o.time === 'night').every(o => o.locked && o.lock === 'energy'); g.inv.energy = 1; const nightOk = g.offers().filter(o => o.time === 'night').every(o => !o.locked || o.lock !== 'energy');
  g.inv.deck = 1; const r0 = B.mowers.spec('deluxe').cutRadius; const o = Object.assign({}, g.offers().find(x => x.kind === 'mow' && !x.locked && x.time !== 'night'), { tool: 'own' }); g.startJob(o);
  const wide = g.mower.cutRadius > r0 * 1.3, tired = g.energy < 1;
  const good = noPitch && restore && nightLocked && nightOk && wide && tired;
  ok = ok && good; console.log('gates:', noPitch, restore, nightLocked, nightOk, wide, tired, good ? 'ok' : 'FAIL'); }
// 0.41 staying late: at the client's time the job asks; staying keeps the rating and runs into the dusk
// until dark, then tomorrow is a rest day; stopping pays the share and costs two stars
{ const mk = () => { const g = new B.Game(1); g.flow.newGame(); while (g.flow.is('story')) g.flow.storyNext(); const L = g.flow.overlay.offers; g.flow.take(L.findIndex(x => x.kind === 'mow' && !x.locked && x.time !== 'night')); g.contract.deadline = g.day.frac + 0.002; return g; };
  const still = { steer: { x: 0, y: 0, mag: 0 } };
  const a = mk(); for (let i = 0; i < 120 && a.job.ot !== 'ask'; i++) a.update(1 / 60, still);
  const asked = a.job.ot === 'ask', f0 = a.day.frac; for (let i = 0; i < 60; i++) a.update(1 / 60, still); const frozen = a.day.frac === f0;
  B.overtime.stay(a); a.day.frac = 1.19; for (let i = 0; i < 1200 && a.job.phase === 'play'; i++) a.update(1 / 60, still);
  const dark = a.job.phase === 'done' && a.job.dark && a.job.stars >= 4 && a.tired === 2 && !a.job.payout.lines.some(l => l.id === 'late');
  a.flow.goHome(); while (a.flow.is('story')) a.flow.storyNext(); a.flow.endDay(); a.flow.tear(); a.flow.overlay.t = 2; a.flow.startDay();
  const note = a.flow.is('story') && a.flow.overlay.card.key === 'restDay'; while (a.flow.is('story')) a.flow.storyNext();
  const rest = a.flow.is('board') && a.flow.overlay.offers.every(o => o.locked && o.lock === 'rest') && a.day.frac >= B.overtime.REST_WAKE;
  const b = mk(); for (let i = 0; i < 120 && b.job.ot !== 'ask'; i++) b.update(1 / 60, still); B.overtime.stop(b);
  const stopped = b.job.phase === 'done' && b.job.stars <= 3 && (b.contract.deadline = b.day.frac, true) && b.job.payout.lines[0].id === 'partPay' && !b.tired;
  const good = asked && frozen && dark && note && rest && stopped;
  ok = ok && good; console.log('overtime:', asked, frozen, dark, note, rest, stopped, good ? 'ok' : 'FAIL'); }
process.exit(ok && L1 === L2 ? 0 : 1);
