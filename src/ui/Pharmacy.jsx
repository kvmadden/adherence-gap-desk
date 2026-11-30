import PaymentReviewLink from './PaymentReviewLink.jsx';
// The store view: one store's next 30 days of gap members at the counter, and how the whole synthetic plan
// next meets a pharmacy. Synthetic data only.
import React, { useEffect, useState } from 'react';
import { PickupLink } from './FeaturedPickup.jsx';
import { ChartValues } from './ChartValues.jsx';
import { dayLabel } from './format.js';
import { REACH, n, dayFull, weekday } from './shared.js';

const PHARMACY = '/pharmacy';
const PHARMACY_PILOT = `${PHARMACY}?section=pilot`;

export function PharmacyPilotLink() {
  return <a href={`#${PHARMACY_PILOT}`}>Pharmacy encounter pilot</a>;
}

export const ORDER = ['D08', 'D09', 'D10', 'D11', 'D12', 'D13'];
export const LABEL = { D08: 'Diabetes adherence', D09: 'Blood pressure adherence', D10: 'Statin adherence', D11: 'Statin use in diabetes', D12: 'Opioid with benzodiazepine', D13: 'Two anticholinergics' };
export const AT_COUNTER = {
  D08: 'The call list fix, offered at pickup: 90 days, synced refills or a cost check',
  D09: 'The call list fix, offered at pickup',
  D10: 'The call list fix, offered at pickup',
  D11: 'Offer a prescriber review of statin use',
  D12: 'Safety fax to the prescriber. Naloxone offer at pickup',
  D13: 'Safety fax to the prescriber with a non-anticholinergic option',
};
const PILOT_STEPS = [
  { title: 'Before pickup', lines: ['Agree on which refill gaps qualify for payment.', 'The plan would share the measure, last fill and days to spare, and identify members its own team will contact.'] },
  { title: 'At the counter', lines: ['Ask what got in the way of the refill. Offer a fix the member wants and record their choice.', 'Contact the prescriber if that choice needs a new prescription.'] },
  { title: 'Proposed payment terms', lines: ['The plan would pay for a gap closure only after later claims confirm it.', 'Check the next fill date and days supplied against the agreed refill gap.', 'For statin use in diabetes, check separately for a statin fill during the measurement year.'] },
];

