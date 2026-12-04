import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { pickupEntryKey, readEntry, attemptUrl, updateEntry, entryTime } from './pickup-entry.js';
import { CHOICES, choiceFor } from './pickup-options.js';
import { followUps } from './shift-options.js';
import { dayLabel, firstName } from './format.js';

const PHARMACIST = { by: 'Pickup pharmacist', staffId: 'DEMO-RPH-01' };
function EnteredBy({ event }) {
  return <small className="entry-credit">
    {event.by} · {event.staffId || 'Staff ID unrecorded'}<br />
    Entered in this demo <time dateTime={event.at}>{entryTime.format(new Date(event.at))}</time>
  </small>;
}

function Receipt({ entry, claimsThrough, heading, contactHeading, logFax, prescriber }) {
  const { conversation, fax } = entry;
  const longer = conversation.days === 90;
  const savedShift = followUps[entry.shift?.action];
  const next = savedShift ? `${savedShift.owner}: ${savedShift.task} ${savedShift.due}.` : fax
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
        <dt>Thomas’s choice</dt><dd>{choiceFor(entry).logged}</dd>
        <dt>Reported barrier</dt><dd>{conversation.tripsReported ? 'Thomas said monthly trips were hard.' : 'Not stated.'}</dd>
      </dl>
      <div className="pickup-followup">
        <h3>Next check</h3>
        <p>{next}</p>
        {fax && <a href={`#/pharmacy?pickup=${encodeURIComponent(entry.memberId)}&section=shift`}>Open next shift</a>}
      </div>
      {longer && (fax ? <div className="pickup-contact">
        <h3 ref={contactHeading} tabIndex={-1}>Prescriber contact logged</h3>
        <p>Fax to {fax.to} requesting a 90-day {entry.drug} prescription. {savedShift ? 'Office receipt acknowledged. Signed quantity still pending.' : 'Awaiting reply.'}</p>
        <EnteredBy event={fax} />
      </div> : <div className="pickup-contact">
        <p>No prescriber contact logged. After faxing {prescriber} in this example, record that action separately.</p>
        <button type="button" className="a-primary" onClick={logFax}>Log request as sent</button>
      </div>)}
      <div className="pickup-evidence">
        <h3>Claim check pending</h3>
        <p>No matching later fill. The imported claims end {dayLabel(claimsThrough)}. The plan reviewer checks the next settled claims file.</p>
      </div>
      <small className="entry-credit">Reopen this pickup in this browser to read the saved record.</small>
      <details className="pickup-replay"><summary>Try another answer</summary>
        <p>Start a separate fictional visit. This record stays at its current address.</p>
        <button type="button" className="link" onClick={() => window.location.assign(attemptUrl(window.location.hash))}>Start a separate pickup</button>
      </details>
    </section>
  );
}

export default function PickupDocumentation({ row, history, plan }) {
  const key = pickupEntryKey(plan, row);
  const [entry, setEntry] = useState(() => readEntry(key));
  const [choice, setChoice] = useState(null);
  const supply = choice?.days ?? null;
  const [tripsReported, setTripsReported] = useState(false);
  const [error, setError] = useState('');
  const heading = useRef(null);
  const contactHeading = useRef(null);
  const pendingFocus = useRef(null);
  const prescriber = history?.prescriber?.name || 'the prescriber';
  useLayoutEffect(() => {
    pendingFocus.current?.current?.focus();
    pendingFocus.current = null;
  }, [entry]);

  useEffect(() => {
    const refresh = () => setEntry(readEntry(key));
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [key]);

  async function save(update, focus) {
    try {
      const updated = await updateEntry(key, update);
      pendingFocus.current = focus;
      setEntry(updated);
      setError('');
    } catch {
      setError('This browser could not save the entry. Allow browser storage and try again.');
    }
  }

  function logConversation() {
    save(current => current || {
      memberId: row.id, drug: row.drug, measure: history?.measure, year: plan.year, day: row.next, channel: 'At the counter',
      conversation: {
        at: new Date().toISOString(), ...PHARMACIST, days: supply, choice: choice.key, tripsReported,
        service: `Discussed keeping 30 days, requesting 90 days, auto-refill or mail order for ${row.drug} with ${firstName(row.name)}.`,
      },
    }, heading);
  }

  function logFax() {
    save(current => current?.conversation.days === 90 && !current.fax
      ? { ...current, fax: { at: new Date().toISOString(), ...PHARMACIST, to: prescriber } }
      : current, contactHeading);
  }

  return <div className="pickup-doc">
    {entry ? <Receipt entry={entry} claimsThrough={plan.asOf - 1} heading={heading} contactHeading={contactHeading} logFax={logFax} prescriber={prescriber} />
      : <section className="pickup-question">
        <h2>“How are monthly trips working for you?”</h2>
        <fieldset>
          <legend>Try any answer from {firstName(row.name)}.</legend>
          {CHOICES.map(c => (
            <label key={c.key}>
              <input type="radio" name="supply" checked={choice === c} onChange={() => setChoice(c)} />
              {c.answer}
            </label>
          ))}
        </fieldset>
        <div className="pickup-response" role="status">
          {choice && <p>{choice.response}</p>}
        </div>
        {choice && <div className="pickup-attest">
          <label><input type="checkbox" checked={tripsReported} onChange={e => setTripsReported(e.target.checked)} />Thomas also said monthly trips were hard.</label>
          <p>Check only if he gave that reason. Log the conversation after discussing the refill options at the counter.</p>
          <button type="button" className="a-primary" onClick={logConversation}>Log pickup conversation</button>
        </div>}
      </section>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
