import React, { useEffect, useRef, useState } from 'react';
import { ADHERENCE } from '../engine/measures.js';
import { reviewInvoice } from '../engine/payment-review.js';
import { exampleTerms, sampleGaps, sampleClaims, pickupGap } from '../data/invoice-examples.js';
import { dayLabel } from './format.js';
import { entryTime, pickupEntryKey, readEntry } from './pickup-entry.js';
import { PickupLink } from './FeaturedPickup.jsx';

import { choiceFor } from './pickup-options.js';
import { followUps } from './shift-options.js';
import { reviewHref } from './PaymentReviewLink.jsx';

function Evidence({ line, pickup, history, plan, titleRef, backToLines }) {
  const { gap, signed, claim, outcome, status, reason, units, end } = line;
  const entry = gap.entry;
  const fill = claim?.settlements[0];
  const shift = followUps[entry?.shift?.action];
  const reversed = claim?.reversals[0];
  const isThomas = gap.id === pickup.id;
  const pastUncovered = history.periodDays - (plan.yearDays - plan.asOf) - history.covered;
  return <section className="review-evidence" aria-label="Evidence for this gap">
    <header>
      <p className="review-caption">Selected refill gap · {gap.id}</p>
      <h2 ref={titleRef} tabIndex={-1}>{gap.name}</h2>
      <p>{gap.drug} · {ADHERENCE[gap.measure].label} ({gap.measure})</p>
      <p className="gap-decision"><strong>{status}</strong> · {units} fee {units === 1 ? 'unit' : 'units'}</p>
    </header>
    <dl className="gap-terms">
      <dt>Member</dt><dd>{gap.memberId} · {gap.enrolled ? 'Enrolled in sample pilot' : 'Enrollment unconfirmed'}</dd>
      <dt>{isThomas ? 'Illustrative refill window' : 'Agreed refill window'}</dt><dd>{dayLabel(gap.day)} to {dayLabel(end)} · at least {exampleTerms.minDaysSupply} days supplied</dd>
    </dl>
    <ol className="source-trace">
      <li>
        <h3>Pharmacy entry</h3>
        {signed ? <>
          <p className="source-quote">{entry.conversation.service}</p>
          <p>{entry.channel} · {dayLabel(entry.day)}, {entry.year}</p>
          <p>{entry.conversation.by} · {entry.conversation.staffId}<br />Entered <time dateTime={entry.conversation.at}>{entryTime.format(new Date(entry.conversation.at))}</time></p>
          {isThomas && <p>Thomas’s choice · {choiceFor(entry).logged} {entry.conversation.tripsReported ? 'He reported that monthly trips were hard.' : 'No barrier was recorded.'}</p>}
          {entry.fax && <p>Separate fax entry to {entry.fax.to} for the longer supply. {entry.fax.by} · {entry.fax.staffId} · <time dateTime={entry.fax.at}>{entryTime.format(new Date(entry.fax.at))}</time>. {shift ? 'Office receipt acknowledged. Signed quantity still pending.' : 'Reply pending.'}</p>}
          {shift && <p>Next-shift handoff · {shift.label}. {shift.owner} · {shift.due}. <a href={`#/pharmacy?pickup=${pickup.id}&section=shift`}>Read the handoff</a></p>}
        </> : <p>{isThomas && !entry ? 'No conversation logged in this browser.' : 'No attributable pickup entry for this gap.'}</p>}
        {isThomas && <PickupLink row={pickup} />}
      </li>
      <li>
        <h3>Adjudicated claim</h3>
        {fill ? <>
          <p><strong>{fill.claimId}</strong> · {fill.memberId}<br />{fill.drug} · {fill.measure}</p>
          {status === 'Conflict' ? <><p>The file gives different values for the same claim.</p>
            <ul>{claim.settlements.map((row, i) => <li key={i}>{row.memberId} · {row.drug} · {row.measure} · {dayLabel(row.fillDay)} · {row.daysSupply} days · posted {dayLabel(row.postedDay)}</li>)}</ul></> : <p>Filled {dayLabel(fill.fillDay)} for {fill.daysSupply} days. Settlement posted {dayLabel(fill.postedDay)}.{reversed && <> Reversal posted {dayLabel(reversed.postedDay)} before billing.</>}</p>}
          {status !== 'Conflict' && claim.settlements.length > 1 && <p>The file repeated the same claim. Repeat rows add zero additional units.</p>}
        </> : <p>No later fill matches this gap in the available file.</p>}
        <small>Claims through {dayLabel(gap.fileThrough)}, {gap.year}.</small>
      </li>
      <li>
        <h3>{status}</h3>
        <p><strong>{outcome} · {units} fee {units === 1 ? 'unit' : 'units'}</strong></p>
        <p>{reason}</p>
      </li>
    </ol>
    <button className="back-to-lines" type="button" onClick={backToLines}>Back to invoice lines</button>
    {isThomas && <p className="review-note">Thomas’s refill history still contains {history.covered} covered days and {pastUncovered} earlier days without supply.</p>}
  </section>;
}

