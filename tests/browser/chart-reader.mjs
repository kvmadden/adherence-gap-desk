import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { preview } from 'vite';

let browser, server, page, base;

before(async () => {
  base = process.env.STARS_READER_URL;
  if (!base) {
    server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } });
    base = server.resolvedUrls.local[0];
  }
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.setDefaultTimeout(5000);
});

// The what-if starts collapsed. Hash navigation can keep it open between tests, so open it only when closed.
async function openWhatIf() {
  const what = page.locator('details.cut-scenario');
  if (!(await what.evaluate(el => el.open))) await what.locator('summary').click();
}

after(async () => {
  await browser?.close();
  if (server) await new Promise(resolve => server.httpServer.close(resolve));
});

test('every scenario and measure mark has a keyboard equivalent, including the two score dots', async () => {
  await page.goto(base + '#/plan');
  await page.locator('.a-cut').waitFor();
  assert.equal(await page.locator('h1').first().evaluate(el => getComputedStyle(el).cursor), 'default');
  assert.equal(await page.locator('.chart-marks [data-mark]').first().evaluate(el => getComputedStyle(el).cursor), 'help');
  await openWhatIf();
  await page.getByRole('button', { name: 'Reach the next cut' }).click();
  const charts = page.locator('.chart-values');
  assert.equal(await charts.count(), 7);
  for (const chart of await charts.all()) {
    const keys = await chart.locator('[data-mark]').evaluateAll(els => els.map(el => el.dataset.mark));
    const options = await chart.locator('option').evaluateAll(els => els.map(el => el.value).filter(Boolean));
    assert.deepEqual(new Set(keys), new Set(options));
    assert(keys.length >= 20);
  }
  const picker = charts.first().getByRole('combobox');
  await picker.focus();
  await picker.press('s'); // Native select typeahead for Scenario.
  const tip = page.getByRole('tooltip');
  await tip.waitFor();
  assert.match(await tip.innerText(), /Scenario/);
  assert.equal(await picker.getAttribute('aria-describedby'), await tip.getAttribute('id'));
  await picker.press('Escape');
  await tip.waitFor({ state: 'hidden' });
});

test('a mobile member sheet contains focus and dismisses its chart before returning to the selected row', async () => {
  await page.goto(base + '#/list');
  const row = page.locator('button.row').first();
  await row.tap();
  const sheet = page.getByRole('dialog');
  await sheet.waitFor();
  assert.equal(await sheet.evaluate(el => el.matches(':modal') && el.contains(document.activeElement)), true);
  const picker = sheet.getByRole('combobox').first();
  await picker.scrollIntoViewIfNeeded();
  await picker.focus();
  await picker.press('ArrowDown');
  await sheet.getByRole('tooltip').waitFor();
  await picker.press('Escape');
  await sheet.getByRole('tooltip').waitFor({ state: 'hidden' });
  assert(await sheet.isVisible());
  await picker.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  assert.equal(await row.evaluate(el => document.activeElement === el), true);
});

