const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 760, height: 360 }, deviceScaleFactor: 2 });
  p.on('console', m => console.log('console:', m.text()));
  p.on('pageerror', e => console.log('pageerror:', e.message));
  const shots = JSON.parse(process.argv[2]);
  for (const [name, hash, wait] of shots) {
    await p.goto('about:blank'); await p.goto('file:///home/user/lawn/web/index.html#' + hash);
    await p.waitForTimeout(wait || 2500);
    console.log(name, JSON.stringify(await p.evaluate(() => window.__state && window.__state())), 'fps', await p.evaluate(() => window.__fps));
    await p.screenshot({ path: '/home/user/lawn/shots/' + name + '.png' });
  }
  await b.close();
})();
