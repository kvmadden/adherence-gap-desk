import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { ALL_MEASURES, ADHERENCE, SAFETY, starFor, movesToNextStar } from '../src/engine/measures.js';
import {
  sasPctldef5Quantile,
  tukeyOuterFenceFilter,
  deriveMinimumVarianceCutPoints,
  empiricalBayesContractShrinkage,
  evaluateStarThresholdCrossover,
} from '../src/engine/cutpointSimulation.js';

const root = new URL('..', import.meta.url).pathname;
const cms = JSON.parse(readFileSync(`${root}data/cms/star-ratings-2027-partd.json`, 'utf8'));

describe('SAS PCTLDEF=5 quantile', () => {
  it('averages adjacent observations at an exact rank', () => {
    const values = [10, 20, 30, 40];
    expect(sasPctldef5Quantile(values, 0.25)).toBe(15);
    expect(sasPctldef5Quantile(values, 0.5)).toBe(25);
    expect(sasPctldef5Quantile(values, 0.75)).toBe(35);
  });

  it('selects the next observation at a fractional rank', () => {
    const values = [10, 20, 30, 40, 50];
    expect(sasPctldef5Quantile(values, 0.25)).toBe(20);
    expect(sasPctldef5Quantile(values, 0.75)).toBe(40);
  });

  it('handles empty input, a singleton and endpoint probabilities', () => {
    expect(sasPctldef5Quantile([], 0.5)).toBeNull();
    expect(sasPctldef5Quantile([42], 0.5)).toBe(42);
    expect(sasPctldef5Quantile([10, 20], 0)).toBe(10);
    expect(sasPctldef5Quantile([10, 20], 1)).toBe(20);
  });
});

describe('CMS Part D Tukey outer-fence outlier filter', () => {
  it('computes SAS PCTLDEF=5 quartiles and deletes only points strictly beyond Q1 - 3*IQR and Q3 + 3*IQR', () => {
    // 20 normal contract rates around 84..93 plus two extreme tails (42 and 115)
    const scores = [42, 84, 85, 86, 86, 87, 87, 88, 88, 89, 89, 90, 90, 91, 91, 92, 92, 93, 93, 94, 115];
    const res = tukeyOuterFenceFilter(scores);

    expect(res.q1).toBe(87);
    expect(res.q3).toBe(92);
    expect(res.iqr).toBe(5);
    expect(res.lowerFence).toBe(72); // 87 - 15
    expect(res.upperFence).toBe(107); // 92 + 15
    expect(res.removedLow).toEqual([42]);
    expect(res.removedHigh).toEqual([115]);
    expect(res.inliers).toHaveLength(19);
    expect(res.inliers[0]).toBe(84);
    expect(res.inliers[res.inliers.length - 1]).toBe(94);
  });

  it('retains boundary values sitting exactly on Q1 - 3*IQR and Q3 + 3*IQR', () => {
    const base = [80, 82, 84, 86, 88, 90, 92, 94];
    // n = 8: Q1 = (82+84)/2 = 83, Q3 = (90+92)/2 = 91, IQR = 8 -> fences [59, 115]
    const withBoundary = [59, ...base];
    // Check fences computed on withBoundary itself: n=9 -> Q1=82, Q3=90, IQR=8 -> lowerFence = 58
    const exactFenceSet = [58, 82, 82, 84, 86, 88, 90, 90, 114];
    const res = tukeyOuterFenceFilter(exactFenceSet);
    expect(res.q1).toBe(82);
    expect(res.q3).toBe(90);
    expect(res.lowerFence).toBe(58);
    expect(res.upperFence).toBe(114);
    expect(res.outliers).toEqual([]);
    expect(res.inliers).toHaveLength(exactFenceSet.length);
  });
});

