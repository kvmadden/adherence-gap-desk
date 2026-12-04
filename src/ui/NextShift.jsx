import React, { useEffect, useRef, useState } from 'react';
import { dayLabel } from './format.js';
import { entryTime, pickupEntryKey, readEntry, updateEntry } from './pickup-entry.js';
import { followUps } from './shift-options.js';
import { PICKUP_HREF } from './FeaturedPickup.jsx';
import { reviewHref } from './PaymentReviewLink.jsx';
import { eventKey, readEvent } from './desk-event.js';
import { reviewInvoice } from '../engine/payment-review.js';
import { exampleTerms, sampleClaims, pickupGap } from '../data/invoice-examples.js';
import ShiftCheck from './ShiftCheck.jsx';
import './next-shift.css';

export default function NextShift({ pickup, plan, history }) {
  const key = pickupEntryKey(plan, pickup);
  const [entry, setEntry] = useState(() => readEntry(key));
  const [action, setAction] = useState('');
  const [error, setError] = useState('');
  const title = useRef(null);
  const receipt = useRef(null);
  const call = readEvent(eventKey(plan, 'call', pickup.id));
  const [line] = reviewInvoice([pickupGap(pickup, plan, history, entry)], sampleClaims, exampleTerms);
  const shift = entry?.shift;
  const saved = followUps[shift?.action];
  const day = dayLabel(pickup.next + 1);
  const lastFill = history.fills.at(-1);
  useEffect(() => { title.current.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  async function save() {
    if (!followUps[action]) return;
    try {
      const next = await updateEntry(key, current => current?.fax && !current.shift ? { ...current,
        shift: { action, at: new Date().toISOString(), by: 'Next-shift pharmacist', staffId: 'DEMO-RPH-02' },
      } : current);
      setEntry(next);
      setError('');
      requestAnimationFrame(() => receipt.current?.focus());
    } catch { setError('The handoff could not be saved in this browser. Your choice is still selected.'); }
  }
  return <article className="page shift-desk">
    <header className="shift-title">
      <p className="a-kicker">{day} · Next-shift pharmacist · Fictional case</p>
      <h1 ref={title} tabIndex={-1}>Thomas’s next shift</h1>
      <p className="shift-deck">{saved ? 'The office acknowledged Thomas’s request. His prescription quantity and next fill still need verification.' : entry?.fax ? 'Can the pharmacy change Thomas’s refill to 90 days?' : 'Start with the pickup record to see which follow-up Thomas needs.'}</p>
    </header>
    {!entry?.fax ? <div className="shift-empty"><p>A next-shift inbox review opens after a request for a longer supply has been logged as sent.</p><a className="a-primary" href={PICKUP_HREF}>Open Thomas’s pickup</a></div> : <div className={saved ? "shift-spread has-receipt" : "shift-spread"}>
      <section className="shift-sources" aria-labelledby="incoming-title">
        <div className="shift-documents">
          <header className="shift-inbox-line"><h2 id="incoming-title">Prescriber reply</h2><span>Received {day}</span></header>
          <div className="shift-compare">
            <div><span className="shift-document-label">Cover sheet</span><strong>{entry.conversation.days}<small> days</small></strong><p>Request acknowledged</p></div>
            <div><span className="shift-document-label">Unsigned draft</span><strong>30<small> days</small></strong><p>Proposed supply</p></div>
          </div>
          <p className="shift-finding"><b>Signed quantity missing</b> · Keep the current schedule.</p>
          <p className="shift-cutoff"><b>No later fill on file</b> · Claims through {dayLabel(plan.asOf - 1)}.</p>
        </div>
      </section>
      <section className="shift-decision" aria-labelledby="shift-decision-heading">
        {saved ? <div className="shift-receipt">
          <p className="shift-source">Store handoff · {day}</p>
          <h2 id="shift-decision-heading" ref={receipt} tabIndex={-1}>Handoff saved</h2>
          <p className="shift-result">{entry.shiftCheck && <span>Assigned check · </span>}{saved.label}</p>
          <dl><dt>Owner</dt><dd>{saved.owner}</dd><dt>{entry.shiftCheck ? 'Original deadline' : 'Due'}</dt><dd>{saved.due}</dd>{!entry.shiftCheck && <><dt>Next action</dt><dd>{saved.task}</dd></>}</dl>
          <p className="shift-signature">{shift.staffId} · Recorded in this demo <time dateTime={shift.at}>{entryTime.format(new Date(shift.at))}</time></p>
          <ShiftCheck recordKey={key} entry={entry} onChange={setEntry} />
        </div> : <>
          <p className="shift-source">Store handoff</p><h2 id="shift-decision-heading">Choose the next check</h2>
          <fieldset className="shift-choices"><legend>Assign the follow-up for this shift.</legend>
            {Object.entries(followUps).map(([id, option]) => <label key={id}><input type="radio" name="shift-action" checked={action === id} onChange={() => setAction(id)} />{option.label}</label>)}
          </fieldset>
          {action && <p className="shift-due" role="status">{followUps[action].owner} · {followUps[action].due}</p>}
          <button type="button" className="a-primary" disabled={!action} onClick={save}>Save handoff</button>
          {error && <p role="alert">{error}</p>}
        </>}
        <div className="shift-claim"><h3>Claim pending</h3><p>The payer needs a qualifying settled fill and confirmed pilot enrollment. Current review · {line.units} fee units. The example requires at least {exampleTerms.minDaysSupply} days supplied between {dayLabel(pickup.next)} and {dayLabel(line.end)}.</p><a href={reviewHref(pickup.id)}>Review Thomas’s claim</a></div>
      </section>
      <aside className="shift-archive" aria-label="Supporting records">
        <details className="shift-call shift-transcript"><summary>Read the fax and fill record</summary>
          <p>{dayLabel(pickup.next)} · Thomas asked for {entry.conversation.choice === 'mail' ? 'mail order with a longer supply' : 'a longer supply'}. The pharmacy logged a fax to {entry.fax.to} for {entry.conversation.days} days of {pickup.drug}.</p>
          <p>{day} · The cover sheet says “{entry.conversation.days}-day request received.” The attached unsigned draft lists 30 days.</p>
          {lastFill && <p>Last settled fill · {dayLabel(lastFill[0])} for {lastFill[1]} days. The claims file ends before the pickup.</p>}
        </details>
        <details className="shift-call"><summary>Plan outreach record</summary>
          <p>{call ? `Recorded plan call · ${call.outcome}` : 'No plan call outcome has been recorded in this browser.'}</p>
          <a href={`#/list?member=${encodeURIComponent(pickup.id)}`}>Open Thomas’s plan call record</a>
        </details>
      </aside>
    </div>}
    {entry?.fax && <a className="shift-back" href={PICKUP_HREF}>Back to pickup record</a>}
  </article>;
}
