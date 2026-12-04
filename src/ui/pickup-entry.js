import { withDeskLock } from './desk-lock.js';

const defaultKey = (plan, row) => `stars:pickup:v1:${plan.year}:${row.next}:${row.id}:${row.drug}`;
const attemptParam = 'pickupRun';
export const entryTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function currentAttempt() {
  if (typeof window === 'undefined') return null;
  const value = new URL(window.location.href).searchParams.get(attemptParam);
  return /^[a-z0-9-]{1,120}$/i.test(value || '') ? value : null;
}

export function pickupEntryKey(plan, row) {
  const key = defaultKey(plan, row);
  const attempt = currentAttempt();
  return attempt ? `${key}:run:${attempt}` : key;
}

function newAttempt() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, '0')).join('-');
}

export function attemptUrl(hash, attempt = newAttempt()) {
  const url = new URL(window.location.href);
  url.hash = hash;
  if (attempt) url.searchParams.set(attemptParam, attempt);
  else url.searchParams.delete(attemptParam);
  return url;
}

export function startShowcase(hash) {
  if (!currentAttempt()) window.history.replaceState(null, '', attemptUrl(hash));
}

function readFrom(key, storageName, requireReadable = false) {
  try {
    const raw = window[storageName].getItem(key);
    if (raw === null) return null;
    const entry = JSON.parse(raw);
    if (entry && [30, 90].includes(entry.conversation?.days) &&
        Number.isFinite(Date.parse(entry.conversation.at)) &&
        (!entry.fax || (entry.conversation.days === 90 && Number.isFinite(Date.parse(entry.fax.at))))) return entry;
    if (requireReadable) throw new Error('The existing pickup record could not be opened.');
  } catch (error) {
    if (requireReadable) throw error;
    // A saved record requires a successful write. Reading remains possible if one store is disabled.
  }
  return null;
}

function eventId(entry) {
  const event = entry.conversation;
  return [Date.parse(event.at), event.days, event.choice || 'supply', event.tripsReported ? 'trips' : 'none'].join('-');
}

function combine(local, old) {
  if (!local) return old;
  if (old?.fax && !local.fax && eventId(old) === eventId(local)) return { ...local, fax: old.fax };
  return local;
}

export function readEntry(key) {
  return combine(readFrom(key, 'localStorage'), readFrom(key, 'sessionStorage'));
}

export function watchEntry(key, onChange) {
  const refresh = () => onChange(readEntry(key));
  window.addEventListener('storage', refresh);
  window.addEventListener('focus', refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener('focus', refresh);
  };
}

// The old edition stored a separate receipt in each tab. Keep distinct old visits addressable.
export async function retainTabEntry(plan, row) {
  const base = defaultKey(plan, row);
  if (currentAttempt() || !readFrom(base, 'sessionStorage')) return;
  await withDeskLock(base, () => {
    const old = readFrom(base, 'sessionStorage');
    if (!old) return;
    const local = readFrom(base, 'localStorage', true);
    if (!local || eventId(old) === eventId(local)) {
      window.localStorage.setItem(base, JSON.stringify(combine(local, old)));
      return;
    }
    const attempt = `legacy-${eventId(old)}`;
    const key = `${base}:run:${attempt}`;
    window.localStorage.setItem(key, JSON.stringify(combine(readFrom(key, 'localStorage', true), old)));
    if (window.sessionStorage.getItem(`${base}:retained`) !== attempt) {
      window.history.replaceState(null, '', attemptUrl(window.location.hash, attempt));
      window.sessionStorage.setItem(`${base}:retained`, attempt);
    }
  });
}

// Recheck under the lock so a stale tab cannot replace the first signed decision.
export function updateEntry(key, update) {
  return withDeskLock(key, () => {
    const current = combine(readFrom(key, 'localStorage', true), readFrom(key, 'sessionStorage'));
    const next = update(current);
    if (next) window.localStorage.setItem(key, JSON.stringify(next));
    return next;
  });
}