describe('exact minimum within-cluster variance 5-star cut-point estimator', () => {
  it('achieves the global minimum within-cluster sum of squares verified against brute-force enumeration', () => {
    const synthetic = [
      72, 73, 74,
      80, 81, 81, 82,
      86, 87, 87, 88,
      91, 91, 92, 92,
      95, 96, 97,
    ];
    const fit = deriveMinimumVarianceCutPoints(synthetic, { higherIsBetter: true, applyTukeyFilter: false });
    expect(fit.cutPoints).toEqual([80, 86, 91, 95]);
    expect(fit.clusters).toHaveLength(5);

    // Brute-force check every 4-split over sorted array to prove global optimality of WCSS
    const sorted = [...synthetic].sort((a, b) => a - b);
    const sseSlice = (arr) => {
      const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
      return arr.reduce((s, v) => s + (v - mean) ** 2, 0);
    };
    let bestBruteWcss = Infinity;
    const n = sorted.length;
    for (let i = 1; i <= n - 4; i += 1) {
      for (let j = i + 1; j <= n - 3; j += 1) {
        for (let k = j + 1; k <= n - 2; k += 1) {
          for (let m = k + 1; m <= n - 1; m += 1) {
            const wcss =
              sseSlice(sorted.slice(0, i)) +
              sseSlice(sorted.slice(i, j)) +
              sseSlice(sorted.slice(j, k)) +
              sseSlice(sorted.slice(k, m)) +
              sseSlice(sorted.slice(m));
            if (wcss < bestBruteWcss) bestBruteWcss = wcss;
          }
        }
      }
    }
    expect(fit.totalWcss).toBeCloseTo(bestBruteWcss, 10);
  });

  it('derives monotone cut points across real CMS 2027 MA-PD distributions for both higher-is-better and inverse measures', () => {
    const maPd = cms.contracts.filter((c) => c.org === 'MA-PD');
    for (const id of ['D08', 'D09', 'D10', 'D11', 'D12', 'D13']) {
      const idx = cms.measures.indexOf(id);
      const measure = ALL_MEASURES[id];
      const scores = maPd.map((c) => c.score[idx]).filter((v) => v != null);

      const res = deriveMinimumVarianceCutPoints(scores, {
        higherIsBetter: measure.higherIsBetter,
        applyTukeyFilter: true,
        priorCutPoints: measure.cut,
        guardrailCapPct: 5,
      });

      expect(res.inlierCount).toBeGreaterThan(400);
      expect(res.cutPoints).toHaveLength(4);
      expect(res.guardrailedCutPoints).toHaveLength(4);

      if (measure.higherIsBetter) {
        for (let i = 1; i < 4; i += 1) {
          expect(res.cutPoints[i]).toBeGreaterThan(res.cutPoints[i - 1]);
        }
      } else {
        for (let i = 1; i < 4; i += 1) {
          expect(res.cutPoints[i]).toBeLessThan(res.cutPoints[i - 1]);
        }
      }

      // Every guardrailed cut point stays within +/- 5 percentage points of priorCutPoints
      for (let i = 0; i < 4; i += 1) {
        expect(Math.abs(res.guardrailedCutPoints[i] - measure.cut[i])).toBeLessThanOrEqual(5 + 1e-9);
      }

      // Consistent with starFor assignment on cluster centroids
      const simulatedMeasure = { ...measure, cut: res.cutPoints };
      for (const cl of res.clusters) {
        expect(starFor(simulatedMeasure, cl.representativeScore)).toBe(cl.star);
      }
    }
  });
});

describe('Empirical-Bayes Beta-Binomial contract reliability shrinkage', () => {
  it('shrinks noisy small-denominator contracts strongly toward the grand mean while preserving high-enrollment contracts', () => {
    const contracts = [
      { id: 'H-SMALL-HI', numerator: 29, denominator: 30 },     // 96.7% on tiny denominator
      { id: 'H-SMALL-LO', numerator: 21, denominator: 30 },     // 70.0% on tiny denominator
      { id: 'H-LARGE-HI', numerator: 9100, denominator: 10000 }, // 91.0% on 10k members
      { id: 'H-LARGE-LO', numerator: 8700, denominator: 10000 }, // 87.0% on 10k members
      { id: 'H-MID-1', numerator: 1780, denominator: 2000 },
      { id: 'H-MID-2', numerator: 1770, denominator: 2000 },
      { id: 'H-MID-3', numerator: 1790, denominator: 2000 },
    ];

    const eb = empiricalBayesContractShrinkage(contracts);
    expect(eb.priorMean).toBeGreaterThan(0.87);
    expect(eb.priorMean).toBeLessThan(0.91);
    expect(eb.priorConcentration).toBeGreaterThan(100);

    const byId = Object.fromEntries(eb.estimates.map((e) => [e.id, e]));
    expect(byId['H-SMALL-HI'].reliability).toBeLessThan(0.25);
    expect(byId['H-LARGE-HI'].reliability).toBeGreaterThan(0.97);

    // Convex combination invariant: shrunkRate sits strictly between observedRate and priorMean
    expect(byId['H-SMALL-HI'].shrunkRate).toBeLessThan(byId['H-SMALL-HI'].observedRate);
    expect(byId['H-SMALL-HI'].shrunkRate).toBeGreaterThan(eb.priorMean);
    expect(byId['H-SMALL-LO'].shrunkRate).toBeGreaterThan(byId['H-SMALL-LO'].observedRate);
    expect(byId['H-SMALL-LO'].shrunkRate).toBeLessThan(eb.priorMean);

    // Small contract moves much more than large contract
    const smallShift = Math.abs(byId['H-SMALL-HI'].shrunkRate - byId['H-SMALL-HI'].observedRate);
    const largeShift = Math.abs(byId['H-LARGE-HI'].shrunkRate - byId['H-LARGE-HI'].observedRate);
    expect(smallShift).toBeGreaterThan(largeShift * 10);
  });
});