test('the shared header identifies the fictional plan and no plan or store metadata across routes', async () => {
  const data = await (await fetch(new URL('data/desk.json', base))).json();
  assert.equal(/(?:store|pharmacy)[\s#:-]*\d{2,}/i.test(JSON.stringify(data)), false, 'Numeric store label in public data');
  const header = page.locator('header.top');
  const about = header.getByRole('button', { name: 'What is Adherence Desk?', exact: true });
  for (const route of ['plan', 'list', 'safety', 'formulary', 'pharmacy', 'pharmacy?section=pilot', 'pilot', 'proof']) {
    await page.goto(base + '#/' + route);
    await header.waitFor();
    assert.deepEqual(await header.locator(':scope > *').evaluateAll(els => els.map(el => el.tagName)), ['A', 'NAV', 'BUTTON']);
    assert.equal(await about.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(await about.getAttribute('aria-expanded'), 'false');
    assert.equal(await header.locator('.brandsub').isVisible(), true);
    assert.equal(await header.locator('.brandsub').innerText(), 'Fictional plan');
    assert.doesNotMatch(await header.innerText(), /as of|Harbor Senior|Sunrise|2026/);
  }
  for (const width of [1440, 861, 430, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => document.fonts.ready);
    const brand = await header.locator('.brand').boundingBox();
    const pill = await about.boundingBox();
    assert(pill.y >= brand.y && pill.y + pill.height <= brand.y + brand.height, `About must share the brand row at ${width}px`);
    assert(pill.x >= brand.x + brand.width && pill.x + pill.width <= width, `About must fit beside the brand at ${width}px`);
    assert(pill.width >= 44 && pill.height >= 44, `About target at ${width}px`);
  }
  await about.tap();
  const drawer = page.getByRole('dialog', { name: 'Adherence Desk', exact: true });
  await drawer.waitFor();
  assert.equal(await about.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'hidden' });
  assert.equal(await about.getAttribute('aria-expanded'), 'false');
  assert(await about.evaluate(el => el === document.activeElement));
});

test('edge bars expose concise counts and keep the histogram clear at 320 pixels', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(base + '#/plan');
  const plot = page.locator('.a-cut');
  assert.match(await plot.getAttribute('aria-label'), /CMS 2027 scores for 561 contracts rated as Medicare Advantage drug plans and scored on this measure.*synthetic plan projects 89.7% by December 31/i);
  const bar = plot.locator('[data-mark="bar-96"]');
  await bar.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await bar.hover();
  const tip = page.getByRole('tooltip');
  assert.equal(await tip.innerText(), '96% score\n8 of 561 contracts in the 2027 CMS ratings.');
  const bubble = await tip.boundingBox();
  const chart = await plot.boundingBox();
  assert(bubble.x >= 0 && bubble.x + bubble.width <= 320);
  assert(bubble.y + bubble.height <= chart.y + 1 || bubble.y >= chart.y + chart.height - 1);
});

test('coverage names give drug and days, and each fax describes each category once', async () => {
  await page.goto(base + '#/list');
  await page.locator('button.row').first().tap();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('img', { name: /glipizide supply through Sep 30. 180 covered days. Refill by Oct 1/i }).waitFor();
  await dialog.getByRole('button', { name: 'Back to list' }).click();
  await page.goto(base + '#/safety');
  const fax = page.getByRole('button', { name: 'Open safety fax for Dr. Gwen Alvarez, 6 patients' });
  await fax.waitFor();
  const labels = await fax.locator('.safety-issues > span').allTextContents();
  assert.equal(labels.length, 3);
  assert.deepEqual(labels.map(s => Number(s.split(' ')[0])).sort(), [1, 2, 3]);
  assert(labels.some(s => s.includes('Opioid and benzodiazepine overlap')));
  assert.equal(await fax.getAttribute('aria-describedby'), await fax.locator('.safety-issues').getAttribute('id'));
});

test('the enlarged scenario label clears all axis ticks', async () => {
  await page.setViewportSize({ width: 720, height: 450 });
  await page.goto(base + '#/plan');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await openWhatIf();
  await page.getByRole('button', { name: 'Reach the next cut' }).click();
  const clear = await page.locator('.a-cut').evaluate(svg => {
    const label = svg.querySelector('.me text').getBoundingClientRect();
    return [...svg.querySelectorAll('.tickl')].every(t => t.getBoundingClientRect().bottom <= label.top);
  });
  assert(clear);
});

test('reverse Tab reveals the picker below the sticky masthead on a narrow phone and in landscape', async () => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.goto(base + '#/plan');
    await page.reload();
    await openWhatIf();
    const next = page.getByRole('button', { name: 'Reach the next cut' });
    await next.tap();
    await next.focus();
    for (let step = 0; step < 4; step++) await page.keyboard.press('Shift+Tab'); // Baseline, slider, what-if summary, picker.
    const picker = page.getByRole('combobox', { name: 'Inspect diabetes scenario chart values' });
    await page.waitForFunction(() => {
      const el = document.activeElement;
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return el.matches('.chart-values select') && r.top >= document.querySelector('.top').getBoundingClientRect().bottom
        && r.bottom <= innerHeight && el.contains(hit);
    }, null, { timeout: 2000 });
    const tip = page.getByRole('tooltip');
    await tip.waitFor();
    assert.equal(await picker.getAttribute('aria-describedby'), await tip.getAttribute('id'));
    await picker.press('Escape');
    await tip.waitFor({ state: 'hidden' });
  }
});

