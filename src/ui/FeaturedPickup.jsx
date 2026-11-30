import React, { useEffect, useRef, useState } from 'react';
import { dayLabel, firstName } from './format.js';

const FEATURED_MEMBER = 'M-22666';
const PICKUP_HREF = `#/pharmacy?pickup=${FEATURED_MEMBER}`;

export function featuredPickup(pharmacy) {
  for (const day of pharmacy?.week || []) {
    const row = day.rows.find(member => member.id === FEATURED_MEMBER);
    if (row) return row;
  }
}

export function PickupLink({ row, className }) {
  if (row?.id !== FEATURED_MEMBER) return null;
  return <a className={className} href={PICKUP_HREF}>Open {firstName(row.name)}’s pickup</a>;
}

export function PickupEncounter({ row, member, store }) {
  const heading = useRef(null);
  const [supply, setSupply] = useState(null);
  const name = firstName(row.name);
  const history = member?.measures.find(m => m.drug === row.drug);
  const lastFill = history?.fills.at(-1);
  const earlierGap = history?.state === 'open' && history.segments.length > 1;
  const statin = row.actions.find(action => action.measure === 'D11');
  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  return (
    <article className="page pickup-encounter">
      <header className="a-copy">
        <p className="a-kicker">Fictional pickup <span>·</span> {dayLabel(row.next)} <span>·</span> {store}</p>
        <h1 ref={heading} tabIndex={-1}>{row.name}’s pickup</h1>
        <p className="a-stand">{name} is due for {row.drug} today.{earlierGap && ' Earlier fills left days without supply.'}</p>
      </header>
      <div className="pickup-columns">
        <section className="pickup-question">
          <h2>“How are monthly trips working for you?”</h2>
          <fieldset>
            <legend>Try either answer from {name}.</legend>
            {[[30, '“I’d like to keep 30 days.”'], [90, '“Could you ask for 90 days?”']].map(([days, answer]) => (
              <label key={days}>
                <input type="radio" name="supply" checked={supply === days} onChange={() => setSupply(days)} />
                {answer}
              </label>
            ))}
          </fieldset>
          <div className="pickup-response" role="status">
            {supply === 30 && <p>Keep his 30-day refill schedule. Offer auto-refill only if he wants it.</p>}
            {supply === 90 && <p>Offer to request a 90-day prescription from his prescriber. Keep the current schedule unless the prescriber authorizes a change. Ask separately about auto-refill.</p>}
          </div>
        </section>
        <section className="pickup-payment">
          <h2>What would the plan pay for?</h2>
          <p>The plan would pay the pharmacy only when later claims show the agreed refill gap closed. It would check the fill date and days supplied.</p>
          <p>The pilot would compare pickup help with usual outreach and count how many members in each group have refills covering at least 80% of their treatment days by December 31.</p>
          <p>Annual refill measures count triple for most Medicare Advantage drug contracts. The overall rating determines bonus eligibility. A single refill earns no quality bonus.</p>
          <a href="#/pharmacy?section=pilot">Read the pickup pilot terms</a>
        </section>
      </div>
      <details className="pickup-record">
        <summary>View the pickup record</summary>
        {lastFill && <p>Last {row.drug} fill on {dayLabel(lastFill[0])} for {lastFill[1]} days. The diabetes adherence record shows {history.covered} covered days through the last claims update.</p>}
        {statin && <p><strong>{statin.label}.</strong> {statin.action}</p>}
      </details>
      <a className="pickup-schedule" href="#/pharmacy">Full pickup schedule</a>
    </article>
  );
}
