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
process.exit(ok && L1 === L2 ? 0 : 1);
