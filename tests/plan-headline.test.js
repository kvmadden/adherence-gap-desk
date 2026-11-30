import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Plan from '../src/ui/Plan.jsx';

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
});
