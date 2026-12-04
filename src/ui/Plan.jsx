import PaymentReviewLink from './PaymentReviewLink.jsx';
// The plan view: the measure closest to its next star, drawn against every real plan in CMS's 2027 ratings.
import React, { useState } from 'react';
import { starFor } from '../engine/measures.js';
import { ChartValues } from './ChartValues.jsx';
import { scoreValues } from './score-values.js';
import { PickupLink } from './FeaturedPickup.jsx';
import { Stars, Track } from './bits.jsx';
import { pointsToNextStar } from '../engine/market.js';
import { n, savesLine } from './shared.js';
import { dayLabel } from './format.js';

export function headline(measures) {
  // Lead with the measure closest to its next star.
  const open = measures.filter((m) => m.toNext > 0 && m.star < 5);
  open.sort((a, b) => a.toNext / a.weight - b.toNext / b.weight);
  return open[0];
}

export const LANE_ROWS = [
  { key: 'save', label: 'Call this month', tone: 'gold' },
  { key: 'prescriber', label: 'Ask the prescriber first', tone: 'slate' },
  { key: 'new-start', label: 'New starts, not counted yet', tone: 'teal' },
  { key: 'overflow', label: "At risk, past this month's calls", tone: 'gold', noLink: true },
  { key: 'onTrack', label: 'On track', tone: 'calm', noLink: true },
  { key: 'lost', label: 'Below 80% for good this year', tone: 'muted' },
  { key: 'notMeasured', label: 'Not in an adherence measure', tone: 'muted', noLink: true },
];

function CutChart({ m, hist, scenarioRate = m.rate, extra = 0 }) {
  const W = 640;
  const H = 312;
  const top = 48;
  const base = 240;
  const lo = 77.5;
  const hi = 98.5;
  const x = (v) => ((v - lo) / (hi - lo)) * W;
  const bars = hist.filter(([s]) => s > lo && s < hi);
  const most = Math.max(...bars.map(([, c]) => c));
  const bw = W / (hi - lo);
  const px = x(scenarioRate);
  const baselineX = x(m.rate);
  const total = hist.reduce((sum, [, count]) => sum + count, 0);
  const description = `${m.short} adherence. CMS 2027 scores for ${n(total)} contracts rated as Medicare Advantage drug plans and scored on this measure. Scores rounded to whole percentages, shown from 78% to 98%. `
    + (extra ? `Scenario with ${n(m.num + extra)} of ${n(m.den)} eligible members reaching 80% days covered, ${scenarioRate.toFixed(1)}% by December 31.`
      : `The synthetic plan projects ${m.rate.toFixed(1)}% by December 31.`);
  return (
    <ChartValues key={m.id} label={`Inspect ${m.short.toLowerCase()} scenario chart values`} items={scoreValues(m, bars, total, extra)}>
    <svg className="a-cut" viewBox={`-8 0 ${W + 16} ${H}`} role="img" aria-label={description}>
      {m.cut.map((c, i) => (
        <g key={c} className="cutline" data-mark={`cut-${i}`}>
          <rect x={x(c - 0.5) - 5} width="10" y={top - 8} height={base - top + 8} fill="transparent" />
          <line x1={x(c - 0.5)} x2={x(c - 0.5)} y1={top - 8} y2={base} />
          <text x={x(c - 0.5) + 5} y={top - 12} className="lablong">{i + 2} stars</text>
          <text x={x(c - 0.5) + 5} y={top - 12} className="labshort">{i + 2}★</text>
        </g>
      ))}
      {bars.map(([score, count]) => {
        const height = ((base - top - 24) * count) / most;
        const left = x(score - 0.5) + 1.5;
        const tone = score === Math.round(scenarioRate) ? 'b picked' : pointsToNextStar(m, score) === 1 ? 'b near' : 'b';
        return <g key={score} data-mark={`bar-${score}`}>
          <rect x={left} width={bw - 3} y={base - Math.max(24, height)} height={Math.max(24, height)} fill="transparent" />
          <rect x={left} width={bw - 3} y={base - height} height={height} className={tone} />
        </g>;
      })}
      <line x1="0" x2={W} y1={base} y2={base} className="axis" />
      {[78, ...m.cut, 98].map((t, i) => {
        const at = i === 0 || i === m.cut.length + 1 ? t : t - 0.5;
        // Labels within a point and a half of this plan's dot step aside on narrow screens.
        return <text key={t} x={x(at)} y={base + 18} className={Math.abs(at - scenarioRate) < 1.5 ? 'tickl neardot' : 'tickl'}>{t}%</text>;
      })}
      {extra > 0 && <circle className="baseline-dot" data-mark="baseline" cx={baselineX} cy={base} r="5" />}
      <g className="me" data-mark={extra ? "scenario" : "baseline"} style={{transform: `translateX(${px}px)`}}>
        <line x1={0} x2={0} y1={base} y2={top + 20} />
        <circle cx={0} cy={base} r="7" />
        <text x={-8} y={base + 56} textAnchor="end">{extra ? "Scenario" : "This plan"}, <tspan className="num">{scenarioRate.toFixed(1)}%</tspan></text>
      </g>
    </svg>
    </ChartValues>
  );
}

