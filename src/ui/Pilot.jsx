import React from 'react';

// How a plan would prove the desk works. No outcome claim is made before a pilot.
const CARDS = [
  {
    title: 'Recorded at the call',
    lines: ['Call outcome, including whether a reached member agreed to a fix', 'Barrier found when the pharmacist reaches the member'],
    note: 'Reopen a member in this browser to see the saved outcome. A pilot would also record which fix was offered and when follow-up is due.',
  },
  {
    title: 'Measured by the plan',
    lines: [
      'Share of assigned members whose refills cover at least 80% of treatment days by December 31',
      'Saves per 100 calls',
      "How often the desk's barrier guess matched what the pharmacist found",
      'How close the year-end projection came',
    ],
  },
  {
    title: 'Guardrails',
    lines: [
      "Both arms keep the plan's standard refill reminders",
      'Pharmacists can override the list',
      'No member is denied a clinical call',
      "Size it before the first call, from the plan's own prior-year rate for members like these",
    ],
  },
  {
    title: 'Decision',
    lines: [
      'Adopt the desk if its arm beats the current list by the margin set in advance',
      'If not, the barrier log shows whether the ranking or the fix fell short',
      'Calls in October, readout in February once December claims settle',
    ],
  },
];

function checked(market) {
  const c = market?.check;
  return [
    "PDC math matches CMS's own worked examples",
    'Cut points match the CMS 2027 data file on all six measures',
    c
      ? `Star logic gives CMS's published star on ${c.reproduced.toLocaleString()} of ${c.checked.toLocaleString()} real plan scores. The other ${c.heldAt2026} are plans CMS kept at their 2026 star under its disaster rule`
      : "Star logic checked against CMS's published stars",
    'Reads only claims a plan has on October 1',
    'Automated tests for each of these in the repo',
  ];
}

export default function Pilot({ data }) {
  const CHECKED = checked(data?.market);
  return (
    <div className="page pilot">
      <section className="hero small">
        <p className="a-kicker">Proposed call pilot</p>
        <h1>
          Which call list improves year-end refill coverage?
        </h1>
        <p className="lede">Give each arm the same call budget. Compare everyone assigned to the current list with everyone assigned to Stars Desk, including members the team never reaches.</p>
      </section>

      <ol className="pflow" aria-label="Pilot design">
        <li className="pstep">
          <span className="mono">Oct 1</span>
          <strong>Members who can still reach 80%</strong>
        </li>
        <li className="parrow" aria-hidden="true">→</li>
        <li className="pstep">
          <span className="mono">Randomize</span>
          <strong>Same calls per arm</strong>
        </li>
        <li className="parrow" aria-hidden="true">→</li>
        <li className="parms">
          <div className="pstep arm">
            <span className="mono">Arm A</span>
            <strong>The team's current list and script</strong>
          </div>
          <div className="pstep arm hot">
            <span className="mono">Arm B</span>
            <strong>Stars Desk list and matched fix</strong>
          </div>
        </li>
        <li className="parrow" aria-hidden="true">→</li>
        <li className="pstep">
          <span className="mono">Dec 31</span>
          <strong>Share reaching 80% coverage</strong>
        </li>
      </ol>

      <div className="pcards">
        {CARDS.map((c) => (
          <article key={c.title} className="mcard">
            <h3>{c.title}</h3>
            <ul className="plist">
              {c.lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
            {c.note && <p className="sub">{c.note}</p>}
          </article>
        ))}
      </div>

      <section className="checked" aria-label="Already checked">
        <h2>Already checked</h2>
        <ul>
          {CHECKED.map((c) => <li key={c}><span className="tick-mark" aria-hidden="true">✓</span>{c}</li>)}
        </ul>
        <p className="sub">
          During development a simulator checked the code's logic. Its effect sizes came from assumed call success rates, not measured ones, so none of them appear here as results.
        </p>
      </section>
    </div>
  );
}
