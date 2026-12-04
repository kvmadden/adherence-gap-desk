import { withDeskLock } from './desk-lock.js';

// Each action has its own record so saving a call never replaces another member's outcome.
export function eventKey(plan, action, id) {
  return ['stars', action, 'v1', plan.name, plan.year, id].map(encodeURIComponent).join(':');
}

function storedEvent(key) {
  const raw = window.localStorage.getItem(key);
  if (raw === null) return null;
  const record = JSON.parse(raw);
  if (typeof record?.outcome !== 'string' || !Number.isFinite(Date.parse(record.at))) {
    throw new Error('The existing record could not be opened.');
  }
  return record;
}

export function readEvent(key) {
  try {
    return storedEvent(key);
  } catch {
    // The desk can open with restricted storage. Saving reports a failure.
    return null;
  }
}

export async function writeEvent(key, outcome) {
  return withDeskLock(key, () => {
    const existing = storedEvent(key);
    if (existing) return existing;
    const record = { outcome, at: new Date().toISOString() };
    window.localStorage.setItem(key, JSON.stringify(record));
    return record;
  });
}
