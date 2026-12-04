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
  it.each([
    { ...gap.entry, channel: 'Plan phone call' }, { ...gap.entry, channel: undefined },
    { ...gap.entry, conversation: { ...gap.entry.conversation, staffId: '   ' } },
    { ...gap.entry, conversation: { ...gap.entry.conversation, service: '   ' } },
  ])('requires a documented counter service before paying a matching claim', entry => {
    expect(run({ entry })).toMatchObject({ signed: false, status: 'Held', outcome: 'Confirmed fill', units: 0 });
  });

  it('checks enrollment independently from claim and staff records', () => {
    expect(run({ enrolled: false })).toMatchObject({ units: 0, status: 'Excluded' });
    for (const unconfirmed of [null, undefined, 'pending', 'false']) {
      expect(run({ enrolled: unconfirmed })).toMatchObject({ units: 0, status: 'Held' });
    }
  });
  it('counts one unit for repeated claim rows, repeated gaps and re-used claim identifiers', () => {
    const duplicateGap = { ...gap, id: 'second-flag' };
    const result = reviewInvoice([gap, gap, duplicateGap], [fill, { ...fill }], exampleTerms);
    expect(result.map(row => row.units)).toEqual([1, 0, 0]);
    expect(result[0].claim.settlements).toHaveLength(2);
    expect(result.slice(1).every(row => row.status === 'Duplicate')).toBe(true);
  });

  it.each([{ daysSupply: 15 }, { daysSupply: 90 }, { memberId: 'OTHER' },
    { drug: 'different' }, { measure: 'D09' }, { fillDay: fill.fillDay - 1 }])(
    'holds inconsistent settlement details in either order: %o', change => {
      const other = { ...fill, ...change };
      const forward = run({}, [fill, other]);
      expect(forward).toMatchObject({ status: 'Conflict', outcome: 'Unresolved', units: 0 });
      expect(forward.reason).toContain('claim ID');
      expect(run({}, [other, fill])).toEqual(forward);
    },
  );

  it('uses only evidence posted by the review date', () => {
    const later = { ...fill, daysSupply: 15, postedDay: fill.postedDay + 1 };
    expect(run({ fileThrough: fill.postedDay }, [later, fill])).toMatchObject({ status: 'Payable', units: 1 });
    expect(run({ fileThrough: later.postedDay }, [later, fill])).toMatchObject({ status: 'Conflict', units: 0 });
  });

  it('can use a separate qualifying ID while another ID is disputed or reversed', () => {
    const conflict = { ...fill, daysSupply: 90 };
    const separate = { ...fill, claimId: 'SEPARATE' };
    for (const other of [conflict, { kind: 'reversed', claimId: fill.claimId, postedDay: fill.postedDay + 1 }]) {
      const events = [fill, other, separate];
      const result = run({}, events);
      expect(result).toMatchObject({ status: 'Payable', units: 1, claim: { settlements: [separate] } });
      expect(run({}, [...events].reverse())).toEqual(result);
    }
  });

  it('requires the claim identity even when the staff entry documents an authorized request', () => {
    const entry = { ...gap.entry, fax: { to: 'Sample prescriber' }, reply: { authorization: '90 days' } };
    for (const events of [[], [{ ...fill, claimId: '' }], [{ ...fill, claimId: undefined }]]) {
      expect(run({ entry }, events)).toMatchObject({ status: 'Unmatched', outcome: 'Open', units: 0 });
    }
  });
});