test('chart keys describe the plotted marks and footer links reach the correct pilot', async () => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(base + '#/plan');
  const legend = page.getByRole('list', { name: 'Score chart key' });
  await legend.waitFor();
  await openWhatIf();
  await page.getByRole('button', { name: 'Baseline' }).click();
  assert.equal(await legend.locator('li').count(), 2);
  await page.getByRole('button', { name: 'Reach the next cut' }).click();
  assert.equal(await legend.locator('li').count(), 3);
  assert.match(await legend.innerText(), /Scenario score/);
  const source = page.locator('.chart-scale a');
  const sourceBox = await source.boundingBox();
  assert(sourceBox.height >= 44, `Chart source touch target is ${sourceBox.height}px high`);
  const foot = page.getByRole('contentinfo');
  assert.equal(await foot.getByRole('link', { name: 'CMS 2027 Star Ratings tables' }).getAttribute('href'), await source.getAttribute('href'));
  const pilot = foot.getByRole('link', { name: 'See the pilot design' });
  await pilot.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Recorded at the call' }).waitFor();

  await page.getByRole('navigation').getByRole('link', { name: 'Store' }).click();
  const groups = page.getByRole('list', { name: 'Members by next pharmacy contact' });
  await groups.waitFor();
  assert.equal(await groups.locator('li').count(), 4);
  for (const row of await groups.locator('li').all()) {
    const mark = await row.locator('i').boundingBox();
    assert.equal(mark.height, mark.width);
  }
  await foot.getByRole('link', { name: 'Pharmacy encounter pilot' }).tap();
  assert.equal(new URL(page.url()).hash, '#/pharmacy?section=pilot');
  await page.getByRole('heading', { name: 'Pharmacy encounter pilot' }).waitFor();
});

test('no recent fill squares match their hollow key and mail-order squares stay filled', async () => {
  await page.goto(base + '#/pharmacy');
  const key = page.getByRole('list', { name: 'Members by next pharmacy contact' });
  await key.waitFor();
  const surface = await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor);
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const chart = page.locator('.a-units:visible');
    for (const group of ['none', 'mail']) {
      const swatch = await key.locator(`[data-group="${group}"]`).evaluate(el => {
        const style = getComputedStyle(el);
        return { fill: style.backgroundColor, stroke: style.borderTopColor };
      });
      const marks = await chart.locator(`rect[data-mark="${group}"]`).evaluateAll(rects =>
        rects.map(rect => ({ fill: getComputedStyle(rect).fill, stroke: getComputedStyle(rect).stroke }))
      );
      const hollow = group === 'none';
      assert.equal(marks.length, hollow ? 21 : 57);
      if (hollow) {
        assert.equal(marks[0].fill, surface, 'The hollow square must show the page color');
        assert.notEqual(swatch.stroke, surface);
      } else {
        assert.notEqual(swatch.fill, surface);
      }
      for (const mark of marks) {
        assert.equal(mark.fill, swatch.fill);
        assert.equal(mark.stroke, hollow ? swatch.stroke : 'none');
      }
    }
  }
});

