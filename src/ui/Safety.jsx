import React, { useMemo, useState } from 'react';
import { Chip } from './bits.jsx';

const ISSUE = {
  D11: (d) => `Filling ${d.drug} for diabetes with no statin this year.`,
  D12: (d) => `Filling ${d.opioid} and ${d.benzo} together, ${d.overlap} overlapping days so far.`,
  D13: (d) => `Filling ${d.drugs.join(' and ')}, both strongly anticholinergic, ${d.overlap} overlapping days so far.`,
};
const ASK = {
  D11: () => 'Consider a moderate-intensity statin if there is no contraindication. The ADA Standards of Care recommend one for people with diabetes aged 40 to 75, in addition to lifestyle therapy.',
  D12: () => 'Consider whether both are still needed, a gradual benzodiazepine taper if appropriate, and a naloxone prescription. The CDC 2022 opioid guideline advises caution with this combination.',
  D13: (d) => {
    const bladder = ['oxybutynin', 'tolterodine'];
    if (d.drugs.filter((x) => bladder.includes(x)).length >= 2) {
      return 'Two bladder antimuscarinics together is duplicate therapy. Consider stopping one, or switching to mirabegron, which is not anticholinergic.';
    }
    return d.suggestions.map((s) => `${cap(s.drug)}: ${s.text}`).join(' ');
  },
};
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const SEVERITY = { D12: 3, D13: 2, D11: 1 };
const LABEL = { D11: 'Diabetes, no statin (SUPD)', D12: 'Opioid with benzo (COB)', D13: 'Two anticholinergics (Poly-ACH)' };
const SHORT_ISSUE = { D11: 'Diabetes with no statin', D12: 'Opioid and benzodiazepine overlap', D13: 'Two anticholinergics' };
const TONE = { D11: 'gold', D12: 'brick', D13: 'slate' };

const patientCount = items => new Set(items.map(item => item.member)).size;

export default function Safety({ data }) {
  const [i, setI] = useState(0);
  const [queued, setQueued] = useState({});
  // Most serious first: opioid with benzo, then anticholinergic burden, then missing statins.
  const faxes = useMemo(() => [...data.faxes].sort((a, b) => {
    const score = (f) => f.items.reduce((s, it) => s + SEVERITY[it.measure] * 10, 0) + f.items.length;
    return score(b) - score(a);
  }), [data]);
  const fax = faxes[i];
  const totals = useMemo(() => {
    const t = { D11: 0, D12: 0, D13: 0 };
    for (const f of data.faxes) for (const it of f.items) t[it.measure]++;
    return t;
  }, [data]);
  const findings = Object.values(totals).reduce((a, b) => a + b, 0);
  const members = patientCount(faxes.flatMap(f => f.items));
  return (
    <div className="page safety">
      <section className="hero small">
        <h1>
          The top {data.faxes.length} prescribers have {findings} findings for <span className="hl">{members} {members === 1 ? 'patient' : 'patients'}</span>.
        </h1>
        <p className="lede">One fax per prescriber, with the patient, the issue and one ask. Most serious first.</p>
        <div className="chips">
          {data.safetyMeasures.map((m) => (
            <Chip key={m.id} tone={TONE[m.id]}>{LABEL[m.id]} <span className="mono">{totals[m.id]}</span></Chip>
          ))}
        </div>
      </section>
      <div className="split">
        <ol className="rows">
          {faxes.map((f, k) => {
            const patients = patientCount(f.items);
            const unit = patients === 1 ? 'patient' : 'patients';
            return (
              <li key={f.prescriber.id}>
                <button className={k === i ? 'row on' : 'row'} aria-label={`Open safety fax for ${f.prescriber.name}, ${patients} ${unit}${queued[f.prescriber.id] ? ', queued' : ''}`} aria-describedby={`issues-${f.prescriber.id}`} onClick={() => setI(k)}>
                  <span className="who">
                    <strong>{f.prescriber.name}</strong>
                    <span className="sub">{f.prescriber.practice}</span>
                    <span className="safety-issues" id={`issues-${f.prescriber.id}`}>{data.safetyMeasures.map(m => {
                      const count = f.items.filter(item => item.measure === m.id).length;
                      return count > 0 && <span key={m.id}><i aria-hidden="true" className={`sdot ${TONE[m.id]}`} />{count} {SHORT_ISSUE[m.id]}</span>;
                    })}</span>
                  </span>
                  <span className="when">
                    <span className="mono">{patients}</span>
                    <span className="sub">{queued[f.prescriber.id] ? 'queued' : unit}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <section className="detail faxwrap">
          {fax && (
            <>
              <button className="primary" onClick={() => setQueued({ ...queued, [fax.prescriber.id]: true })} disabled={queued[fax.prescriber.id]}>
                {queued[fax.prescriber.id] ? 'In the fax queue' : 'Add to fax queue'}
              </button>
              <div className="fax">
                <div className="faxtop">
                  <span className="mono">FAX</span>
                  <span className="mono">Page 1 of 1</span>
                </div>
                <dl>
                  <dt>To</dt><dd>{fax.prescriber.name}, {fax.prescriber.practice}</dd>
                  <dt>From</dt><dd>Clinical pharmacy team, {data.plan.name} (synthetic)</dd>
                  <dt>Re</dt><dd>{patientCount(fax.items)} of your patients, medication safety review</dd>
                </dl>
                <p>We reviewed pharmacy claims for your patients in our plan. Each item below is a suggestion for your judgment. Please reply on this sheet or call us.</p>
                <ol className="faxitems">
                  {[...fax.items].sort((a, b) => SEVERITY[b.measure] - SEVERITY[a.measure]).map((it) => (
                    <li key={it.member + it.measure}>
                      <p><b>{it.name}</b>, {it.age}. {ISSUE[it.measure](it.detail)}</p>
                      <p className="ask">{ASK[it.measure](it.detail)}</p>
                      <p className="reply mono">[ ] Will change   [ ] Keep as is, reason: ________</p>
                    </li>
                  ))}
                </ol>
                <p className="refs">References: ADA Standards of Care in Diabetes, section 10. CDC Clinical Practice Guideline for Prescribing Opioids for Pain, 2022. American Geriatrics Society Beers Criteria, 2023.</p>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
