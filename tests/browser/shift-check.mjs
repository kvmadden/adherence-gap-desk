import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { preview } from 'vite';

let server, browser, base;
before(async () => {
  server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
  base = server.resolvedUrls.local[0];
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  if (server) await new Promise(done => server.httpServer.close(done));
});

for (const [action, choice, button, result] of [
  ['confirm', 'Ask the office to confirm the quantity', 'Record office call attempt', 'Office call attempted'],
  ['monitor', 'Schedule another inbox check', 'Record inbox check', 'Inbox checked'],
]) {
  test('store resumes and records the ' + action + ' follow-up once', async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    context.setDefaultTimeout(5000);
    try {
      const page = await context.newPage();
      await page.goto(base + '#/pharmacy?pickup=M-22666');
      await page.getByRole('radio', { name: /ask for 90/ }).check();
      await page.getByRole('button', { name: 'Log pickup conversation' }).click();
      await page.getByRole('button', { name: 'Log request as sent' }).click();
      await page.getByRole('link', { name: 'Open next shift' }).click();
      await page.getByRole('radio', { name: choice }).check();
      await page.getByRole('button', { name: 'Save handoff' }).click();
      await page.getByRole('heading', { name: 'Handoff saved' }).waitFor();
      const key = await page.evaluate(() => Object.keys(localStorage).find(key => key.startsWith('stars:pickup:')));
      const initial = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
      await page.close();

      const desk = await context.newPage();
      await desk.goto(base + '#/pharmacy');
      await desk.getByRole('link', { name: 'Resume Thomas’s follow-up' }).click();
      const record = desk.getByRole('button', { name: button });
      await record.waitFor();
      await desk.waitForFunction(() => document.activeElement?.id === 'check-result');
      if (action === 'monitor') {
        await desk.evaluate(() => {
          window.restoreWrite = Storage.prototype.setItem;
          Storage.prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
        });
        await record.click();
        await desk.getByRole('alert').waitFor();
        assert.equal(await desk.getByRole('heading', { name: result }).count(), 0);
        assert.deepEqual(await desk.evaluate(key => JSON.parse(localStorage.getItem(key)), key), initial);
        await desk.evaluate(() => { Storage.prototype.setItem = window.restoreWrite; });
      }
      const second = await context.newPage();
      await second.goto(desk.url());
      await second.getByRole('button', { name: button }).waitFor();
      await record.click();
      await desk.getByRole('heading', { name: result }).waitFor();
      await second.getByRole('heading', { name: result }).waitFor();
      await desk.reload();
      await desk.getByRole('heading', { name: result }).waitFor();
      assert.equal(await desk.getByRole('button', { name: button }).count(), 0);
      assert.doesNotMatch(await desk.locator('.shift-receipt dl').innerText(), /Next action/);
      assert.match(await desk.locator('.shift-receipt dl').innerText(), /Original deadline/);
      assert.match(await desk.locator('.shift-check-record').innerText(), action === 'confirm'
        ? /Await a signed prescription/ : /Contact the office before shift change/);
      const { shiftCheck, ...original } = await desk.evaluate(key => JSON.parse(localStorage.getItem(key)), key);
      assert.deepEqual(original, initial);
      assert.equal(shiftCheck.action, action);
      assert.ok(Number.isFinite(Date.parse(shiftCheck.at)));
      await desk.getByRole('link', { name: 'Review Thomas’s claim' }).click();
      const evidence = desk.getByRole('region', { name: 'Evidence for this gap' });
      assert.match(await evidence.innerText(), /0 fee units/);
      await desk.goto(base + '#/pharmacy');
      await desk.getByRole('link', { name: 'Read Thomas’s follow-up' }).waitFor();
      await desk.goto(base + '?pickupRun=independent#/pharmacy');
      await desk.getByRole('link', { name: 'Open Thomas’s pickup' }).waitFor();
      assert.equal(await desk.getByRole('link', { name: /Thomas’s follow-up/ }).count(), 0);
    } finally { await context.close(); }
  });
}
