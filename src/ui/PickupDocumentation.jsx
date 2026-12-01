import React, { useEffect, useRef, useState } from 'react';
import { pickupEntryKey, readEntry, entryTime } from './pickup-entry.js';
import { dayLabel, firstName } from './format.js';

const PHARMACIST = { by: 'Pickup pharmacist', staffId: 'DEMO-RPH-01' };
// Each answer maps to a refill fix the desk already offers: keep 30 days, 90 days, auto-refill or plan mail order.
// Mail order fills 90 days here, so it also needs a 90-day prescription.
const CHOICES = [
  { key: 'keep', days: 30, answer: '“I’d like to keep 30 days.”', response: 'Keep his 30-day refill schedule. Offer auto-refill only if he wants it.', logged: 'Prefers to keep 30 days.' },
  { key: 'ninety', days: 90, answer: '“Could you ask for 90 days?”', response: 'Offer to request a 90-day prescription from his prescriber. Keep the current schedule unless the prescriber authorizes a change.', logged: 'Asked the pharmacy to request 90 days.' },
  { key: 'auto', days: 30, answer: '“Can you refill it automatically?”', response: 'Set up auto-refill on his current 30-day schedule. He keeps picking it up here.', logged: 'Asked for auto-refill on 30 days.' },
  { key: 'mail', days: 90, answer: '“Could it come by mail instead?”', response: 'Offer plan mail order. It needs a 90-day prescription, so offer to request one from his prescriber.', logged: 'Asked for plan mail order with 90 days.' },
];
const choiceFor = (entry) => CHOICES.find(c => c.key === entry.conversation.choice) || CHOICES.find(c => c.days === entry.conversation.days);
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
        <dt>Thomas’s choice</dt><dd>{choiceFor(entry).logged}</dd>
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

export default function PickupDocumentation({ row, history, plan, showcase = false }) {
  const key = pickupEntryKey(plan, row);
  // The showcase always opens on the question, whatever this tab saved earlier.
  const [entry, setEntry] = useState(() => (showcase ? null : readEntry(key)));
  const [choice, setChoice] = useState(null);
  const supply = choice?.days ?? null;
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
        at: new Date().toISOString(), ...PHARMACIST, days: supply, choice: choice.key, tripsReported,
        service: `Discussed keeping 30 days, requesting 90 days, auto-refill or mail order for ${row.drug} with ${firstName(row.name)}.`,
      },
    }, heading);
  }

  function logFax() {
    const saved = readEntry(key) || entry;
    if (!saved || saved.conversation.days !== 90 || saved.fax) return;
    save({ ...saved, fax: { at: new Date().toISOString(), ...PHARMACIST, to: prescriber } }, contactHeading);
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
          <p>Check only if he gave that reason. Log the conversation after discussing both refill options at the counter.</p>
          <button type="button" className="a-primary" onClick={logConversation}>Log pickup conversation</button>
        </div>}
      </section>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