function InvoiceTotal({ units }) {
  const [rate, setRate] = useState('');
  const clean = rate.trim();
  const valid = /^\d{1,7}(\.\d{1,2})?$/.test(clean);
  const money = cents => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const cents = valid ? Math.round(Number(clean) * 100) : null;
  return <div className="invoice-total">
    <div><label htmlFor="fee-rate">Illustrative fee per gap</label>
      <div className="rate-input"><span aria-hidden="true">$</span><input id="fee-rate" type="text" inputMode="decimal" placeholder="Enter rate" value={rate}
        aria-invalid={Boolean(clean && !valid)} aria-describedby="invoice-math" onChange={event => setRate(event.target.value)} /></div>
    </div>
    <p id="invoice-math" aria-live="polite">{valid ? <><small>Draft invoice total</small><strong>{units} × {money(cents)} = {money(units * cents)}</strong></>
      : clean ? 'Enter a nonnegative dollar rate with up to two decimal places.' : <><strong>{units} billable {units === 1 ? 'unit' : 'units'}</strong><small>Enter a proposed rate to price the invoice.</small></>}</p>
  </div>;
}

export default function PaymentReview({ data, pickup, selectedId }) {
  const heading = useRef(null);
  const evidence = useRef(null);
  const ledger = useRef(null);
  const history = data.members[pickup.id].measures.find(item => item.drug === pickup.drug);
  const entry = readEntry(pickupEntryKey(data.plan, pickup));
  const thomas = pickupGap(pickup, data.plan, history, entry);
  const lines = reviewInvoice([...sampleGaps, thomas], sampleClaims, exampleTerms);
  const selected = lines.find(line => line.gap.id === selectedId) || (entry ? lines.find(line => line.gap.id === pickup.id) : lines[0]);
  const units = lines.reduce((sum, line) => sum + line.units, 0);
  useEffect(() => { heading.current.focus({ preventScroll: true }); window.scrollTo(0, 0); }, []);
  function showEvidence() {
    if (window.matchMedia('(max-width: 860px)').matches) {
      evidence.current.focus({ preventScroll: true });
      evidence.current.scrollIntoView({ block: 'start' });
    }
  }
  function backToLines() {
    const row = ledger.current.querySelector('[aria-current="true"]');
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center' });
  }
  useEffect(() => {
    if (selectedId && selected.gap.id === selectedId) showEvidence();
  }, [selectedId]);
  return <article className="page review-page">
    <header className="review-intro">
      <p className="a-kicker">Fictional plan · Illustrative October invoice</p>
      <h1 ref={heading} tabIndex={-1}>Pickup payment review</h1>
      <p>A qualifying settled fill closes the agreed refill gap. Before paying a fee, the plan also checks the pharmacist’s signed record of the service.</p>
    </header>
    <div className="review-spread">
      <div>
        <h2 className="ledger-title">Refill gap reconciliation</h2>
        <p className="review-help">Select a member to inspect the evidence.</p>
        <table className="fee-ledger" ref={ledger}><thead><tr><th scope="col">Pickup</th><th scope="col">Staff entry</th><th scope="col">Gap outcome</th><th scope="col">Units</th></tr></thead>
          <tbody>{lines.map(line => <tr key={line.gap.id} className={selected === line ? 'is-selected' : ''}>
            <th scope="row"><a href={reviewHref(line.gap.id)} aria-label={'Inspect ' + line.gap.name}
              aria-current={selected === line ? 'true' : undefined} onClick={() => {
                if (selectedId === line.gap.id) showEvidence();
              }}>{line.gap.name}</a></th>
            <td>{line.signed ? 'Signed' : 'Missing'}</td><td><span className={'outcome-mark ' + (line.outcome === 'Confirmed fill' ? 'confirmed' : '')} aria-hidden="true" />{line.outcome}</td><td className="fee-units">{line.units}<small>{line.status}</small></td>
          </tr>)}</tbody>
          <tfoot><tr><th colSpan="3" scope="row">Billable pickup gaps</th><td className="fee-units">{units}</td></tr></tfoot>
        </table>
        <InvoiceTotal units={units} />
        <p className="review-note">The sample members are worked examples with synthetic later claims. Thomas uses the desk’s existing refill history and any pickup note saved in this browser.</p>
      </div>
      <Evidence line={selected} pickup={pickup} history={history} plan={data.plan} titleRef={evidence} backToLines={backToLines} />
    </div>
    <section className="review-limits">
      <h2>What the invoice establishes</h2>
      <p>The plan can spot-check the staff sign-in, note and encounter time against the source pharmacy entry. A signature attests to the service. A settled claim documents dispensing. Neither establishes what caused the refill or whether the patient took it.</p>
      <p>The pilot would compare year-end adherence with usual outreach. Earlier uncovered days remain in that calculation. These invoice examples show how the bill would be reviewed.</p>
      <a href="#/pharmacy?section=pilot">Read the pickup pilot terms</a>
    </section>
  </article>;
}