test('both plan entries lead to the pickup questions and their separate claims checks', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['', '#/plan']) {
    await page.goto(base + route);
    const opening = page.locator('.a-open.plan');
    assert.match(await opening.getByRole('heading', { level: 1 }).innerText(), /13 more members.*diabetes adherence.*4 stars/i);
    assert.match(await opening.locator('.a-stand').innerText(), /eligible members.*refills cover at least 80%.*December 31/i);
    assert.match(await opening.locator('.a-why').innerText(), /fee requires enrollment, a signed service and a qualifying settled fill.*usual outreach/);
    assert.match(await opening.locator('.market-fact').innerText(), /385 of 567\s+contracts CMS rated as Medicare Advantage drug plans and scored on at least one refill measure/);
    await opening.getByRole('link', { name: 'Open Thomas’s pickup' }).click();
    await page.getByRole('heading', { name: 'Thomas Brannigan’s pickup' }).waitFor();
  }
  await page.goto(base + '#/pharmacy');
  await page.getByRole('button', { name: /^Oct 2:/ }).tap();
  const pickup = page.locator('.a-pickups tr').filter({ hasText: 'Picking up glimepiride' }).first();
  const prompts = pickup.locator('td p');
  assert.match(await prompts.nth(0).innerText(), /Diabetes adherence.*30 or 90 days.*if wanted/s);
  assert.match(await prompts.nth(1).innerText(), /Statin use in diabetes.*member wants their prescriber to review/s);
  await page.locator('.a-actions').getByRole('link', { name: 'Pharmacy encounter pilot' }).tap();
  const pilot = page.locator('.a-deal');
  await pilot.getByRole('heading', { name: 'Proposed payment terms' }).waitFor();
  assert.match(await pilot.innerText(), /would pay for a gap closure only after later claims confirm it/);
  assert.match(await pilot.innerText(), /next fill date and days supplied/);
  assert.match(await pilot.innerText(), /separately for a statin fill/);
});

test('Plan and Pharmacy keep distinct tab titles and a shared, app-level preview', async () => {
  await page.goto(base + '#/plan');
  await page.locator('.market-fact').waitFor();
  assert.equal(await page.title(), 'Adherence Gap Check · Plan');
  const desk = 'https://kvmadden.com/adherence/desk/';
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), desk);
  assert.equal(await page.locator('meta[property="og:url"]').getAttribute('content'), desk);
  const share = await page.locator('meta[property="og:image"]').getAttribute('content');
  assert.equal(share, desk + 'share.png');
  const robots = page.locator('meta[name="robots"]');
  if (new URL(base).pathname === new URL(desk).pathname) {
    assert.equal(await robots.count(), 0);
  } else {
    assert.equal(await robots.getAttribute('content'), 'noindex, follow');
  }
  const image = await page.request.get(new URL('share.png', base).href);
  assert.equal(image.status(), 200);
  assert.match(image.headers()['content-type'], /image\/png/);
  await page.locator('.tabs a[href="#/pharmacy"]').click();
  await page.locator('#pharmacy-overview-title').waitFor();
  assert.equal(await page.title(), 'Adherence Gap Check · Pharmacy');
  await page.locator('.a-actions a[href="#/pharmacy?section=pilot"]').click();
  await page.waitForFunction(() => document.title === 'Adherence Gap Check · Pickup pilot');
  await page.goBack();
  await page.waitForFunction(() => document.title === 'Adherence Gap Check · Pharmacy');
});

