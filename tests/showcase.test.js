// The showcase (?showcase=1) renders Thomas's fictional pickup with the plan-pays line, from the real desk data.
import { beforeAll, describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { featuredPickup, PickupEncounter } from '../src/ui/FeaturedPickup.jsx';
import { isShowcase } from '../src/ui/showcase.js';

const root = new URL('..', import.meta.url).pathname;
let data;

beforeAll(() => {
  const file = `${root}public/data/desk.json`;
  if (!existsSync(file)) execFileSync('node', ['scripts/build-data.mjs'], { cwd: root });
  data = JSON.parse(readFileSync(file, 'utf8'));
});

function render(showcase) {
  const row = featuredPickup(data.pharmacy);
  return renderToStaticMarkup(React.createElement(PickupEncounter, {
    row, member: data.members[row.id], store: data.pharmacy.store, plan: data.plan, showcase,
  }));
}

describe('showcase', () => {
  it('turns on only for showcase=1', () => {
    expect(isShowcase('?showcase=1')).toBe(true);
    expect(isShowcase('?showcase=1&x=2')).toBe(true);
    expect(isShowcase('')).toBe(false);
    expect(isShowcase('?showcase=0')).toBe(false);
  });

  it('renders Thomas’s pickup question, four answers, the plan-pays line and closed detail rows', () => {
    const html = render(true);
    expect(html).toContain('Thomas Brannigan’s pickup');
    expect(html).toContain('<p class="pickup-pays">The pilot would pay once for a signed pickup service and a qualifying settled fill for an enrolled member.</p>');
    expect(html).not.toContain('<details class="pickup-more pickup-payment" open');
    expect(html.match(/type="radio"/g)).toHaveLength(4);
    for (const answer of ['keep 30 days', 'ask for 90 days', 'refill it automatically', 'come by mail']) expect(html).toContain(answer);
    expect(html).not.toContain('checked=""');
    expect(html).toContain('<details class="pickup-more pickup-record">');
  });

  it('keeps the full pickup page outside the showcase', () => {
    const html = render(false);
    expect(html).toContain('Thomas Brannigan’s pickup');
    expect(html).toContain('What would the plan pay for?');
    expect(html).toContain('<details class="pickup-more pickup-record">');
    expect(html.match(/type="radio"/g)).toHaveLength(4);
  });
});
