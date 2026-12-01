const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 760, height: 360 }, deviceScaleFactor: 2, hasTouch: true });
  p.on('pageerror', e => console.log('pageerror:', e.message));
  await p.goto('file:///home/user/lawn/web/index.html#lang=ru&shot=1');
  await p.waitForTimeout(1200);
  await p.mouse.move(500, 250); await p.mouse.down();
  await p.mouse.move(470, 200, { steps: 5 });   // drag up-left
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'shots/play-drag.png' });
  await p.mouse.move(540, 250, { steps: 5 });   // drag right
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'shots/play-drag2.png' });
  await p.mouse.up();
  console.log(JSON.stringify(await p.evaluate(() => window.__state())), 'fps', await p.evaluate(() => window.__fps));
  await b.close();
})();
