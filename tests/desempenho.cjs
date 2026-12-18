const { chromium } = require('playwright');
const { once } = require('node:events');
const { createLimiarServer } = require('../server.cjs');

async function main() {
  const app = createLimiarServer();
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  let browser;
  try {
    browser = await chromium.launch();
    const url = `http://127.0.0.1:${app.server.address().port}`;
    const results = [];
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      for (let sample = 0; sample < 3; sample++) {
        const page = await browser.newPage({ viewport, isMobile: viewport.width < 400, hasTouch: viewport.width < 400 });
        await page.addInitScript(() => {
          window.measure = { lcp: 0, cls: 0 };
          new PerformanceObserver((list) => {
            const last = list.getEntries().at(-1);
            if (last) window.measure.lcp = last.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.measure.cls += entry.value;
          }).observe({ type: 'layout-shift', buffered: true });
        });
        const failures = [];
        page.on('response', (res) => { if (res.status() >= 400) failures.push(new URL(res.url()).pathname); });
        await page.goto(url, { waitUntil: 'load' });
        await page.getByRole('heading', { name: 'Ficha de exemplo' }).waitFor();
        await page.waitForTimeout(350);
        results.push({ width: viewport.width, ...await page.evaluate(() => ({
          lcp: Math.round(window.measure.lcp), cls: Number(window.measure.cls.toFixed(4)),
          dom: Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),
          horizontal: document.documentElement.scrollWidth > innerWidth,
          bytes: performance.getEntriesByType('resource').reduce((total, entry) => total + entry.encodedBodySize, 0),
        })), failures });
        await page.close();
      }
    }
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url, { waitUntil: 'load' });
    const scales = [];
    for (const scale of [100, 70]) {
      if (scale === 70) for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Diminuir zoom' }).click();
      scales.push({ scale, ...await page.evaluate(() => ({ caption: document.querySelector('#zoom-label').textContent, columns: getComputedStyle(document.querySelector('#sheet-grid')).gridTemplateColumns, horizontal: document.documentElement.scrollWidth > innerWidth })) });
    }
    await page.close();
    console.log(JSON.stringify({ node: process.version, chromium: browser.version(), results, scales }, null, 2));
  } finally {
    await browser?.close();
    await app.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
