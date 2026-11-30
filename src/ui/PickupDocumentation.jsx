import React, { useEffect, useRef, useState } from 'react';
import { dayLabel, firstName } from './format.js';

const PHARMACIST = { by: 'Pickup pharmacist', staffId: 'DEMO-RPH-01' };
const choices = [[30, '“I’d like to keep 30 days.”'], [90, '“Could you ask for 90 days?”']];
const entryTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function readEntry(key) {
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

function EnteredBy({ event }) {
  return <small className="entry-credit">
    {event.by} · {event.staffId || 'Staff ID unrecorded'}<br />
    Entered in this demo <time dateTime={event.at}>{entryTime.format(new Date(event.at))}</time>
  </small>;
}

function Receipt({ entry, claimsThrough, heading, contactHeading, logFax, prescriber }) {
  const { conversation, fax } = entry;
  const longer = conversation.days === 90;
  const next = fax
    ? 'Next-shift pharmacist: check the prescriber inbox at the start of the next shift. Keep the current schedule unless a change is authorized.'
    : longer ? 'Pickup pharmacist: send the request to the prescriber by the end of this shift.'
      : 'Pickup pharmacist: check the dispensing record for today’s usual refill by the end of this shift.';
  return (
    <section className="pickup-handoff" aria-labelledby="pickup-log-heading">
      <h2 id="pickup-log-heading" ref={heading} tabIndex={-1}>Pickup conversation logged</h2>
      <p className="handoff-meta">Fictional visit on {dayLabel(entry.day)}, {entry.year} · {entry.channel} · Member {entry.memberId}</p>
      <p>{conversation.service}</p>
      <EnteredBy event={conversation} />
      <dl className="handoff-facts">
        <dt>Thomas’s choice</dt><dd>{longer ? 'Asked the pharmacy to request 90 days.' : 'Prefers to keep 30 days.'}</dd>
        <dt>Reported barrier</dt><dd>{conversation.tripsReported ? 'Thomas said monthly trips were hard.' : 'Not stated.'}</dd>
      </dl>
      <div className="pickup-followup">
        <h3>Next check</h3>
        <p>{next}</p>
      </div>
      {longer && (fax ? <div className="pickup-contact">
        <h3 ref={contactHeading} tabIndex={-1}>Prescriber contact logged</h3>
        <p>Fax to {fax.to} requesting a 90-day {entry.drug} prescription. Awaiting reply.</p>
        <EnteredBy event={fax} />
      </div> : <div className="pickup-contact">
        <p>No prescriber contact logged. After faxing {prescriber} in this example, record that action separately.</p>
        <button type="button" className="a-primary" onClick={logFax}>Log request as sent</button>
      </div>)}
      <div className="pickup-evidence">
        <h3>Claim check pending</h3>
        <p>No matching later fill. The imported claims end {dayLabel(claimsThrough)}. The plan reviewer checks the next settled claims file.</p>
      </div>
      <small className="entry-credit">Saved in this browser tab. Reopen Thomas’s pickup to read the same note.</small>
    </section>
  );
}

export default function PickupDocumentation({ row, history, plan }) {
  const key = `stars:pickup:v1:${plan.year}:${row.next}:${row.id}:${row.drug}`;
  const [entry, setEntry] = useState(() => readEntry(key));
  const [supply, setSupply] = useState(null);
  const [tripsReported, setTripsReported] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef(null);
  const contactHeading = useRef(null);
  const pendingFocus = useRef(null);
  const prescriber = history?.prescriber?.name || 'the prescriber';
  useEffect(() => {
    pendingFocus.current?.current?.focus();
    pendingFocus.current = null;
  }, [entry]);

  function save(updated, focus) {
    try {
      sessionStorage.setItem(key, JSON.stringify(updated));
      pendingFocus.current = focus;
      setEntry(updated);
      setError('');
    } catch {
      setError('This tab could not save the entry. Allow browser storage and try again.');
    }
  }

  function logConversation() {
    const existing = readEntry(key);
    if (existing) { setEntry(existing); return; }
    save({
      memberId: row.id, drug: row.drug, measure: history?.measure, year: plan.year, day: row.next, channel: 'At the counter',
      conversation: {
        at: new Date().toISOString(), ...PHARMACIST, days: supply, tripsReported,
        service: `Discussed keeping 30 days or requesting 90 days of ${row.drug} with ${firstName(row.name)}.`,
      },
    }, heading);
  }

  function logFax() {
    const saved = readEntry(key) || entry;
    if (!saved || saved.conversation.days !== 90 || saved.fax) return;
    save({ ...saved, fax: { at: new Date().toISOString(), ...PHARMACIST, to: prescriber } }, contactHeading);
  }

  return <div>
    {entry ? <Receipt entry={entry} claimsThrough={plan.asOf - 1} heading={heading} contactHeading={contactHeading} logFax={logFax} prescriber={prescriber} />
      : <section className="pickup-question">
        <h2>“How are monthly trips working for you?”</h2>
        <fieldset>
          <legend>Try either answer from {firstName(row.name)}.</legend>
          {choices.map(([days, answer]) => (
            <label key={days}>
              <input type="radio" name="supply" checked={supply === days} onChange={() => setSupply(days)} />
              {answer}
            </label>
          ))}
        </fieldset>
        <div className="pickup-response" role="status">
          {supply === 30 && <p>Keep his 30-day refill schedule. Offer auto-refill only if he wants it.</p>}
          {supply === 90 && <p>Offer to request a 90-day prescription from his prescriber. Keep the current schedule unless the prescriber authorizes a change.</p>}
        </div>
        {supply && <div className="pickup-attest">
          <label><input type="checkbox" checked={tripsReported} onChange={e => setTripsReported(e.target.checked)} />Thomas also said monthly trips were hard.</label>
          <p>Check only if he gave that reason. Log the conversation after discussing both refill options at the counter.</p>
          <button type="button" className="a-primary" onClick={logConversation}>Log pickup conversation</button>
        </div>}
      </section>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