test('section navigation keeps the masthead and headings on the same grid', async () => {
  for (const [width, gutter] of [[1440, 92], [390, 16]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(base + '#/plan');
    await page.evaluate(() => document.fonts.ready);
    const nav = page.getByRole('navigation', { name: 'Sections' });
    const navX = (await nav.boundingBox()).x;
    for (const route of ['plan', 'list', 'safety', 'formulary', 'pharmacy']) {
      await nav.locator(`a[href="#/${route}"]`).click();
      await page.waitForSelector(`.tabs a[href="#/${route}"][aria-current="page"]`);
      const [brand, tabs, heading] = await Promise.all([
        page.locator('.brand').boundingBox(), nav.boundingBox(), page.locator('main h1').boundingBox(),
      ]);
      assert.deepEqual([brand.x, tabs.x, heading.x], [gutter, navX, gutter], `${width}px ${route}`);
    }
  }
});

test('the first pickup link opens the scheduled patient and lets him choose before any confirmation', async () => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  const entry = page.getByRole('link', { name: 'Open Thomas’s pickup', exact: true });
  await entry.waitFor();
  const box = await entry.boundingBox();
  assert(box.y >= 0 && box.y + box.height <= 844 && box.height >= 44);
  const hash = '#/pharmacy?pickup=M-22666';
  assert.equal(await entry.getAttribute('href'), hash);
  await entry.focus();
  await page.keyboard.press('Enter');
  const heading = page.getByRole('heading', { name: 'Thomas Brannigan’s pickup' });
  await heading.waitFor();
  assert.equal(new URL(page.url()).hash, hash);
  assert(await heading.evaluate(el => document.activeElement === el));
  const encounter = page.locator('.pickup-encounter');
  assert.match(await encounter.innerText(), /Oct 2/);
  assert.match(await encounter.innerText(), /glimepiride/i);
  const choices = encounter.getByRole('radio');
  assert.equal(await choices.count(), 4);
  assert.equal(await encounter.locator(':checked').count(), 0);
  await choices.nth(1).check();
  assert.match(await encounter.getByRole('status').innerText(), /request a 90-day prescription/i);
  await choices.nth(2).check();
  assert.match(await encounter.getByRole('status').innerText(), /auto-refill on his current 30-day schedule/i);
  await choices.nth(3).check();
  assert.match(await encounter.getByRole('status').innerText(), /mail order.*90-day prescription/i);
  await choices.first().check();
  assert.match(await encounter.getByRole('status').innerText(), /keep.*30-day/i);
  assert.match(await encounter.locator('header').innerText(), /due for glimepiride today.*earlier fills left days without supply/is);
  assert.doesNotMatch(await encounter.innerText(), /overdue|statin use in diabetes/i);
  const record = encounter.locator('details.pickup-record');
  await record.locator('summary').click();
  await encounter.locator('details.pickup-payment summary').click();
  assert.match(await record.innerText(), /Sep 2.*30 days/);
  assert.match(await record.innerText(), /209 covered days/);
  assert.match(await record.innerText(), /if.*wants.*prescriber.*review.*statin/i);
  const originalRecord = await record.innerText();
  const payment = await encounter.locator('.pickup-payment').innerText();
  await choices.last().check();
  assert.equal(await record.innerText(), originalRecord);
  assert.equal(await encounter.locator('.pickup-payment').innerText(), payment);
  assert.doesNotMatch(await encounter.getByRole('status').innerText(), /gap closed|earned|dispensed|approved|prescription sent/i);
  assert.match(await encounter.innerText(), /signed pickup service and a qualifying settled fill[\s\S]*fill date and days supplied/i);
  assert.match(await encounter.innerText(), /80%.*treatment days/i);
  assert.match(await encounter.innerText(), /overall rating determines bonus eligibility.*single refill earns no quality bonus/i);
  await page.goBack();
  await entry.waitFor();
  await page.goForward();
  await heading.waitFor();
  await page.reload();
  await heading.waitFor();
  assert.equal(await encounter.locator(':checked').count(), 0);
  await page.locator('.tabs a[href="#/pharmacy"]').click();
  await page.locator('#pharmacy-overview-title').waitFor();
  const firstDay = page.locator('.c-cell[aria-pressed="true"]');
  assert.match(await firstDay.getAttribute('aria-label'), /^Oct 1:/);
  await page.getByRole('button', { name: /^Oct 2:/ }).click();
  await page.getByRole('row', { name: /Thomas Brannigan/ }).getByRole('link').click();
  await heading.waitFor();
  await page.goto(base + '#/pharmacy?pickup=unknown');
  await page.locator('#pharmacy-overview-title').waitFor();
  assert.equal(await heading.count(), 0);
});

