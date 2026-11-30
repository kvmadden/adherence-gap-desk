// Only these worked examples have illustrative post-visit claims.
// The existing Thomas encounter reads its own tab entry and pre-visit import.
export const exampleTerms = { windowDays: 7, minDaysSupply: 30 };

const avery = { id: 'OCT-A', name: 'Avery Lane', memberId: 'DEMO-MBR-A', drug: 'metformin', measure: 'D08', day: 275 };
const morgan = { id: 'OCT-M', name: 'Morgan Vale', memberId: 'DEMO-MBR-M', drug: 'lisinopril', measure: 'D09', day: 277 };

const casey = { id: 'OCT-C', name: 'Casey Reed', memberId: 'DEMO-MBR-C', drug: 'atorvastatin', measure: 'D10', day: 278 };

function sampleGap(person, staffId, at, service) {
  const { memberId, drug, measure, day } = person;
  return {
    ...person, year: 2026, enrolled: true, fileThrough: 303,
    entry: { memberId, drug, measure, day, year: 2026, channel: 'At the counter',
      conversation: { by: 'Pickup pharmacist', staffId, at, service } },
  };
}

export const sampleGaps = [
  sampleGap(avery, 'DEMO-RPH-02', '2026-10-03T10:12:00-04:00',
    'Avery said separate pharmacy trips made refills difficult. We reviewed her refill dates and agreed to line up her next metformin refill with her other pickup.'),
  sampleGap(morgan, 'DEMO-RPH-03', '2026-10-05T14:24:00-04:00',
    'Morgan wanted to keep monthly lisinopril fills. We reviewed the refill date and agreed on a pickup reminder.'),
  { ...casey, year: 2026, enrolled: true, fileThrough: 303, entry: null },
];

function settlement(gap, id, fillDay, postedDay, daysSupply) {
  return { claimId: id, memberId: gap.memberId, drug: gap.drug, measure: gap.measure, fillDay, postedDay, daysSupply, kind: 'settled' };
}

const averyFill = settlement(avery, 'DEMO-CLM-41', 276, 277, 30);
const morganFill = settlement(morgan, 'DEMO-CLM-52', 278, 279, 30);
export const sampleClaims = [
  averyFill, { ...averyFill }, // Same settled transaction reappeared in the file.
  settlement(casey, 'DEMO-CLM-67', 279, 280, 30),
  morganFill, { claimId: morganFill.claimId, kind: 'reversed', postedDay: 280 },
];
