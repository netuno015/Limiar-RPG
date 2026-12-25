const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createLimiarServer } = require('../server.cjs');

async function main() {
  const project = path.join(__dirname, '..');
  const harness = path.join(project, '.limiar', process.env.LIMIAR_AUDIT_DIR || 'lighthouse-tools');
  const modulePath = require.resolve('lighthouse', { paths: [harness, project] });
  const { default: lighthouse } = await import(pathToFileURL(modulePath));
  const { default: desktopConfig } = await import(pathToFileURL(path.join(path.dirname(modulePath), 'config', 'desktop-config.js')));
  const launcherPath = require.resolve('chrome-launcher', { paths: [path.dirname(modulePath)] });
  const { launch } = await import(pathToFileURL(launcherPath));
  const browsers = path.join(project, '.limiar', 'browser');
  let chromePath = process.env.LIMIAR_CHROME_PATH;
  if (!chromePath && fs.existsSync(browsers)) {
    const folder = fs.readdirSync(browsers).find((name) => name.startsWith('chromium_headless_shell-'));
    if (folder) chromePath = path.join(browsers, folder, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
  }
  const app = createLimiarServer();
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const url = `http://127.0.0.1:${app.server.address().port}/`;
  let chrome;
  try {
    chrome = await launch({ chromePath, chromeFlags: ['--headless', '--no-sandbox', '--disable-background-networking'], handleSIGINT: false });
    const reports = [];
    for (const formFactor of ['mobile', 'desktop']) {
      const desktop = formFactor === 'desktop';
      const result = await lighthouse(url, { port: chrome.port, logLevel: 'error', output: 'json', onlyCategories: ['performance', 'accessibility', 'best-practices'], formFactor,
        screenEmulation: { mobile: !desktop, width: desktop ? 1440 : 390, height: desktop ? 900 : 844, deviceScaleFactor: desktop ? 1 : 2, disabled: false },
        throttlingMethod: 'simulate', maxWaitForLoad: 22000 }, desktop ? desktopConfig : undefined);
      const { lhr } = result;
      if (lhr.runtimeError) throw new Error(lhr.runtimeError.message);
      const scores = Object.fromEntries(Object.entries(lhr.categories).map(([key, category]) => [key, Math.round(category.score * 100)]));
      const accessibility = lhr.categories.accessibility.auditRefs.filter((ref) => ref.weight && lhr.audits[ref.id].score === 0).map((ref) => [ref.id, lhr.audits[ref.id].details?.items || []]);
      reports.push({ formFactor, lighthouse: lhr.lighthouseVersion, scores, lcp: lhr.audits['largest-contentful-paint'].numericValue, cls: lhr.audits['cumulative-layout-shift'].numericValue,
        totalBlockingTime: lhr.audits['total-blocking-time'].numericValue, accessibility });
      fs.writeFileSync(path.join(project, '.limiar', `lighthouse-${formFactor}.json`), JSON.stringify(lhr, null, 2));
    }
    console.log(JSON.stringify(reports, null, 2));
  } finally {
    try {
      if (process.platform === 'win32' && chrome?.process) chrome.process.kill();
      else await chrome?.kill();
    } finally { await app.close(); }
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
