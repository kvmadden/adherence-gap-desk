# Adherence Gap Check

Case study: [kvmadden.com/stars](https://kvmadden.com/stars) · [Open the fictional desk](https://kvmadden.com/demos/stars-desk/#/plan)

## Explore the demo

Start with the [Plan](https://kvmadden.com/demos/stars-desk/#/plan) to see the refill projections. Open the [Call list](https://kvmadden.com/demos/stars-desk/#/list) to see how the desk prioritizes a possible intervention. In [Pharmacy](https://kvmadden.com/demos/stars-desk/#/pharmacy), open the featured fictional pickup to explore the documentation and payment review. The [Call pilot](https://kvmadden.com/demos/stars-desk/#/pilot) explains how the team would test whether the approach works.

The demo uses fictional member records and public CMS plan statistics. Do not enter real patient information. No pickup in the demo establishes a real service payment or a measured improvement in adherence.

A Medicare Part D Stars desk for a Medicare Advantage pharmacy team. It connects a year-end refill projection to a practical question at pickup, such as whether the member prefers a 30- or 90-day supply.

In CMS’s published 2027 ratings, 385 of 567 contracts that CMS rated as Medicare Advantage drug plans and scored on adherence were one percentage point below a published score cutoff on at least one refill measure, before contract-specific exceptions. These measures carried a weight of 3 in 2027. CMS weights them 1 in the 2028 ratings, which 2026 fills feed, and 3 again from 2029. A higher measure star can leave the overall rating unchanged. Established Medicare Advantage contracts generally need four stars overall for a quality bonus to raise their Medicare payment benchmark. [CMS data tables](https://www.cms.gov/medicare/health-drug-plans/part-c-d-performance-data) · [Weights and bonus rules](docs/SOURCES.md#measure-rules-weights-and-cut-points)

![Score distributions for the three adherence measures among contracts CMS rated as Medicare Advantage drug plans, with the fictional plan marked by a dot](docs/img/real-plans.png)

The members and claims are a synthetic plan of 6,000 members. No real member or claim data is used. Measure rules, weights and cut points come from the CMS 2027 Star Ratings Technical Notes, and real plan scores from CMS's public 2027 data tables ([docs/SOURCES.md](docs/SOURCES.md)).

![Diabetes adherence projection beside the CMS score distribution and the control for reaching the next star](docs/img/plan.png)

## What it does

- **Plan.** Projects three year-end adherence rates from refill patterns and shows three safety measure rates observed through September 30. The 2027 cut points serve as a reference for the 2026 measurement year. Bars behind each measure show scores for contracts CMS rated as Medicare Advantage drug plans in 2027, with contracts one percentage point from the next cut point in gold.
- **Call list.** For each member it shows days covered so far, how many more days they can miss and still reach 80%, the last day to refill, a likely barrier read from the claims and the fix to offer (a 90-day supply with auto-refill, one pharmacy with synced dates, a lower-cost option and an Extra Help check, or a clinical call about side effects). One call covers every adherence drug the member takes. It picks members a call can still help, then orders them by who has the least time to spare.
- **Judgment lanes.** Members who cannot reach 80% this year, new starts with one fill (a second fill adds them to the measure, so clinical need decides), and members whose claims show a therapy change (ask the prescriber, do not push a refill).
- **Safety faxes.** Statin use in diabetes, opioids with benzodiazepines and two anticholinergics, grouped into one fax per prescriber with a specific ask and references.
- **Pharmacy.** The calendar shows refills due and questions to raise if the member comes in. On October 2, the glimepiride pickup has two separate prompts. Ask which refill length the member prefers. Ask whether they want a prescriber review for a statin. The proposed pilot would check later claims for days covered and, separately, for a statin fill.
- **January changes.** Members hit by the plan's 2027 formulary changes, who has no room for a gap, a pharmacist switch note for the prescriber and a member letter held to a sixth grade reading level.
- **Cut-point and shrinkage estimator (`src/engine/cutpointSimulation.js`).** Implements CMS Part D Technical Notes Tukey outer-fence outlier deletion (`[Q1 - 3*IQR, Q3 + 3*IQR]` with SAS `PCTLDEF=5` quartiles), exact dynamic-programming minimum within-cluster variance 5-star partitioning (`2` to `5` star cut points with optional 5-point bidirectional guardrails), Empirical-Bayes Beta-Binomial reliability shrinkage for small-enrollment contracts, and analytical star-threshold crossover probabilities paired with member days-covered gap budgets.

![Call list with one member's coverage, days to spare, barrier and fix](docs/img/call-list.png)

![Sunrise Pharmacy’s refill calendar with October 2 selected and glimepiride first on the pickup list](docs/img/pharmacy.png)

## What's checked

- **PDC math.** Same-ingredient overlapping fills shift forward, different ingredients do not, and inpatient and SNF stay days leave both sides. The engine matches the worked examples in CMS's Attachment L (`tests/pdc.test.js`).
- **Measure rules.** Denominators, exclusions, cut points, rounding and weights follow the CMS 2027 Technical Notes. Every rule is cited in [docs/SOURCES.md](docs/SOURCES.md).
- **Drug lists.** Every drug the desk counts for diabetes, blood pressure and statins is on PQA's value set for that measure, and both exclusions (insulin, sacubitril/valsartan) are on PQA's exclusion sets. The check runs against the April 2026 value sets CMS ships with the ratings and keeps only the result, since the lists are PQA's.
- **Against real plans.** The desk's cut points match CMS's 2027 cut point file on all six measures. Its star logic gives the star CMS published on 3,320 of 3,336 real plan scores. The other 16 are plans CMS kept at their higher 2026 star because at least a quarter of their members lived in 2025 disaster areas (`tests/market.test.js`).
- **Cut-point clustering and shrinkage math.** Tukey outer-fence deletion, global minimum within-cluster sum-of-squares optimality verified against brute-force enumeration, monotone cut points across all six CMS 2027 Part D distributions, Beta-Binomial shrinkage invariants, and star crossover probability distributions (`tests/cutpoint-simulation.test.js`).
- **No peeking.** The desk reads only claims a plan would have on October 1. A test reruns every member of a test plan with later claims removed and gets identical output.
- **Member letters** stay at or below a sixth grade reading level, and a transition fill is promised only where the federal rule requires one.
- **Public text** carries no local paths (a guard test, shown failing on a planted path before it passed).

## How a pilot would prove it

The desk makes no outcome claim yet. This is the test that would earn one.

1. **October 1.** Take members who can still reach 80% on at least one adherence measure. Choose one qualifying measure per person before assignment.
2. **Randomize** them into two arms with the same number of calls. Arm A gets the team's current list and script. Arm B gets the desk's list and matched fix.
3. **Log every call.** The demo records the outcome, including whether a reached member agreed to a fix, and asks for a barrier on reached calls. The saved outcome reopens for that member in the same browser. The pilot would retain each call record and add the specific fix offered and the follow-up date.
4. **December 31.** Divide the number reaching 80% coverage by everyone assigned to the arm, including people never reached.

The pilot also measures members reached per 100 attempts, how often the desk's barrier guess matched what the pharmacist found, and how close the year-end projection came. Size it before the first call from the plan's own prior-year rate for members like these, and set the margin that would justify adopting the desk in advance. Both arms keep the plan's standard reminders, pharmacists can override the list, and no member is denied a clinical call.

## About the simulator

`eval/` holds a simulator used during development to check the code's logic: that the desk never reads hidden data, that lanes and rankings behave as designed, and that nothing breaks on harder synthetic plans. Its effect sizes depend on call success rates that were assumed, not measured, and the barriers it hides are the same types the rulebook reads. So its outputs are logic checks, not results, and this README quotes none of them. Details are in [docs/METHOD.md](docs/METHOD.md).

## What it can't do

- **It has no outcome evidence yet.** The pilot above is how to get it.
- **Its barrier rules are unchecked against real calls.** It names one barrier per drug from claims alone. The pilot's barrier-found field is the first real test of how often it's right.
- **Its ranking and projection use planning guesses.** How much a call can change each barrier, and how late a member tends to refill, are rules of thumb until a pilot measures them.
- **It reads claims only.** No lab values, no diagnoses beyond the measure exclusions, no notes from earlier calls. A pharmacist on the phone still has to confirm the barrier.
- **It doesn't know the 2028 cut points.** It uses the 2027 Star Ratings cut points, the latest published. The 2028 adherence measures add risk adjustment and drop the inpatient and nursing facility stay adjustment. The desk models neither change.
- **It doesn't optimize for the plan's overall star rating.** It does not model the summary rating, the reward factor or the improvement measures.
- **Its suggestions are prompts, not orders.** Lower-cost options, switch notes and fax asks are for the prescriber's judgment, and switches depend on the indication, which claims don't show.
- **Safety measures are part-year.** Opioid with benzodiazepine and anticholinergic overlap already past 30 days counts for this year no matter what the fax does.

## Run it

```bash
npm install
npm run build   # builds the synthetic plan's data, then the app
npm run dev     # prints a local address, open it
npm test        # PDC against the CMS worked examples, the rulebook, real plans, safety measures, the guards
npm run cms     # refreshes data/cms from cms.gov and checks each zip's SHA-256
```

For the separate browser checks, install Playwright's Chromium browser with `npx playwright install chromium` and use `npm run test:reader`. This builds the app and checks chart reading and pickup handoff behavior. The GitHub CI matrix on Node 20 and 22 builds the app and runs `npm test`, not the separate browser suite.

`data/cms` holds a trimmed copy of CMS's public 2027 Star Ratings data tables: each contract's ID, its six Part D measure scores and stars, its 2025 disaster share and its 2026 stars. No plan names.

## Stack

React and Vite, plain JavaScript, Vitest. The engine in `src/engine` has no dependencies and is shared by the app, the data build and the simulator.

## Copyright

Copyright Kevin Madden. All rights reserved. Shared for viewing as portfolio work. No license is granted to use, copy or modify.
