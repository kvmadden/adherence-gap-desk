import { ADHERENCE_IDS, pointsToNextStar } from '../engine/market.js';
import { n } from './shared.js';

export function scoreValues(m, bars, total, extra = 0) {
  const adherence = ADHERENCE_IDS.includes(m.id);
  const distance = m.higherIsBetter ? ' 1 point below the next cut.' : ' 1 point above the next cut.';
  const period = adherence ? ' reach 80% days covered by Dec 31.' : ' meet this measure through Sep 30.';
  const point = (key, members, rate, name) => ({
    key, label: name + ' · ' + rate.toFixed(1) + '%',
    text: n(members) + ' of ' + n(m.den) + ' eligible members' + period,
  });
  return [
    point('baseline', m.num, m.rate, adherence ? 'Plan projection' : 'Plan baseline'),
    ...(extra ? [point('scenario', m.num + extra, 100 * (m.num + extra) / m.den, 'Scenario')] : []),
    ...bars.map(([score, count]) => ({
      key: 'bar-' + score, label: score + '% score',
      text: n(count) + ' of ' + n(total) + ' contracts in the 2027 CMS ratings.'
        + (pointsToNextStar(m, score) === 1 ? distance : ''),
    })),
    ...m.cut.map((cut, i) => ({
      key: 'cut-' + i, label: (i + 2) + '-star cut · ' + cut + '%',
      text: m.higherIsBetter ? 'Rounded scores at or above this cut qualify.' : 'Rounded scores at or below this cut qualify.',
    })),
  ];
}
