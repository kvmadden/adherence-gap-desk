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
      'For each arm, divide members reaching 80% coverage on their assigned measure by all members assigned to that arm. Include missed calls and declined offers.',
      'Call attempts and members reached in each arm',
      'Among members who report a barrier, compare their answers with the predicted barrier',
      'Compare the baseline projection with year-end claims in the usual-outreach arm',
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
      'Before calling, agree on the smallest improvement worth the cost. Compare the difference between arms and its uncertainty with that target.',
      'Review call attempts and reported barriers to choose what to test next.',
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
          Does Adherence Gap Check outreach improve year-end refill coverage?
        </h1>
        <p className="lede">Choose one qualifying refill measure per member before random assignment. Give both arms the same call budget and compare usual outreach with the Adherence Gap Check call list and script.</p>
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
            <strong>Adherence Gap Check list and matched fix</strong>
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
