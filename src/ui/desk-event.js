// Each action has its own record so saving a call never replaces another member's outcome.
export function eventKey(plan, action, id) {
  return ['stars', action, 'v1', plan.name, plan.year, id].map(encodeURIComponent).join(':');
}

export function readEvent(key) {
  try {
    const record = JSON.parse(window.localStorage.getItem(key));
    if (record && typeof record.outcome === 'string' && Number.isFinite(Date.parse(record.at))) return record;
  } catch {
    // Browsers can disable storage. The action offers a retry if the write also fails.
  }
  return null;
}

export function writeEvent(key, outcome) {
  const record = { outcome, at: new Date().toISOString() };
  window.localStorage.setItem(key, JSON.stringify(record));
  return record;
}