export default function Plan({ data, go, pickup }) {
  const [selected, setSelected] = useState(null);
  const [extra, setExtra] = useState(0);
  const h = data.measures.find(m => m.id === selected) || headline(data.measures) || data.measures[0];
  const scenarioRate = h ? 100 * (h.num + extra) / h.den : 0;
  const scenarioStars = h ? starFor(h, scenarioRate) : 0;
  const mk = data.market;
  const hm = h && mk?.measures[h.id];
  // Every bar is a share of all members, so lengths compare honestly.
  const max = data.plan.members;
  // The measure picker sits with the chart it changes. Without market data it stays under the copy.
  const measurePicker = h && (
    <div className="measure-controls">
      <label htmlFor="plan-measure">Adherence measure</label>
      <select id="plan-measure" value={h.id} onChange={event => { setSelected(event.target.value); setExtra(0); }}>
        {data.measures.map(m => <option key={m.id} value={m.id}>{m.short}</option>)}
      </select>
    </div>
  );
  return (
    <div className="page a-page">
      <section className="a-open plan">
        <div className="a-copy">
          <p className="a-kicker">Fictional plan <span>·</span> December 31 projection using 2027 cutoffs</p>
          {h ? <h1>{h.star === 5 ? `${h.short} is already at 5 stars` :
            scenarioStars > h.star ? `${h.short} adherence reaches ${scenarioStars} stars in this scenario` :
            `${h.toNext - extra} more ${h.toNext - extra === 1 ? 'member' : 'members'} would put ${h.short.toLowerCase()} adherence at ${h.star + 1} stars`}</h1> : <h1>No adherence scores are available</h1>}
          {h && <p className="a-stand">For {n(h.num)} of {n(h.den)} eligible members, the model projects that refills cover at least 80% of their treatment days by December 31.</p>}
          {pickup && <div className="a-actions pickup-entry"><PickupLink className="a-primary" row={pickup} /><PaymentReviewLink /></div>}
          {h && <p className="a-why">CMS weights each refill measure 1 in the 2028 ratings these 2026 fills feed, and 3 again from 2029. The proposed pickup fee requires enrollment, a signed service and a qualifying settled fill. The pilot compares year-end coverage with usual outreach.</p>}
          {!hm && measurePicker}
        </div>
        {h && hm && (
          <figure className="a-fig">
            <figcaption>
              <strong>{h.label}: {n(hm.plans)} contracts scored on this measure</strong>
              <p className="chart-scale"><a href={mk.source.page}>CMS 2027 Star Ratings</a> for contracts rated as Medicare Advantage drug plans · Rounded to whole percentages, 78% to 98% shown.</p>
              <ul className="score-key" aria-label="Score chart key">
                <li><i className="near-key" aria-hidden="true" />One point below a cut</li>
                <li><i className="score-dot" aria-hidden="true" />{extra ? 'Scenario score' : 'December 31 projection'}</li>
                {extra > 0 && <li><i className="baseline-key" aria-hidden="true" />Baseline projection</li>}
              </ul>
            </figcaption>
            {measurePicker}
            <CutChart m={h} hist={hm.hist} scenarioRate={scenarioRate} extra={extra} />
            {h.toNext > 0 && <details className="cut-scenario" key={h.id} onToggle={event => { if (!event.currentTarget.open) setExtra(0); }}>
              <summary><span className="chev" aria-hidden="true" />What if more members reach 80%?</summary>
              <label htmlFor="extra-members">Additional members reaching 80% days covered <output htmlFor="extra-members">+{extra}</output></label>
              <input id="extra-members" type="range" min="0" max={h.toNext} value={extra} onChange={event => setExtra(Number(event.target.value))} />
              <div className="cut-ends"><button type="button" aria-pressed={extra === 0} onClick={() => setExtra(0)}>Baseline</button><button type="button" aria-pressed={extra === h.toNext} onClick={() => setExtra(h.toNext)}>Reach the next cut</button></div>
              <p role="status"><strong>{scenarioRate.toFixed(1)}% · {scenarioStars} stars</strong> with {n(h.num + extra)} of {n(h.den)} eligible members reaching the threshold.</p>
              <p className="a-src">This month’s call list includes {n(h.onList)} members who could still reach 80%. At pickup, the pharmacist can ask whether a longer supply would help.</p>
            </details>}
          </figure>
        )}
        {h && hm && (
          <p className="market-fact">
            <strong>{mk.oneAway} of {mk.plans}</strong>
            <span>contracts CMS rated as Medicare Advantage drug plans and scored on at least one refill measure had a rounded score one percentage point below a published score cutoff. This count uses the 2027 cutoffs before contract-specific exceptions. Bonus eligibility depends on the overall rating.</span>
          </p>
        )}
      </section>

      <section className="a-multi">
        <div className="a-sechead">
          <h2>Refill projections and safety findings</h2>
          <p>The bars show 2027 Medicare Advantage drug plan scores. The dots show the fictional plan. Stars show where each dot falls against the published cutoffs.</p>
          <ul className="score-key" aria-label="Measure strip key">
            <li><i className="cut-key" aria-hidden="true" />Star cut point</li>
            <li><i className="plan-key" aria-hidden="true" />Fictional plan</li>
          </ul>
        </div>
        <div className="a-grid">
          {[...data.measures, ...data.safetyMeasures].map((m) => {
            const safety = data.safetyMeasures.includes(m);
            return (
              <article key={m.id} className="a-tile">
                <header>
                  <h3>{m.short}</h3>
                  <Stars n={m.star} size={13} />
                </header>
                <p className="a-tmeta"><span className="num">{m.rate.toFixed(1)}%</span> · {safety ? `Through ${dayLabel(data.plan.asOf - 1)}` : 'Dec 31 projection'}{!m.higherIsBetter ? ' · lower is better' : ''}</p>
                <Track m={m} hist={mk?.measures[m.id]?.hist} />
                <footer>
                  {safety ? <span>{n(m.num)} of {n(m.den)} eligible members {m.id === 'D11' ? 'had a statin fill' : 'had at least 30 days of overlap'}</span> : <span>{savesLine(m, false)}</span>}
                  <button className="a-link" onClick={() => (safety ? go('safety', { measure: m.id }) : go('list', { measure: m.id }))}>{safety ? 'Faxes' : 'Members'}</button>
                </footer>
              </article>
            );
          })}
        </div>
      </section>

      <section className="a-lanes">
        <div className="a-sechead">
          <h2>Where the {n(data.plan.members)} members stand</h2>
        </div>
        <ul>
          {LANE_ROWS.map((l) => (
            <li key={l.key}>
              <button disabled={l.noLink} onClick={() => go('list', { lane: l.key })}>
                <span className="lname">{l.label}</span>
                <span className={`lbar ${l.tone}`}><span style={{ width: `${Math.min(100, (100 * (data.laneCounts[l.key] || 0)) / max)}%` }} /></span>
                <span className="num">{n(data.laneCounts[l.key])}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <dl className="measure-notes">
        <dt>Adherence</dt><dd>December 31 projections use each member’s refill pattern through September 30. A pilot would test that assumption.</dd>
        <dt>Safety</dt><dd>Part-year rates through September 30.</dd>
        <dt>Cut points</dt><dd>The 2027 CMS cut points stand in for the 2028 ratings this year’s data feeds.</dd>
        <dt>Weights</dt><dd>Each adherence measure carried a weight of 3 in the 2027 ratings. In the 2028 ratings, their first year with risk adjustment, CMS weights them 1. The weight returns to 3 from 2029. For contracts serving only Puerto Rico it is zero. <a href="https://www.govinfo.gov/content/pkg/FR-2023-04-12/html/2023-07115.htm">CMS final rule, 88 FR 22268</a> <a href="https://www.cms.gov/files/document/2027-star-ratings-technical-notes.pdf#page=146">2027 measure weights</a></dd>
        <dt>Bonus check</dt><dd>Established Medicare Advantage contracts generally need four stars overall for the quality bonus to raise their payment benchmark. Before pricing that possibility, rerun your overall rating with this measure one star higher and every other measure fixed. <a href="https://www.medpac.gov/wp-content/uploads/2026/03/Mar26_Ch12_MedPAC_Report_To_Congress_SEC.pdf">MedPAC quality bonus rules</a></dd>
      </dl>
    </div>
  );
}
