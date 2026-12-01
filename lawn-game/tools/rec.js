const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 760, height: 360 }, deviceScaleFactor: 1 });
  await p.goto('file:///home/user/lawn/web/index.html#' + process.argv[2]);
  await p.waitForTimeout(1500);
  for (let i = 0; i < 36; i++) {
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
    await p.screenshot({ path: `/tmp/rec/f${String(i).padStart(2, '0')}.png` });
  }
  await b.close();
})();
