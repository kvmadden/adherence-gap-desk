export const followUps = {
  confirm: {
    label: 'Ask the office to confirm the quantity',
    checkTitle: 'Document the office call',
    evidence: 'Record a call attempt in this fictional case. The office file still contains only the acknowledgement and unsigned draft.',
    recordButton: 'Record office call attempt',
    recorded: 'Office call attempted',
    next: 'Await a signed prescription from the office. The intended quantity is still unresolved.',
    owner: 'Next-shift pharmacist',
    due: 'Before the end of this shift',
    task: 'Call the office and request a signed prescription with the intended days of supply.',
  },
  monitor: {
    label: 'Schedule another inbox check',
    checkTitle: 'Check the afternoon inbox',
    evidence: 'The inbox still contains the acknowledgement and unsigned draft. Record what you found in this fictional check.',
    recordButton: 'Record inbox check',
    recorded: 'Inbox checked',
    next: 'The signed prescription is still missing. Contact the office before shift change.',
    owner: 'Next-shift pharmacist',
    due: 'At the afternoon inbox check',
    task: 'Check for a signed prescription. If the quantity is still unclear, contact the office before shift change.',
  },
};
