import { describe, expect, it } from 'vitest';
import { CHANGES_2027, formularyImpact } from '../src/engine/formulary.js';

const fill = (day, drug) => ({ day, ingredients: [drug], prescriber: 'demo-prescriber' });
const member = (id, ...fills) => ({ id, fills });
const row = (rows, drug) => rows.find((change) => change.drug === drug);

describe('fictional formulary impact', () => {
  it('ignores fills on or after the observation day', () => {
    const m = member('demo-a', fill(240, 'telmisartan'), fill(273, 'losartan'), fill(280, 'valsartan'));
    const rows = formularyImpact([m], 273);
    expect(row(rows, 'telmisartan').members).toEqual([
      { id: 'demo-a', measure: 'D09', risk: 'watch', margin: null, prescriber: 'demo-prescriber' },
    ]);
  });

  it('uses the latest known fill even when the inputs are unsorted', () => {
    const m = member('demo-a', fill(250, 'losartan'), fill(200, 'telmisartan'));
    expect(row(formularyImpact([m], 273), 'telmisartan').members).toEqual([]);
  });

  it('includes the 120-day boundary and omits older fills', () => {
    const rows = formularyImpact([
      member('demo-edge', fill(153, 'linagliptin')),
      member('demo-old', fill(152, 'linagliptin')),
    ], 273);
    expect(row(rows, 'linagliptin').members.map((m) => m.id)).toEqual(['demo-edge']);
  });

  it('distinguishes lost status and open margins below 15 days from watch status', () => {
    const members = ['demo-lost', 'demo-14', 'demo-15', 'demo-safe'].map((id) =>
      member(id, fill(240, 'pitavastatin')));
    const status = {
      'demo-lost': { state: 'lost', budget: -1 },
      'demo-14': { state: 'open', budget: 14 },
      'demo-15': { state: 'open', budget: 15 },
      'demo-safe': { state: 'safe-if-supplied', budget: 40 },
    };
    const rows = formularyImpact(members, 273, (m) => status[m.id]);
    expect(row(rows, 'pitavastatin').members.map(({ risk, margin }) => ({ risk, margin }))).toEqual([
      { risk: 'high', margin: null },
      { risk: 'high', margin: 14 },
      { risk: 'watch', margin: 15 },
      { risk: 'watch', margin: null },
    ]);
  });

  it('returns independent empty member lists without changing the fictional catalog', () => {
    const rows = formularyImpact([], 273);
    expect(rows.map((r) => r.drug)).toEqual(CHANGES_2027.map((r) => r.drug));
    expect(rows.every((r) => r.members.length === 0)).toBe(true);
    expect(new Set(rows.map((r) => r.members)).size).toBe(rows.length);
    expect(CHANGES_2027.every((r) => !Object.hasOwn(r, 'members'))).toBe(true);
  });
});