for (const days of [30, 90]) {
  test(`the ${days}-day choice produces one attested pickup log with an open follow-up`, async () => {
    const visit = await browser.newPage({ viewport: { width: days === 90 ? 390 : 1440, height: 900 } });
    visit.setDefaultTimeout(4000);
    try {
      const url = base + '#/pharmacy?pickup=M-22666';
      await visit.goto(url);
      const options = visit.getByRole('radio');
      const log = visit.getByRole('button', { name: 'Log pickup conversation' });
      const sent = visit.getByRole('button', { name: 'Log request as sent' });
      const receipt = visit.getByRole('region', { name: 'Pickup conversation logged' });
      assert.equal(await log.count(), 0);
      await options.nth(days === 30 ? 0 : 1).check();
      await log.waitFor();
      assert.equal(await sent.count(), 0);
      await visit.reload();
      await options.first().waitFor();
      assert.equal(await receipt.count(), 0, 'Selecting an answer cannot log a service');
      await options.nth(days === 30 ? 0 : 1).check();
      if (days === 30) await visit.getByRole('checkbox', { name: /monthly trips/i }).check();
      await log.focus();
      await log.press('Enter');
      await receipt.waitFor();
      assert.equal(await log.count(), 0);
      assert.match(await receipt.innerText(), /M-22666/);
      assert.match(await receipt.innerText(), /discussed.*30.*90.*glimepiride/i);
      assert.match(await receipt.innerText(), /Fictional visit on Oct 2, 2026/);
      assert.match(await receipt.locator('.entry-credit').first().innerText(), /Pickup pharmacist.*DEMO-RPH-01.*Entered/is);
      const savedAt = await receipt.locator('time').first().getAttribute('datetime');
      assert(Number.isFinite(Date.parse(savedAt)));
      assert.match(await receipt.innerText(), days === 30 ? /Thomas said monthly trips were hard/i : /Barrier.*Not stated/is);
      assert.match(await receipt.innerText(), /end of this shift/);
      assert.match(await receipt.innerText(), /no matching later fill/i);
      if (days === 90) {
        assert.match(await receipt.innerText(), /no prescriber contact logged/i);
        await sent.focus();
        await sent.press('Enter');
        await receipt.getByRole('heading', { name: 'Prescriber contact logged' }).waitFor();
        assert.equal(await sent.count(), 0);
        assert.match(await receipt.innerText(), /fax.*Dr. Joseph Salgado.*90-day glimepiride/is);
        assert.match(await receipt.innerText(), /next.shift pharmacist.*start of the next shift/i);
      } else {
        assert.equal(await sent.count(), 0);
        assert.match(await receipt.innerText(), /dispensing record/);
      }
      const saved = await receipt.innerText();
      await visit.locator('.tabs a[href="#/pharmacy"]').click();
      await visit.locator('#pharmacy-overview-title').waitFor();
      await visit.goBack();
      await receipt.waitFor();
      assert.equal(await receipt.innerText(), saved);
      await visit.reload();
      await receipt.waitFor();
      assert.equal(await receipt.innerText(), saved);
      const credits = receipt.locator('.entry-credit').filter({ has: visit.locator('time') });
      assert.equal(await credits.count(), days === 30 ? 1 : 2);
      for (const credit of await credits.all()) assert.match(await credit.innerText(), /DEMO-RPH-01/);
      assert.equal(await visit.getByRole('radio').count(), 0);
      const history = visit.locator('.pickup-record');
      await history.locator('summary').click();
      assert.match(await history.innerText(), /209 covered days/);
      await visit.locator('details.pickup-payment summary').click();
      await visit.getByRole('link', { name: 'Read the pickup pilot terms' }).click();
      const pilot = visit.locator('.a-deal');
      assert.match(await pilot.innerText(), /same enrolled member.*medicine.*measure/is);
      assert.match(await pilot.innerText(), /settled.*reversed/is);
      assert.match(await pilot.innerText(), /once per agreed gap/i);
    } finally {
      await visit.close();
    }
  });
}

