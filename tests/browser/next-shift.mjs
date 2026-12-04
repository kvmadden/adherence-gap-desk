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
  if (server) await new Promise(done => server.httpServer.close(done));
});

for (const [width, height] of [[1440, 900], [430, 932], [390, 844]]) {
  test(`handoff and payer evidence survive closing the tab at ${width}`, async () => {
    const context = await browser.newContext({ viewport: { width, height } });
    context.setDefaultTimeout(4000);
    try {
      let page = await context.newPage();
      const url = base + '#/pharmacy?pickup=M-22666';
      await page.goto(url);
      await page.getByRole('radio', { name: /ask for 90/ }).check();
      await page.getByRole('button', { name: 'Log pickup conversation' }).click();
      assert.equal(await page.getByRole('link', { name: 'Open next shift' }).count(), 0);
      await page.getByRole('button', { name: 'Log request as sent' }).click();
      await page.getByRole('link', { name: 'Open next shift' }).click();
      await page.getByRole('heading', { name: 'Thomas’s next shift' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Save handoff' }).isDisabled(), true);
      await page.getByRole('radio', { name: 'Ask the office to confirm the quantity' }).check();
      await page.getByRole('button', { name: 'Save handoff' }).click();
      await page.getByRole('heading', { name: 'Handoff saved' }).waitFor();
      const times = await page.locator('.shift-receipt time').getAttribute('datetime');
      await page.close();
      page = await context.newPage();
      await page.goto(url);
      await page.getByRole('link', { name: 'Open next shift' }).click();
      await page.getByRole('heading', { name: 'Handoff saved' }).waitFor();
      assert.equal(await page.locator('.shift-receipt time').getAttribute('datetime'), times);
      assert.match(await page.locator('.shift-receipt').innerText(), /confirm the quantity/i);
      await page.getByRole('link', { name: 'Review Thomas’s claim' }).click();
      const evidence = page.getByRole('region', { name: 'Evidence for this gap' });
      if (width < 500) assert.equal(await evidence.getByRole('heading', { name: 'Thomas Brannigan' }).evaluate(el => el === document.activeElement), true);
      assert.match(await evidence.locator('.ruling').innerText(), /Pending[\s\S]*0 fee units/);
      await evidence.getByText('Inspect the source records', { exact: true }).click();
      assert.match(await evidence.innerText(), /next.shift/i);
      assert.match(await evidence.innerText(), /No later fill/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    } finally { await context.close(); }
  });
}


test('an older tab receipt is retained after closing the tab', async () => {
  const ctx = await browser.newContext();
  try {
    let p = await ctx.newPage();
    const url = base + '#/pharmacy?pickup=M-22666';
    await p.goto(url);
    await p.getByRole('radio', { name: /ask for 90/ }).check();
    await p.getByRole('button', { name: 'Log pickup conversation' }).click();
    await p.getByRole('button', { name: 'Log request as sent' }).click();
    await p.getByRole('heading', { name: 'Prescriber contact logged' }).waitFor();
    const key = await p.evaluate(() => Object.keys(localStorage).find(k => k.startsWith('stars:pickup:v1:')));
    const original = await p.evaluate(k => {
      const record = localStorage.getItem(k);
      sessionStorage.setItem(k, record);
      localStorage.removeItem(k);
      return record;
    }, key);
    await p.reload();
    await p.waitForFunction(k => !!localStorage.getItem(k), key);
    await p.close();
    p = await ctx.newPage();
    await p.goto(url);
    await p.getByRole('heading', { name: 'Prescriber contact logged' }).waitFor();
    assert.equal(await p.evaluate(k => localStorage.getItem(k), key), original);
  } finally { await ctx.close(); }
});

test('a failed save leaves the selected handoff available for retry', async () => {
  const ctx = await browser.newContext();
  try {
    const p = await ctx.newPage();
    await p.goto(base + '#/pharmacy?pickup=M-22666');
    await p.getByRole('radio', { name: /ask for 90/ }).check();
    await p.getByRole('button', { name: 'Log pickup conversation' }).click();
    await p.getByRole('button', { name: 'Log request as sent' }).click();
    await p.getByRole('link', { name: 'Open next shift' }).click();
    const chosen = p.getByRole('radio', { name: 'Schedule another inbox check' });
    await chosen.check();
    await p.evaluate(() => {
      window.restoreWrites = Storage.prototype.setItem;
      Storage.prototype.setItem = () => { throw new DOMException('No space', 'QuotaExceededError'); };
    });
    await p.getByRole('button', { name: 'Save handoff' }).click();
    await p.getByRole('alert').waitFor();
    assert.equal(await chosen.isChecked(), true);
    assert.equal(await p.getByRole('heading', { name: 'Handoff saved' }).count(), 0);
    await p.evaluate(() => { Storage.prototype.setItem = window.restoreWrites; });
    await p.getByRole('button', { name: 'Save handoff' }).click();
    await p.getByRole('heading', { name: 'Handoff saved' }).waitFor();
    assert.match(await p.locator('.shift-receipt').innerText(), /afternoon inbox check/i);
  } finally { await ctx.close(); }
});

async function recordChoice(p, pattern) {
  await p.getByRole('radio', { name: pattern }).check();
  await p.getByRole('button', { name: 'Log pickup conversation' }).click();
  await p.getByRole('heading', { name: 'Pickup conversation logged' }).waitFor();
}

test('separate pickup and showcase visits preserve the original signed choice', async () => {
  const ctx = await browser.newContext();
  ctx.setDefaultTimeout(4000);
  try {
    const p = await ctx.newPage();
    const original = base + '#/pharmacy?pickup=M-22666';
    await p.goto(original);
    await recordChoice(p, /keep 30 days/i);
    for (const mode of ['separate', 'showcase']) {
      if (mode === 'separate') {
        await p.getByText('Try another answer', { exact: true }).click();
        await p.getByRole('button', { name: 'Start a separate pickup' }).click();
      } else await p.goto(base + '?showcase=1');
      await recordChoice(p, /ask for 90/);
      await p.getByRole('button', { name: 'Log request as sent' }).click();
      await p.getByRole('link', { name: 'Open next shift' }).click();
      await p.getByRole('radio', { name: 'Ask the office to confirm the quantity' }).check();
      await p.getByRole('button', { name: 'Save handoff' }).click();
      await p.getByRole('heading', { name: 'Handoff saved' }).waitFor();
      await p.getByRole('link', { name: 'Review Thomas’s claim' }).click();
      await p.getByText('Inspect the source records', { exact: true }).click();
      assert.match(await p.locator('.review-evidence').innerText(), /Next-shift handoff/);
      await p.goto(original);
      await p.getByRole('heading', { name: 'Pickup conversation logged' }).waitFor();
      assert.match(await p.locator('.pickup-handoff').innerText(), /Prefers to keep 30 days/);
      assert.equal(await p.getByRole('link', { name: 'Open next shift' }).count(), 0);
    }
  } finally { await ctx.close(); }
});

test('older visits retain later faxes and distinct signed choices when migrated', async () => {
  const ctx = await browser.newContext();
  ctx.setDefaultTimeout(4000);
  try {
    const p = await ctx.newPage();
    const original = base + '#/pharmacy?pickup=M-22666';
    await p.goto(original);
    await recordChoice(p, /ask for 90/);
    await p.getByRole('button', { name: 'Log request as sent' }).click();
    await p.getByRole('link', { name: 'Open next shift' }).waitFor();
    const key = await p.evaluate(() => Object.keys(localStorage).find(k => k.startsWith('stars:pickup:v1:')));
    const originalRecord = await p.evaluate(k => {
      const all = JSON.parse(localStorage.getItem(k));
      const { fax, ...partial } = all;
      localStorage.setItem(k, JSON.stringify(partial));
      sessionStorage.setItem(k, JSON.stringify(all));
      return all;
    }, key);
    await p.reload();
    await p.getByRole('heading', { name: 'Prescriber contact logged' }).waitFor();
    assert.deepEqual(await p.evaluate(k => JSON.parse(localStorage.getItem(k)), key), originalRecord);
    await p.evaluate(k => {
      const other = JSON.parse(sessionStorage.getItem(k));
      delete other.fax;
      other.conversation = { ...other.conversation, days: 30, choice: 'keep' };
      sessionStorage.setItem(k, JSON.stringify(other));
    }, key);
    await p.reload();
    await p.getByRole('heading', { name: 'Pickup conversation logged' }).waitFor();
    const recovered = p.url();
    assert.notEqual(recovered, original);
    assert.match(await p.locator('.pickup-handoff').innerText(), /Prefers to keep 30 days/);
    await p.close();
    const reopened = await ctx.newPage();
    await reopened.goto(recovered);
    await reopened.getByRole('heading', { name: 'Pickup conversation logged' }).waitFor();
    assert.match(await reopened.locator('.pickup-handoff').innerText(), /Prefers to keep 30 days/);
    await reopened.goto(original);
    await reopened.getByRole('heading', { name: 'Prescriber contact logged' }).waitFor();
  } finally { await ctx.close(); }
});
