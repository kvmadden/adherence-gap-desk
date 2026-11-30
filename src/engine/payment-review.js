// Pre-billing reconciliation of the illustrative file. A reversed transaction
// stays void. A replacement fill needs a new claim identity.
function claimHistories(events) {
  const records = new Map();
  for (const event of events) {
    if (!records.has(event.claimId)) records.set(event.claimId, { settlements: [], reversals: [] });
    const record = records.get(event.claimId);
    if (event.kind === 'settled') record.settlements.push(event);
    if (event.kind === 'reversed') record.reversals.push(event);
  }
  return [...records.values()].filter(record => record.settlements.length > 0);
}

function attested(gap) {
  const entry = gap.entry;
  return Boolean(entry && entry.memberId === gap.memberId && entry.drug === gap.drug &&
    entry.measure === gap.measure && entry.year === gap.year && entry.day === gap.day &&
    entry.conversation?.staffId && entry.conversation.service && Number.isFinite(Date.parse(entry.conversation.at)));
}

export function reviewInvoice(gaps, events, terms) {
  const countedClaims = new Set();
  const countedGaps = new Set();
  return gaps.map(gap => {
    const end = gap.day + terms.windowDays - 1;
    const signed = attested(gap);
    const records = claimHistories(events.filter(event => event.postedDay <= gap.fileThrough));
    const matching = records.filter(({ settlements: [fill] }) =>
      fill.memberId === gap.memberId && fill.drug === gap.drug && fill.measure === gap.measure &&
      fill.fillDay >= gap.day && fill.fillDay <= end && fill.fillDay <= fill.postedDay && fill.daysSupply >= terms.minDaysSupply);
    const available = matching.filter(r => !r.reversals.length);
    const unused = available.find(r => !countedClaims.has(r.settlements[0].claimId));
    const claim = unused || available[0] || matching[0];
    const outcome = !claim ? 'Open' : claim.reversals.length ? 'Reopened' : 'Confirmed fill';
    const line = { gap, signed, end, claim, outcome, units: 0 };
    if (claim?.reversals.length) return { ...line, status: 'Reversed', reason: 'The claim was reversed before billing. The original fill contributes no fee.' };
    if (gap.enrolled === false) return { ...line, status: 'Excluded', reason: 'The member was outside the enrolled group.' };
    if (!claim) {
      const open = gap.fileThrough < end;
      return { ...line, status: open ? 'Pending' : 'Unmatched', reason: open
        ? 'The available claims file ends before the window closes. A qualifying settled fill is still missing.'
        : 'The file covers the full window. No settled fill matched the member, medicine, measure, dates and days supplied.' };
    }
    if (!signed || !gap.enrolled) return { ...line, status: 'Held', reason: !signed ? 'An attributable pickup entry is still missing.' : 'Enrollment still needs confirmation.' };
    if (!unused || countedGaps.has(gap.id)) return { ...line, status: 'Duplicate', reason: 'This claim or gap already supplies a fee unit on this invoice.' };
    countedClaims.add(claim.settlements[0].claimId);
    countedGaps.add(gap.id);
    return { ...line, status: 'Payable', units: 1, reason: 'The signed entry and settled fill match this enrolled refill gap. Count the gap once.' };
  });
}