test('plan invoice links reconcile Thomas’s same-tab work and independent sample fee lines', async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p.setDefaultTimeout(4000);
  try {
    const route = '#/plan?section=verification';
    await p.goto(base);
    const link = p.getByRole('link', { name: 'See the plan’s payment review' });
    assert.equal(await link.getAttribute('href'), route);
    await link.tap();
    const title = p.getByRole('heading', { name: 'Pickup payment review', exact: true });
    await title.waitFor();
    const inspect = name => p.getByRole('link', { name: new RegExp('Inspect ' + name) });
    const evidence = p.getByRole('region', { name: 'Evidence for this gap' });
    await inspect('Thomas').tap();
    await evidence.getByRole('heading', { name: 'Thomas Brannigan' }).waitFor();
    const rules = evidence.getByRole('list', { name: 'Fee requirements' });
    assert.match(await rules.innerText(), /Enrollment unconfirmed/i);
    assert.match(await rules.innerText(), /No later fill matches this gap/i);
    assert.match(await rules.innerText(), /No conversation logged in this browser/i);
    assert.equal(await evidence.locator('details').getAttribute('open'), null);
    await inspect('Avery').tap();
    await evidence.getByRole('heading', { name: 'Avery Lane' }).waitFor();
    assert.match(await evidence.innerText(), /DEMO-RPH-02/);
    await evidence.getByText('Inspect the source records', { exact: true }).tap();
    assert.match(await evidence.innerText(), /DEMO-CLM-41/);
    assert.match(await evidence.innerText(), /Oct 4.*30 days/is);
    assert.match(await evidence.innerText(), /repeat.*zero additional units/is);
    // The outcome marker describes the matched fill independently of the fee decision.
    const marker = name => p.getByRole('row').filter({ has: inspect(name) }).locator('.outcome-mark').getAttribute('class');
    assert.equal(await marker('Avery'), await marker('Casey'));
    assert.notEqual(await marker('Avery'), await marker('Morgan'));
    const avery = evidence.getByRole('heading', { name: 'Avery Lane' });
    await evidence.getByRole('button', { name: 'Back to invoice lines' }).tap();
    assert(await inspect('Avery').evaluate(el => el === document.activeElement));
    await inspect('Avery').tap();
    assert(await avery.evaluate(el => el === document.activeElement && el.getBoundingClientRect().top >= document.querySelector('.top').getBoundingClientRect().bottom));
    await inspect('Casey').tap();
    await evidence.getByRole('heading', { name: 'Casey Reed' }).waitFor();
    assert.match(await evidence.locator('.ruling').innerText(), /Held[\s\S]*0 fee units/);
    assert.match(await rules.innerText(), /Settled · Oct 7/);
    assert.match(await evidence.innerText(), /attributable pickup entry is still missing/);
    await inspect('Morgan').tap();
    await evidence.getByRole('heading', { name: 'Morgan Vale' }).waitFor();
    assert.match(await evidence.innerText(), /reversed before billing/i);
    const rate = p.getByRole('textbox', { name: 'Illustrative fee per gap' });
    assert.equal(await rate.inputValue(), '');
    await rate.fill('24.25');
    assert.match(await p.locator('.invoice-total').innerText(), /1 × \$24\.25 = \$24\.25/);
    await p.reload();
    assert.match(await evidence.innerText(), /Morgan Vale/);
    await p.goto(base + '#/pharmacy?pickup=M-22666');
    await p.getByRole('radio').last().check();
    await p.getByRole('button', { name: 'Log pickup conversation' }).tap();
    await p.getByRole('button', { name: 'Log request as sent' }).tap();
    await p.locator('details.pickup-payment summary').tap();
    await link.tap();
    assert.match(await evidence.innerText(), /Thomas Brannigan/);
    assert.match(await evidence.innerText(), /DEMO-RPH-01/);
    await evidence.getByText('Inspect the source records', { exact: true }).tap();
    assert.match(await evidence.innerText(), /Dr. Joseph Salgado/);
    assert.match(await evidence.innerText(), /No later fill/);
    assert.equal(await evidence.getByRole('heading', { name: 'Pending' }).count(), 1);
    await p.goBack();
    await p.getByRole('region', { name: 'Pickup conversation logged' }).waitFor();
  } finally { await p.close(); }
});

test('the showcase is Thomas’s pickup question with four answers and one plan-pays line, with no scroll', async () => {
  for (const [width, height] of [[1600, 1000], [1440, 900], [390, 844]]) {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: width < 500 });
    try {
      await p.goto(base + '?showcase=1');
      await p.waitForFunction(() => document.documentElement.dataset.showcaseReady === '1', null, { timeout: 8000 });
      assert.match(await p.getByRole('heading', { level: 1 }).innerText(), /Thomas Brannigan’s pickup/);
      assert.equal(await p.getByRole('radio').count(), 4);
      assert.equal(await p.locator(':checked').count(), 0);
      assert.equal(await p.locator('.pickup-pays').innerText(), 'The pilot would pay once for a signed pickup service and a qualifying settled fill for an enrolled member.');
      assert.equal(await p.locator('details[open]').count(), 0);
      const size = await p.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth }));
      assert.deepEqual(size, { h: height, w: width }, `${width}x${height} must not scroll`);
    } finally { await p.close(); }
  }
});