describe('marginal star-threshold crossover probability and days-covered buffer', () => {
  it('reconciles exact membersNeededToNextStar with movesToNextStar, summarizes days-covered buffers, and yields proper star probabilities', () => {
    // D08 cut = [86, 89, 91, 93]. Suppose denominator = 1000, current projected adherent = 881 (88.1% -> 2 stars, needs 88.5% = 885 for 3 stars -> 4 members)
    const memberStatuses = [
      ...Array.from({ length: 820 }, () => ({ state: 'safe-if-supplied', budget: 35 })),
      ...Array.from({ length: 61 }, () => ({ state: 'open', budget: 6 })),    // fragile <= 14 gap days left
      ...Array.from({ length: 44 }, () => ({ state: 'open', budget: 20 })),   // moderate open
      ...Array.from({ length: 75 }, () => ({ state: 'lost', budget: -4 })),   // already lost 80% PDC
    ];

    const res = evaluateStarThresholdCrossover({
      measure: ADHERENCE.D08,
      numerator: 881,
      denominator: 1000,
      memberStatuses,
      expectedAdditionalSaves: 6,
      cutPointStdDevPct: 0.6,
    });

    expect(res.currentStar).toBe(2);
    expect(res.nextStar).toBe(3);
    expect(res.membersNeededToNextStar).toBe(movesToNextStar(ADHERENCE.D08, 881, 1000));
    expect(res.membersNeededToNextStar).toBe(4);

    expect(res.daysCoveredBuffer.safeMembers).toBe(820);
    expect(res.daysCoveredBuffer.fragileOpenMembers).toBe(61);
    expect(res.daysCoveredBuffer.moderateOpenMembers).toBe(44);
    expect(res.daysCoveredBuffer.alreadyLostMembers).toBe(75);
    expect(res.daysCoveredBuffer.medianOpenBudgetDays).toBe(6);

    expect(res.crossoverProbability).toBeGreaterThan(0.5);
    expect(res.crossoverProbability).toBeLessThan(1.0);

    const starProbSum = Object.values(res.starProbabilities).reduce((a, b) => a + b, 0);
    expect(starProbSum).toBeCloseTo(1.0, 10);

    // Higher expected saves strictly increases crossoverProbability
    const lowerSaves = evaluateStarThresholdCrossover({
      measure: ADHERENCE.D08,
      numerator: 881,
      denominator: 1000,
      memberStatuses,
      expectedAdditionalSaves: 1,
      cutPointStdDevPct: 0.6,
    });
    expect(res.crossoverProbability).toBeGreaterThan(lowerSaves.crossoverProbability);
  });

  it('handles inverse safety measures (lower-is-better) accurately across star boundaries', () => {
    // D12 COB cut = [20, 16, 12, 8], lower is better.
    // 40 / 300 = 13.33% -> rounds to 13% -> 3 stars; 4 stars requires <= 12.499% -> maxN = ceil(12.5 * 3) - 1 = 38 - 1 = 37 -> 3 tapers needed.
    const inv = evaluateStarThresholdCrossover({
      measure: SAFETY.D12,
      numerator: 40,
      denominator: 300,
      expectedNumeratorReduction: 4,
      cutPointStdDevPct: 0.5,
    });

    expect(inv.currentStar).toBe(3);
    expect(inv.nextStar).toBe(4);
    expect(inv.membersNeededToNextStar).toBe(movesToNextStar(SAFETY.D12, 40, 300));
    expect(inv.membersNeededToNextStar).toBe(3);
    expect(inv.crossoverProbability).toBeGreaterThan(0.5);
    const totalProb = Object.values(inv.starProbabilities).reduce((a, b) => a + b, 0);
    expect(totalProb).toBeCloseTo(1.0, 10);
  });
});
