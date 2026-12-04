export const followUps = {
  confirm: {
    label: 'Ask the office to confirm the quantity',
    owner: 'Next-shift pharmacist',
    due: 'Before the end of this shift',
    task: 'Call the office and request a signed prescription with the intended days of supply.',
  },
  monitor: {
    label: 'Schedule another inbox check',
    owner: 'Next-shift pharmacist',
    due: 'At the afternoon inbox check',
    task: 'Check for a signed prescription. If the quantity is still unclear, contact the office before shift change.',
  },
};
