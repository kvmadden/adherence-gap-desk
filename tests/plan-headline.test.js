import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Plan from '../src/ui/Plan.jsx';
import Pilot from '../src/ui/Pilot.jsx';

function render(measures) {
  return renderToStaticMarkup(React.createElement(Plan, {
    data: { plan: { members: 100 }, measures, market: { measures: {} }, safetyMeasures: [], laneCounts: {} },
    go: () => {}
  }));
}
const topMeasure = { id: 'D09', label: 'Blood pressure', short: 'Blood pressure', den: 100, num: 95,
  rate: 95, cut: [84, 88, 90, 93], higherIsBetter: true, toNext: 0, onList: 2, star: 5 };
describe('plan measure selection at rating boundaries', () => {
  it('keeps a five-star measure selectable at the top of the scale', () => {
    const html = render([topMeasure]);
    expect(html).toContain('Blood pressure is already at 5 stars');
    expect(html).toContain('id="plan-measure"');
    expect(html).not.toContain('6 stars');
  });
  it('distinguishes an empty list from a fully rated list', () => {
    expect(render([])).toContain('No adherence scores are available');
  });
  it('keeps modeled year-end adherence separate from observed overlap days and actual awarded stars', () => {
    const overlap = { ...topMeasure, id: 'D12', short: 'Opioid and benzodiazepine overlap', higherIsBetter: false,
      cut: [20, 16, 12, 8], num: 32, den: 283, rate: 100 * 32 / 283, star: 4, toNext: 8 };
    const market = { plans: 567, oneAway: 385, source: { page: '/source' }, measures: { D09: { plans: 2, hist: [[90, 2]] } } };
    const html = renderToStaticMarkup(React.createElement(Plan, {
      data: { plan: { members: 6000, asOf: 273 }, measures: [topMeasure], market, safetyMeasures: [overlap], laneCounts: {} },
    })).replace(/<[^>]*>/g, ' ');
    expect(html).toMatch(/385 of 567.*one percentage point below a published score cutoff/s);
    expect(html).toMatch(/contract-specific exceptions/);
    expect(html).toContain('32 of 283 eligible members had at least 30 days of overlap');
    expect(html).not.toContain('8 fewer members to reach 5 stars');
    expect(html).toContain('Through Sep 30');
    expect(html).toContain('Dec 31 projection');
  });
  it('preselects one call-pilot measure per member and distinguishes contact counts from causal claims', () => {
    const html = renderToStaticMarkup(React.createElement(Pilot, { data: {} })).replace(/<[^>]*>/g, ' ');
    expect(html).toContain('one qualifying refill measure per member before random assignment');
    expect(html).toContain('all members assigned to that arm');
    expect(html).toContain('Call attempts and members reached');
    expect(html).not.toMatch(/saves per 100 calls|shows whether the ranking or the fix fell short/i);
  });
});
