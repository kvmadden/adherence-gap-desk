import React, { useEffect, useRef, useState } from 'react';
import { entryTime, updateEntry, watchEntry } from './pickup-entry.js';
import { followUps } from './shift-options.js';
import './shift-check.css';

export default function ShiftCheck({ recordKey, entry, onChange }) {
  const [error, setError] = useState('');
  const heading = useRef(null);
  const action = entry.shift.action;
  const task = followUps[action];
  const recorded = entry.shiftCheck;
  useEffect(() => watchEntry(recordKey, onChange), [recordKey, onChange]);
  useEffect(() => {
    if (new URLSearchParams(window.location.hash.split('?')[1]).get('task') !== 'followup') return;
    const frame = requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  async function recordCheck() {
    try {
      const saved = await updateEntry(recordKey, current => {
        if (!current?.fax || current.shift?.action !== action || current.shiftCheck) return current;
        return { ...current, shiftCheck: {
          action, at: new Date().toISOString(), by: current.shift.by, staffId: current.shift.staffId,
        } };
      });
      onChange(saved);
      setError('');
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    } catch {
      setError('The follow-up could not be saved. Try recording it again.');
    }
  }

  return <section className="shift-check-record" aria-labelledby="check-result">
    <h3 id="check-result" ref={heading} tabIndex={-1}>{recorded ? task.recorded : task.checkTitle}</h3>
    <p>{recorded ? task.next : task.evidence}</p>
    {recorded
      ? <small className="shift-source">{recorded.staffId} · Recorded in this demo <time dateTime={recorded.at}>{entryTime.format(new Date(recorded.at))}</time></small>
      : <button className="a-primary" type="button" onClick={recordCheck}>{task.recordButton}</button>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