test('Thomas’s pickup page fits without scrolling and keeps payment detail and the record on demand', async () => {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const p = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500 });
    try {
      await p.goto(base + '#/pharmacy?pickup=M-22666');
      await p.getByRole('heading', { name: 'Thomas Brannigan’s pickup' }).waitFor();
      await p.evaluate(() => document.fonts.ready);
      assert.equal(await p.getByRole('radio').count(), 4);
      assert.equal(await p.locator('details.pickup-payment[open], details.pickup-record[open]').count(), 0);
      const size = await p.evaluate(() => ({ h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth }));
      assert.deepEqual(size, { h: height, w: width }, `${width}x${height} must not scroll`);
    } finally { await p.close(); }
  }
});

test('a recorded plan call survives reopening and an unfinished call stays with its member', async () => {
  const desk = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await desk.goto(base + '#/list');
    const members = desk.locator('button.row');
    await members.first().click();
    await desk.getByRole('button', { name: 'Log call outcome' }).click();
    await desk.getByRole('button', { name: 'Reached, fix agreed' }).click();
    await members.nth(1).click();
    assert.equal(await desk.getByRole('group', { name: 'Barrier found on the call' }).count(), 0);
    await desk.getByRole('button', { name: 'Log call outcome' }).click();
    await desk.getByRole('button', { name: 'Left a message' }).click();
    await desk.locator('.logged').waitFor();
    await desk.reload();
    await members.nth(1).click();
    assert.match(await desk.locator('.logged').innerText(), /Left a message/);
    await members.first().click();
    assert.equal(await desk.locator('.logged').count(), 0);
  } finally { await desk.close(); }
});

test('phone selections open the fax and January change and return to their source row', async () => {
  const desk = await browser.newPage({ viewport: { width: 390, height: 844 } });
  try {
    for (const [route, back] of [['safety', 'Back to prescribers'], ['formulary', 'Back to changes']]) {
      await desk.goto(base + '#/' + route);
      const selected = desk.locator('button.row').nth(1);
      await selected.click();
      const button = desk.getByRole('button', { name: back });
      await button.waitFor({ timeout: 3000 });
      // The button exists before the next frame focuses and scrolls the selected detail.
      await desk.locator('.split .detail:focus').waitFor({ timeout: 3000 });
      const box = await button.boundingBox();
      const header = await desk.locator('header.top').boundingBox();
      assert(box.y >= header.y + header.height && box.y + box.height < 844);
      await button.click();
      assert(await selected.evaluate(el => el === document.activeElement));
    }
    await desk.goto(base + '#/safety');
    await desk.locator('button.row').nth(1).click();
    await desk.getByRole('button', { name: 'Add to fax queue' }).click();
    await desk.getByRole('button', { name: 'In the fax queue' }).waitFor();
    await desk.reload();
    assert.doesNotMatch(await desk.locator('button.row').first().getAttribute('aria-label'), /queued/);
    assert.match(await desk.locator('button.row').nth(1).getAttribute('aria-label'), /queued/);
  } finally { await desk.close(); }
});

test('a stale plan-call tab reopens the first recorded outcome', async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const first = await context.newPage();
    const stale = await context.newPage();
    for (const desk of [first, stale]) {
      await desk.goto(base + '#/list?member=M-22666');
      await desk.getByRole('heading', { name: 'Thomas Brannigan' }).waitFor();
      await desk.getByRole('button', { name: 'Log call outcome' }).click();
    }
    await first.getByRole('button', { name: 'Left a message' }).click();
    await first.locator('.logged').waitFor();
    await stale.getByRole('button', { name: 'Wrong number' }).click();
    assert.match(await stale.locator('.logged').innerText(), /Left a message/);
    await first.reload();
    assert.match(await first.locator('.logged').innerText(), /Left a message/);
  } finally { await context.close(); }
});
