import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import Safety from '../src/ui/Safety.jsx';

it('counts findings by category and distinct patients across and within faxes', () => {
  const diabetes = { member: 'example-1', measure: 'D11', detail: { drug: 'example' } };
  const overlap = { ...diabetes, measure: 'D12', detail: { opioid: 'example', benzo: 'example', overlap: 30 } };
  const fax = (id, items) => ({ prescriber: { id, name: id }, items });
  const html = renderToStaticMarkup(React.createElement(Safety, { data: {
    faxes: [fax('A', [diabetes, overlap]), fax('B', [diabetes])],
    safetyMeasures: [{ id: 'D11' }, { id: 'D12' }], plan: { name: 'Example' },
  } }));
  expect(html).toContain('3 findings for <span class="hl">1 patient</span>');
  expect(html).toContain('Open safety fax for A, 1 patient"');
});
