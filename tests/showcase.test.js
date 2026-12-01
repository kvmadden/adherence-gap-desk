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

  it('renders Thomas’s pickup with the plan-pays line, the 90-day answer and the open record', () => {
    const html = render(true);
    expect(html).toContain('Thomas Brannigan’s pickup');
    expect(html).toContain('The plan would pay the pharmacy only when later claims show the agreed refill gap closed.');
    expect(html).toMatch(/<input type="radio" name="supply" checked=""\/>“Could you ask for 90 days\?”/);
    expect(html).toMatch(/<details class="pickup-record" open="">/);
    expect(html).toContain('Log pickup conversation');
  });

  it('leaves the normal pickup unanswered with the record closed', () => {
    const html = render(false);
    expect(html).toContain('Thomas Brannigan’s pickup');
    expect(html).not.toContain('checked=""');
    expect(html).toMatch(/<details class="pickup-record">/);
  });
});
