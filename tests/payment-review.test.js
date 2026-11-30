import { describe, expect, it } from 'vitest';
import { reviewInvoice } from '../src/engine/payment-review.js';
import { sampleClaims, sampleGaps, exampleTerms } from '../src/data/invoice-examples.js';

const [gap] = sampleGaps;
const [fill] = sampleClaims;
const run = (update = {}, events = [fill]) => reviewInvoice([{ ...gap, ...update }], events, exampleTerms)[0];

describe('pre-billing review of an enrolled refill gap', () => {
  it('admits settlements and reversals only when they post to the file', () => {
    const reversal = { claimId: fill.claimId, kind: 'reversed', postedDay: fill.postedDay + 1 };
    const events = [reversal, fill];
    expect(run({ fileThrough: fill.postedDay - 1 }, events)).toMatchObject({ units: 0, status: 'Pending', outcome: 'Open' });
    expect(run({ fileThrough: fill.postedDay }, events)).toMatchObject({ units: 1, status: 'Payable', outcome: 'Confirmed fill' });
    expect(run({ fileThrough: reversal.postedDay }, events)).toMatchObject({ units: 0, status: 'Reversed', outcome: 'Reopened' });
  });
  it.each([
    { memberId: 'OTHER' }, { drug: 'different' }, { measure: 'D10' },
    { fillDay: gap.day - 1 }, { fillDay: gap.day + exampleTerms.windowDays, postedDay: 287 }, { daysSupply: exampleTerms.minDaysSupply - 1 },
  ])('excludes a claim that fails the agreed terms: %o', change => {
    expect(run({}, [{ ...fill, ...change }])).toMatchObject({ units: 0, outcome: 'Open', status: 'Unmatched' });
  });
  it.each([null, { ...gap.entry, memberId: 'OTHER' }, { ...gap.entry, day: gap.day - 1 },
    { ...gap.entry, conversation: { ...gap.entry.conversation, staffId: '' } }])('holds a confirmed fill without the linked signed service', entry => {
    expect(run({ entry })).toMatchObject({ units: 0, status: 'Held', outcome: 'Confirmed fill' });
  });
  it('checks enrollment independently from claim and staff records', () => {
    expect(run({ enrolled: false })).toMatchObject({ units: 0, status: 'Excluded' });
    expect(run({ enrolled: null })).toMatchObject({ units: 0, status: 'Held' });
  });
  it('counts one unit for repeated claim rows, repeated gaps and re-used claim identifiers', () => {
    const duplicateGap = { ...gap, id: 'second-flag' };
    const result = reviewInvoice([gap, gap, duplicateGap], [fill, { ...fill }], exampleTerms);
    expect(result.map(row => row.units)).toEqual([1, 0, 0]);
    expect(result[0].claim.settlements).toHaveLength(2);
    expect(result.slice(1).every(row => row.status === 'Duplicate')).toBe(true);
  });
});
