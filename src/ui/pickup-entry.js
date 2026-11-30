export function pickupEntryKey(plan, row) {
  return `stars:pickup:v1:${plan.year}:${row.next}:${row.id}:${row.drug}`;
}

export const entryTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export function readEntry(key) {
  try {
    const entry = JSON.parse(sessionStorage.getItem(key));
    if (entry && [30, 90].includes(entry.conversation?.days) &&
        Number.isFinite(Date.parse(entry.conversation.at)) &&
        (!entry.fax || (entry.conversation.days === 90 && Number.isFinite(Date.parse(entry.fax.at))))) return entry;
  } catch {
    // Storage can be unavailable. Only a successful write is shown as a saved entry.
  }
  return null;
}
