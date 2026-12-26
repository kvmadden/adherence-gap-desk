import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { preview } from 'vite';

let browser, server, base;

before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
  base = server.resolvedUrls.local[0];
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (server) await new Promise((done) => server.httpServer.close(done));
});

const ROUTES = ['#/plan', '#/list', '#/safety', '#/formulary', '#/pharmacy'];

test('header brand and views stay within a 320px phone viewport without horizontal overflow', async () => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  context.setDefaultTimeout(5000);
  try {
    const page = await context.newPage();
    for (const hash of ROUTES) {
      await page.goto(base + hash, { waitUntil: 'networkidle' });
      await page.locator('header.top a.brand').waitFor();
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const brand = document.querySelector('header.top a.brand');
        const sub = document.querySelector('header.top .brandsub');
        return {
          clientWidth: doc.clientWidth,
          scrollWidth: doc.scrollWidth,
          brandRight: brand ? brand.getBoundingClientRect().right : 0,
          subRight: sub ? sub.getBoundingClientRect().right : 0,
        };
      });
      assert.equal(
        metrics.scrollWidth,
        metrics.clientWidth,
        `${hash} overflowed 320px viewport (scrollWidth ${metrics.scrollWidth} vs clientWidth ${metrics.clientWidth})`,
      );
      assert.ok(
        metrics.brandRight <= metrics.clientWidth + 0.5,
        `${hash} .brand extends past 320px viewport (right=${metrics.brandRight})`,
      );
      assert.ok(
        metrics.subRight <= metrics.clientWidth + 0.5,
        `${hash} .brandsub extends past 320px viewport (right=${metrics.subRight})`,
      );
    }
  } finally {
    await context.close();
  }
});
