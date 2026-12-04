export const PICKUP_CHANNEL = 'At the counter';

// Pre-billing reconciliation of the illustrative file. A reversed transaction
// stays void. A replacement fill needs a new claim identity.
const settlementFields = {
  memberId: 'member ID', drug: 'medicine', measure: 'measure',
  fillDay: 'fill date', daysSupply: 'days supplied', postedDay: 'settlement date',
};

function claimHistories(events) {
  const records = new Map();
  for (const event of events) {
    if (typeof event.claimId !== 'string' || !event.claimId.trim()) continue;
    if (!records.has(event.claimId)) records.set(event.claimId, { settlements: [], reversals: [] });
    const record = records.get(event.claimId);
    if (event.kind === 'settled') record.settlements.push(event);
    if (event.kind === 'reversed') record.reversals.push(event);
  }
  const histories = [...records.values()].filter(record => record.settlements.length > 0);
  for (const record of histories) {
    const keys = Object.keys(settlementFields);
    const signature = row => JSON.stringify(keys.map(key => row[key]));
    record.settlements.sort((a, b) => signature(a).localeCompare(signature(b)));
    record.reversals.sort((a, b) => a.postedDay - b.postedDay);
    record.conflicts = keys.filter(key => record.settlements.some(row => row[key] !== record.settlements[0][key]))
      .map(key => settlementFields[key]);
  }
  return histories.sort((a, b) => a.settlements[0].claimId.localeCompare(b.settlements[0].claimId));
}

function attested(gap) {
  const entry = gap.entry;
  return Boolean(entry && entry.memberId === gap.memberId && entry.drug === gap.drug &&
    entry.measure === gap.measure && entry.year === gap.year && entry.day === gap.day &&
    entry.channel === PICKUP_CHANNEL && typeof entry.conversation?.staffId === 'string' &&
    entry.conversation.staffId.trim() && typeof entry.conversation.service === 'string' &&
    entry.conversation.service.trim() && Number.isFinite(Date.parse(entry.conversation.at)));
}

export function reviewInvoice(gaps, events, terms) {
  const countedClaims = new Set();
  const countedGaps = new Set();
  return gaps.map(gap => {
    const end = gap.day + terms.windowDays - 1;
    const signed = attested(gap);
    const records = claimHistories(events.filter(event => event.postedDay <= gap.fileThrough));
    const matching = records.filter(record => record.settlements.some(fill =>
      fill.memberId === gap.memberId && fill.drug === gap.drug && fill.measure === gap.measure &&
      fill.fillDay >= gap.day && fill.fillDay <= end && fill.fillDay <= fill.postedDay && fill.daysSupply >= terms.minDaysSupply));
    const available = matching.filter(record => !record.reversals.length && !record.conflicts.length);
    const unused = available.find(r => !countedClaims.has(r.settlements[0].claimId));
    const disputed = matching.find(record => !record.reversals.length && record.conflicts.length);
    const claim = unused || available[0] || disputed || matching[0];
    const outcome = !claim ? 'Open' : claim.reversals.length ? 'Reopened' : 'Confirmed fill';
    const line = { gap, signed, end, claim, outcome, units: 0 };
    if (claim?.reversals.length) return { ...line, status: 'Reversed', reason: 'The claim was reversed before billing. The original fill contributes no fee.' };
    if (claim?.conflicts.length) return { ...line, outcome: 'Unresolved', status: 'Conflict',
      reason: `Rows with the same claim ID disagree on ${claim.conflicts.join(', ')}. The plan reviewer must reconcile the source before counting a fee.` };
    if (gap.enrolled === false) return { ...line, status: 'Excluded', reason: 'The member was outside the enrolled group.' };
    if (!claim) {
      const open = gap.fileThrough < end;
      return { ...line, status: open ? 'Pending' : 'Unmatched', reason: open
        ? 'The available claims file ends before the window closes. A qualifying settled fill is still missing.'
        : 'The file covers the full window. No settled fill matched the member, medicine, measure, dates and days supplied.' };
    }
    if (!signed || gap.enrolled !== true) return { ...line, status: 'Held', reason: !signed ? 'An attributable pickup entry is still missing.' : 'Enrollment still needs confirmation.' };
    if (!unused || countedGaps.has(gap.id)) return { ...line, status: 'Duplicate', reason: 'This claim or gap already supplies a fee unit on this invoice.' };
    countedClaims.add(claim.settlements[0].claimId);
    countedGaps.add(gap.id);
    return { ...line, status: 'Payable', units: 1, reason: 'The signed entry and settled fill match this enrolled refill gap. Count the gap once.' };
  });
}