const COLS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// One square per member, filled row by row in reach order.
export function Units({ plan, cols, cell = 9, gap = 2, className }) {
  const order = REACH.flatMap((s) => Array(plan[s.key]).fill(s));
  const rows = Math.ceil(order.length / cols);
  const step = cell + gap;
  const W = cols * step - gap;
  const H = rows * step - gap;
  return (
    <svg className={`a-units ${className}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={REACH.map((s) => `${plan[s.key]} ${s.label}`).join('. ')}>
      {order.map((segment, i) => (
        <rect key={i} x={(i % cols) * step} y={Math.floor(i / cols) * step} width={cell} height={cell} data-mark={segment.key} className={`u ${segment.tone}`} />
      ))}
    </svg>
  );
}

// The counter window as a month calendar. Darker days have more gap members due. This week's days can be picked.
export function Calendar({ month, week, day, setDay, asOf }) {
  const most = Math.max(1, ...month.map((d) => d.count));
  const lead = (weekday(month[0].day) + 6) % 7; // Monday first
  const cells = [...Array(lead).fill(null), ...month];
  while (cells.length % 7) cells.push(null);
  const pickable = new Set(week.map((w) => w.day));
  return (
    <div className="c-cal">
      <div className="c-calhead">{COLS.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="c-calgrid">
        {cells.map((d, i) => {
          if (!d) return <span key={i} className="c-cell empty" />;
          const shade = d.count ? 0.12 + (0.88 * d.count) / most : 0;
          const dark = shade > 0.55;
          const inner = (
            <>
              <span className="c-date">{d.day === asOf ? 'Today' : dayLabel(d.day)}</span>
              <span className="c-n num">{d.count || ''}</span>
            </>
          );
          const style = { '--shade': shade };
          return pickable.has(d.day) ? (
            <button key={i} className={`c-cell pick${dark ? ' dark' : ''}${d.day === day ? ' on' : ''}`} style={style} onClick={() => setDay(d.day)} aria-controls="daily-pickups" aria-pressed={d.day === day} aria-label={`${dayLabel(d.day)}: ${d.count} gap members due`}>{inner}</button>
          ) : (
            <span key={i} className={`c-cell${dark ? ' dark' : ''}`} style={style}>{inner}</span>
          );
        })}
      </div>
    </div>
  );
}

function PickupRow({ row }) {
  return (
    <tr>
      <th scope="row"><strong>{row.name}</strong><span>Picking up {row.drug}</span><PickupLink row={row} /></th>
      <td>{row.actions.map((a) => <p key={a.measure}><span>{a.label}</span>{a.action}</p>)}</td>
    </tr>
  );
}

function PickupTable({ picked, asOf }) {
  const [expanded, setExpanded] = useState(false);
  const previewSize = 6;
  const extra = picked.rows.slice(previewSize);
  return (
    <table className="a-pickups">
      <caption id="pickup-day">{dayFull(picked.day, asOf)}: {picked.count} gap members due to pick up</caption>
      <tbody>
        {picked.rows.slice(0, previewSize).map((r) => <PickupRow key={r.id} row={r} />)}
      </tbody>
      {extra.length > 0 && <>
        <tbody><tr><td colSpan="2">
          <button type="button" className="link" aria-expanded={expanded} aria-controls="additional-pickups" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Hide additional pickups' : `Show ${extra.length} more pickup${extra.length === 1 ? '' : 's'}`}
          </button>
        </td></tr></tbody>
        <tbody id="additional-pickups" hidden={!expanded}>
          {extra.map((r) => <PickupRow key={r.id} row={r} />)}
        </tbody>
      </>}
    </table>
  );
}

export default function Pharmacy({ data, section, pickup }) {
  const ph = data.pharmacy;
  const asOf = data.plan.asOf;
  const [day, setDay] = useState(ph.week[0]?.day);
  const picked = ph.week.find((w) => w.day === day);
  const targetId = section === 'pilot' ? PHARMACY_PILOT : PHARMACY;
  useEffect(() => {
    // The desk loads asynchronously on direct entry and stays mounted between sections.
    const target = document.getElementById(targetId);
    target.focus({ preventScroll: true });
    target.scrollIntoView();
  }, [targetId]);
  return (
    <div className="page store">
      <section className="a-open f-open" id={PHARMACY} tabIndex={-1} aria-labelledby="pharmacy-overview-title">
        <div className="a-copy">
          <p className="a-kicker">{ph.store}</p>
          <h1 id="pharmacy-overview-title">{ph.reach.counter} members have a refill due here in the next 30 days</h1>
          <p className="a-stand">Each has a refill or safety issue to review. If monthly trips make refills hard, ask whether the member prefers a 30- or 90-day supply.</p>
          <p className="a-why">The plan would pay the pharmacy for agreed refill gaps that later claims confirm were closed. One paid claim shows dispensing. The pilot would test whether pickup help improves coverage over the year.</p>
          <div className="a-actions pickup-entry"><PickupLink row={pickup} className="a-primary" /><PharmacyPilotLink /></div>
        </div>
        <figure className="a-fig f-cal">
          <figcaption>
            <strong>Refills due from members with an open gap in the 30 days starting {dayLabel(asOf)}</strong>
            <span>Darker days have more refills due. Pick a day this week to see what to ask at pickup.</span>
            {picked && <span className="pickup-cue" role="status">{dayLabel(day)} pickups start with {picked.rows[0].drug}.</span>}
          </figcaption>
          <Calendar month={ph.month || []} week={ph.week} day={day} setDay={setDay} asOf={asOf} />
        </figure>
      </section>

      {picked && (
        <section id="daily-pickups" className="a-store f-day" aria-labelledby="pickup-day">
          <PickupTable key={day} picked={picked} asOf={asOf} />
        </section>
      )}

      <section className="a-store f-units">
        <div className="a-sechead">
          <h2>Across the synthetic plan, how {n(ph.planMembersWithGaps)} gap members next meet a pharmacy</h2>
        </div>
        <figure className="reach-figure">
          <ChartValues label="Inspect pharmacy reach groups" items={REACH.map(group => ({
            key: group.key, label: group.short,
            text: n(ph.plan[group.key]) + ' of ' + n(ph.planMembersWithGaps) + ' synthetic members with an open gap.',
          }))}>
            <Units plan={ph.plan} cols={40} className="wide" />
            <Units plan={ph.plan} cols={34} className="narrow" />
          </ChartValues>
          <figcaption>
            <p className="unit-count">Each square is one member.</p>
            <ul className="reach-key" aria-label="Members by next pharmacy contact">
              {REACH.map(group => (
                <li key={group.key}>
                  <i data-group={group.key} aria-hidden="true" />
                  <strong>{n(ph.plan[group.key])}</strong>
                  <span className="reach-label">{group.label}</span>
                </li>
              ))}
            </ul>
            <p className="reach-source">Based on synthetic claims through September 30. A plan can calculate these counts from its own claims.</p>
          </figcaption>
        </figure>
      </section>

      <section className="a-deal">
        <h2 id={PHARMACY_PILOT} tabIndex={-1}>Pharmacy encounter pilot</h2>
        <p className="lede">In October, randomly assign members with an open adherence gap and a refill due at this store to two groups. Both receive the plan's usual outreach. Only the second group gets a pickup flag so the pharmacist can offer help at the counter.</p>
        <div className="a-cols">
          {PILOT_STEPS.map((c) => (
            <div key={c.title}>
              <h3>{c.title}</h3>
              <ul>{c.lines.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          ))}
        </div>
        <h3>How the plan would verify a pickup</h3>
        <p className="lede">The pilot would tie each dated pickup entry to the pharmacist’s staff sign-in and the member’s flagged refill. The entry documents the conversation even when the member keeps 30 days. The pharmacy records any prescriber contact separately. A claim can substantiate a later fill. Only the pickup entry documents the service.</p>
        <p className="lede">Before the pilot, agree on the fill window and days of supply needed for each eligible gap. The plan reviewer would match the same enrolled member, medicine and measure to a settled fill in that window. Exclude reversed claims and check the days supplied. Keep the gap pending while evidence is missing. If no fill qualifies when the window closes, record it as unmatched.</p>
        <p className="lede">Count a qualifying fill once per agreed gap. Link its claim identifier to that gap so repeat contacts, duplicate claims or a resubmitted file cannot earn another fee. Reconcile later reversals. Earlier days without supply stay in the annual adherence calculation.</p>
        <div className="a-actions"><PaymentReviewLink /></div>
        <h3>February readout</h3>
        <p className="lede">Once December claims settle, compare the share reaching 80% coverage in each group. Count everyone as assigned, including missed pickups. If pickup help beats usual outreach, calculate the extra cost per additional member reaching 80%, including pharmacy fees. Review pharmacist minutes and pickup waits in both groups before expanding.</p>
      </section>

      <details className="a-more">
        <summary><span className="chev" aria-hidden="true" />Who one store can reach, by measure<span className="show">Show</span><span className="hide">Hide</span></summary>
        <table className="a-reach">
          <thead><tr><th>Gap</th><th className="r">Counter</th><th className="r">Phone</th><th className="r">Elsewhere</th><th>What the store does</th></tr></thead>
          <tbody>
            {ORDER.filter((m) => ph.byGap[m]).map((m) => {
              const g = ph.byGap[m];
              return <tr key={m}><th scope="row">{LABEL[m]}</th><td className="r num" data-k="counter">{g.counter}</td><td className="r num" data-k="phone">{g.phone}</td><td className="r num q" data-k="elsewhere">{g.elsewhere}</td><td>{AT_COUNTER[m]}</td></tr>;
            })}
          </tbody>
        </table>
      </details>
    </div>
  );
}
