import PaymentReviewLink from './PaymentReviewLink.jsx';
import React, { useEffect, useRef } from 'react';
import PickupDocumentation from './PickupDocumentation.jsx';
import { dayLabel, firstName } from './format.js';
import { markShowcaseReady } from './showcase.js';

const FEATURED_MEMBER = 'M-22666';
export const PICKUP_HREF = `#/pharmacy?pickup=${FEATURED_MEMBER}`;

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

export function PickupEncounter({ row, member, store, plan, showcase = false }) {
  const heading = useRef(null);
  const name = firstName(row.name);
  const history = member?.measures.find(m => m.drug === row.drug);
  const lastFill = history?.fills.at(-1);
  const earlierGap = history?.state === 'open' && history.segments.length > 1;
  const statin = row.actions.find(action => action.measure === 'D11');
  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);
  useEffect(() => (showcase ? markShowcaseReady() : undefined), [showcase]);
  return (
    <article className="page pickup-encounter">
      <header className="a-copy">
        <p className="a-kicker">Fictional pickup <span>·</span> {dayLabel(row.next)} <span>·</span> {store}</p>
        <h1 ref={heading} tabIndex={-1}>{row.name}’s pickup</h1>
        <p className="a-stand">{name} is due for {row.drug} today.{earlierGap && ' Earlier fills left days without supply.'}</p>
      </header>
      <div className="pickup-columns">
        <PickupDocumentation row={row} history={history} plan={plan} showcase={showcase} />
        <div className="pickup-side">
          <p className="pickup-pays">The plan would pay the pharmacy only when later claims show the agreed refill gap closed.</p>
          <details className="pickup-more pickup-payment">
            <summary><span className="chev" aria-hidden="true" />What would the plan pay for?</summary>
            <p>It would check the fill date and days supplied.</p>
            <p>The pilot would compare pickup help with usual outreach and count how many members in each group have refills covering at least 80% of their treatment days by December 31.</p>
            <p>CMS weights each annual refill measure 1 in the 2028 ratings and 3 again from 2029. The overall rating determines bonus eligibility. A single refill earns no quality bonus.</p>
            <div className="a-actions"><PaymentReviewLink gapId={row.id} /><a href="#/pharmacy?section=pilot">Read the pickup pilot terms</a></div>
          </details>
          <details className="pickup-more pickup-record">
            <summary><span className="chev" aria-hidden="true" />View the pickup record</summary>
            <p><strong>Imported claims through {dayLabel(plan.asOf - 1)}</strong></p>
            {lastFill && <p>Last {row.drug} fill on {dayLabel(lastFill[0])} for {lastFill[1]} days. The diabetes adherence record shows {history.covered} covered days over {history.periodDays - (plan.yearDays - plan.asOf)} eligible treatment days through {dayLabel(plan.asOf - 1)}.</p>}
            <a href={`#/list?member=${encodeURIComponent(row.id)}`}>Open {name}’s plan call record</a>
            {statin && <p><strong>{statin.label}.</strong> {statin.action}</p>}
          </details>
          <a className="pickup-schedule" href="#/pharmacy">Full pickup schedule</a>
        </div>
      </div>
    </article>
  );
}
