export function pickupEntryKey(plan, row) {
  return `stars:pickup:v1:${plan.year}:${row.next}:${row.id}:${row.drug}`;
}

export const entryTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function readFrom(key, storageName) {
  try {
    const entry = JSON.parse(window[storageName].getItem(key));
    if (entry && [30, 90].includes(entry.conversation?.days) &&
        Number.isFinite(Date.parse(entry.conversation.at)) &&
        (!entry.fax || (entry.conversation.days === 90 && Number.isFinite(Date.parse(entry.fax.at))))) return entry;
  } catch {
    // The preview can render with storage disabled. A failed write is reported separately.
  }
  return null;
}

export function readEntry(key) {
  return readFrom(key, 'localStorage') || readFrom(key, 'sessionStorage');
}

// Reread inside the lock so a stale tab cannot undo a later stage or replace a signed event.
export function updateEntry(key, update) {
  function commit() {
    const current = readEntry(key);
    const next = update(current);
    if (next) window.localStorage.setItem(key, JSON.stringify(next));
    return next;
  }
  if (window.navigator.locks) return window.navigator.locks.request(key, commit);
  return Promise.resolve().then(commit);
}

export async function retainTabEntry(key) {
  if (readFrom(key, 'sessionStorage') && !readFrom(key, 'localStorage')) await updateEntry(key, entry => entry);
}
