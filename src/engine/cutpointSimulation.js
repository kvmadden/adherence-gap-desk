// CMS Part D Tukey outer-fence outlier deletion, exact 1D minimum within-cluster variance
// 5-star cut-point estimation, Empirical-Bayes Beta-Binomial contract reliability shrinkage,
// and marginal star-threshold crossover probability with member days-covered buffer stratification.
// Source methodology: CMS Medicare Part C & D Star Ratings Technical Notes (42 CFR 423.186).

import { starFor, movesToNextStar } from './measures.js';

// SAS PROC UNIVARIATE PCTLDEF=5 empirical quantile with averaging, matching CMS Technical Notes.
export function sasPctldef5Quantile(sortedValues, p) {
  const n = sortedValues.length;
  if (n === 0) return null;
  if (p <= 0) return sortedValues[0];
  if (p >= 1) return sortedValues[n - 1];
  const np = n * p;
  const j = Math.floor(np);
  const g = np - j;
  if (Math.abs(g) < 1e-12) {
    if (j <= 0) return sortedValues[0];
    if (j >= n) return sortedValues[n - 1];
    return 0.5 * (sortedValues[j - 1] + sortedValues[j]);
  }
  return sortedValues[Math.min(n - 1, j)];
}

/**
 * Deletes extreme contract outlier scores strictly outside [Q1 - 3*IQR, Q3 + 3*IQR]
 * following CMS Part D Star Ratings Technical Notes Tukey outer-fence rules.
 */
export function tukeyOuterFenceFilter(scores) {
  const clean = scores
    .map((v) => Number(v))
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b);

  if (clean.length === 0) {
    return {
      q1: null,
      q3: null,
      iqr: null,
      lowerFence: null,
      upperFence: null,
      inliers: [],
      outliers: [],
      removedLow: [],
      removedHigh: [],
    };
  }

  const q1 = sasPctldef5Quantile(clean, 0.25);
  const q3 = sasPctldef5Quantile(clean, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 3 * iqr;
  const upperFence = q3 + 3 * iqr;

  const inliers = [];
  const removedLow = [];
  const removedHigh = [];
  for (const x of clean) {
    if (x < lowerFence) removedLow.push(x);
    else if (x > upperFence) removedHigh.push(x);
    else inliers.push(x);
  }

  return {
    q1,
    q3,
    iqr,
    lowerFence,
    upperFence,
    cappedLowerFencePct: Math.max(0, lowerFence),
    cappedUpperFencePct: Math.min(100, upperFence),
    inliers,
    outliers: [...removedLow, ...removedHigh],
    removedLow,
    removedHigh,
  };
}

function medianOfSorted(sorted) {
  const n = sorted.length;
  if (n === 0) return null;
  const mid = Math.floor(n / 2);
  return n % 2 === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

/**
 * Derives 4 cut points (separating 1..5 stars) via exact dynamic-programming
 * global minimum within-cluster sum-of-squares (1D Ward minimum-variance partition)
 * after optional CMS Tukey outer-fence filtering and 5-point bidirectional guardrails.
 */
export function deriveMinimumVarianceCutPoints(scores, options = {}) {
  const higherIsBetter = options.higherIsBetter !== false;
  const applyTukeyFilter = options.applyTukeyFilter !== false;
  const kClusters = 5;

  const tukey = applyTukeyFilter
    ? tukeyOuterFenceFilter(scores)
    : {
        q1: null,
        q3: null,
        iqr: null,
        lowerFence: -Infinity,
        upperFence: Infinity,
        inliers: scores
          .map((v) => Number(v))
          .filter((v) => Number.isFinite(v))
          .sort((a, b) => a - b),
        outliers: [],
        removedLow: [],
        removedHigh: [],
      };

  const inliers = tukey.inliers;
  if (inliers.length < kClusters) {
    throw new Error(`At least ${kClusters} finite contract scores are required to form 5 star clusters`);
  }

  // Compress identical sorted values into weighted atoms (value, count) for exact O(K * U^2) DP.
  const uniqueValues = [];
  const weights = [];
  for (const x of inliers) {
    if (uniqueValues.length > 0 && uniqueValues[uniqueValues.length - 1] === x) {
      weights[weights.length - 1] += 1;
    } else {
      uniqueValues.push(x);
      weights.push(1);
    }
  }

  const u = uniqueValues.length;
  if (u < kClusters) {
    throw new Error(`At least ${kClusters} distinct score values are required to derive 4 distinct cut points`);
  }

  // Prefix sums of weights, weighted values, and weighted squared values for O(1) cluster WCSS.
  const prefW = new Float64Array(u + 1);
  const prefWX = new Float64Array(u + 1);
  const prefWX2 = new Float64Array(u + 1);
  for (let i = 0; i < u; i += 1) {
    const w = weights[i];
    const x = uniqueValues[i];
    prefW[i + 1] = prefW[i] + w;
    prefWX[i + 1] = prefWX[i] + w * x;
    prefWX2[i + 1] = prefWX2[i] + w * x * x;
  }

  const clusterSse = (startIdx, endIdxInclusive) => {
    const w = prefW[endIdxInclusive + 1] - prefW[startIdx];
    const wx = prefWX[endIdxInclusive + 1] - prefWX[startIdx];
    const wx2 = prefWX2[endIdxInclusive + 1] - prefWX2[startIdx];
    return Math.max(0, wx2 - (wx * wx) / w);
  };

  // dp[g][i] = min WCSS partitioning unique indices 0..i into (g + 1) clusters.
  const dp = Array.from({ length: kClusters }, () => new Float64Array(u).fill(Infinity));
  const splitIdx = Array.from({ length: kClusters }, () => new Int32Array(u).fill(-1));

  for (let i = 0; i < u; i += 1) {
    dp[0][i] = clusterSse(0, i);
  }

  for (let g = 1; g < kClusters; g += 1) {
    for (let i = g; i < u; i += 1) {
      let bestCost = Infinity;
      let bestPrev = g - 1;
      for (let prev = g - 1; prev < i; prev += 1) {
        const candidate = dp[g - 1][prev] + clusterSse(prev + 1, i);
        if (candidate < bestCost - 1e-12) {
          bestCost = candidate;
          bestPrev = prev;
        }
      }
      dp[g][i] = bestCost;
      splitIdx[g][i] = bestPrev;
    }
  }

  // Backtrack optimal contiguous cluster boundaries [startUnique, endUnique].
  const bounds = new Array(kClusters);
  let cursor = u - 1;
  for (let g = kClusters - 1; g >= 0; g -= 1) {
    const startU = g === 0 ? 0 : splitIdx[g][cursor] + 1;
    bounds[g] = [startU, cursor];
    cursor = startU - 1;
  }

  // Expand cluster summaries with star assignment matching higherIsBetter orientation.
  const ascendingClusters = bounds.map(([sU, eU], idx) => {
    const minScore = uniqueValues[sU];
    const maxScore = uniqueValues[eU];
    const count = prefW[eU + 1] - prefW[sU];
    const sum = prefWX[eU + 1] - prefWX[sU];
    const centroid = sum / count;
    const wcss = clusterSse(sU, eU);
    const memberScores = inliers.filter((v) => v >= minScore && v <= maxScore);
    // Pick an element in the cluster near the median so whole-percent starFor maps it cleanly.
    const repIdx = Math.floor((memberScores.length - 1) / 2);
    const representativeScore = memberScores[repIdx];
    const star = higherIsBetter ? idx + 1 : kClusters - idx;
    return {
      star,
      count,
      minScore,
      maxScore,
      centroid,
      medianScore: medianOfSorted(memberScores),
      representativeScore,
      wcss,
    };
  });

  // Cut points ordered for starFor: [2*, 3*, 4*, 5*]
  // Higher-is-better: minimum score required for 2, 3, 4, 5 stars (ascending).
  // Lower-is-better: maximum score allowed for 2, 3, 4, 5 stars (descending).
  const cutPoints = higherIsBetter
    ? [
        ascendingClusters[1].minScore,
        ascendingClusters[2].minScore,
        ascendingClusters[3].minScore,
        ascendingClusters[4].minScore,
      ]
    : [
        ascendingClusters[3].maxScore,
        ascendingClusters[2].maxScore,
        ascendingClusters[1].maxScore,
        ascendingClusters[0].maxScore,
      ];

  let guardrailedCutPoints = null;
  if (Array.isArray(options.priorCutPoints) && options.priorCutPoints.length === 4) {
    const cap = Math.max(0, Number(options.guardrailCapPct ?? 5));
    guardrailedCutPoints = cutPoints.map((raw, idx) => {
      const prior = Number(options.priorCutPoints[idx]);
      return Math.min(prior + cap, Math.max(prior - cap, raw));
    });
  }

  const totalMean = prefWX[u] / prefW[u];
  const totalTss = Math.max(0, prefWX2[u] - prefW[u] * totalMean * totalMean);
  const totalWcss = dp[kClusters - 1][u - 1];

  return {
    higherIsBetter,
    inlierCount: inliers.length,
    outlierCount: tukey.outliers.length,
    tukey,
    cutPoints,
    guardrailedCutPoints,
    totalWcss,
    totalTss,
    varianceExplainedRatio: totalTss > 0 ? 1 - totalWcss / totalTss : 1,
    clusters: [...ascendingClusters].sort((a, b) => a.star - b.star),
  };
}

/**
 * Empirical-Bayes Beta-Binomial shrinkage estimator for contract adherence and safety rates.
 * Stabilizes small-denominator contracts toward the grand mean weighted by Adams/CMS reliability.
 */
export function empiricalBayesContractShrinkage(contracts, options = {}) {
  const valid = (contracts || []).filter(
    (c) => Number(c.denominator) > 0 && Number.isFinite(Number(c.numerator)),
  );
  if (valid.length === 0) {
    return {
      priorMean: null,
      priorVariance: null,
      priorConcentration: null,
      alpha0: null,
      beta0: null,
      estimates: [],
    };
  }

  let sumY = 0;
  let sumN = 0;
  for (const c of valid) {
    sumY += Math.max(0, Math.min(Number(c.denominator), Number(c.numerator)));
    sumN += Number(c.denominator);
  }
  const grandMean = Math.min(1 - 1e-6, Math.max(1e-6, sumY / sumN));

  let alpha0;
  let beta0;
  if (Number(options.alpha0) > 0 && Number(options.beta0) > 0) {
    alpha0 = Number(options.alpha0);
    beta0 = Number(options.beta0);
  } else {
    // Kleinman (1973, Biometrics) exact sample-size-weighted method-of-moments estimator
    // for Beta-Binomial extrabinomial between-contract variance.
    const k = valid.length;
    let qStat = 0;
    let sumN2 = 0;
    for (const c of valid) {
      const n = Number(c.denominator);
      const p = Math.max(0, Math.min(n, Number(c.numerator))) / n;
      qStat += n * (p - grandMean) ** 2;
      sumN2 += n * n;
    }
    const effectiveTotalN = Math.max(1, sumN - sumN2 / sumN);
    const expectedSamplingQ = Math.max(0, k - 1) * grandMean * (1 - grandMean);
    const maxBetweenVar = grandMean * (1 - grandMean) * 0.5;
    const betweenVar =
      k > 1
        ? Math.min(maxBetweenVar, Math.max(1e-5, (qStat - expectedSamplingQ) / effectiveTotalN))
        : 0.001;
    const concentration = Math.max(2, (grandMean * (1 - grandMean)) / betweenVar - 1);
    alpha0 = grandMean * concentration;
    beta0 = (1 - grandMean) * concentration;
  }

  const priorConcentration = alpha0 + beta0;
  const priorMean = alpha0 / priorConcentration;
  const priorVariance = (alpha0 * beta0) / (priorConcentration ** 2 * (priorConcentration + 1));

  const estimates = valid.map((c) => {
    const n = Number(c.denominator);
    const y = Math.max(0, Math.min(n, Number(c.numerator)));
    const observedRate = y / n;
    const postA = alpha0 + y;
    const postB = beta0 + (n - y);
    const postM = postA + postB;
    const reliability = n / (n + priorConcentration);
    const shrunkRate = postA / postM;
    const posteriorSd = Math.sqrt((postA * postB) / (postM * postM * (postM + 1)));

    return {
      id: c.id,
      numerator: y,
      denominator: n,
      observedRate,
      shrunkRate,
      reliability,
      posteriorAlpha: postA,
      posteriorBeta: postB,
      posteriorSd,
      credibleInterval95: [
        Math.max(0, shrunkRate - 1.96 * posteriorSd),
        Math.min(1, shrunkRate + 1.96 * posteriorSd),
      ],
    };
  });

  return {
    priorMean,
    priorVariance,
    priorConcentration,
    alpha0,
    beta0,
    estimates,
  };
}

// Abramowitz and Stegun 7.1.26 rational Chebyshev approximation for erf(x), max abs error < 1.5e-7.
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    t *
    (0.254829592 +
      t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return sign * (1 - poly * Math.exp(-ax * ax));
}

export function standardNormalCdf(z) {
  if (!Number.isFinite(z)) return z > 0 ? 1 : 0;
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

function summarizeDaysCoveredBuffers(memberStatuses = [], fragileDaysThreshold = 14) {
  let safeMembers = 0;
  let fragileOpenMembers = 0;
  let moderateOpenMembers = 0;
  let alreadyLostMembers = 0;
  const openBudgets = [];

  for (const m of memberStatuses) {
    if (!m || m.state === 'excluded' || m.state === 'too-late') continue;
    const b = Number(m.budget);
    if (m.state === 'safe-if-supplied') {
      safeMembers += 1;
    } else if (m.state === 'lost' || m.state === 'single-fill-lost' || b < 0) {
      alreadyLostMembers += 1;
    } else if (m.state === 'open') {
      openBudgets.push(b);
      if (b <= fragileDaysThreshold) fragileOpenMembers += 1;
      else moderateOpenMembers += 1;
    }
  }

  openBudgets.sort((a, b) => a - b);
  return {
    safeMembers,
    fragileOpenMembers,
    moderateOpenMembers,
    alreadyLostMembers,
    openAtRiskMembers: fragileOpenMembers + moderateOpenMembers,
    medianOpenBudgetDays: medianOfSorted(openBudgets),
  };
}

/**
 * Evaluates exact member buffer to the next CMS rounded Star cut point, summarizes
 * member-level days-covered budgets, and computes analytical Star crossover probabilities.
 */
export function evaluateStarThresholdCrossover(params) {
  const {
    measure,
    numerator,
    denominator,
    memberStatuses = [],
    expectedAdditionalSaves = 0,
    expectedNumeratorReduction = 0,
    cutPointStdDevPct = 0.75,
    rateStdDevPct = null,
    fragileDaysThreshold = 14,
  } = params;

  if (!measure || !Array.isArray(measure.cut) || measure.cut.length !== 4) {
    throw new Error('A valid CMS Star measure with 4 cut points is required');
  }
  if (!Number.isFinite(denominator) || denominator <= 0) {
    throw new Error('Positive measure denominator is required');
  }

  const num = Math.max(0, Math.min(denominator, Number(numerator)));
  const currentRatePct = (100 * num) / denominator;
  const currentStar = starFor(measure, currentRatePct);
  const nextStar = currentStar < 5 ? currentStar + 1 : null;
  const membersNeededToNextStar = movesToNextStar(measure, num, denominator);
  const daysCoveredBuffer = summarizeDaysCoveredBuffers(memberStatuses, fragileDaysThreshold);

  const expectedNumerator = measure.higherIsBetter
    ? Math.min(denominator, Math.max(0, num + Number(expectedAdditionalSaves || 0)))
    : Math.min(denominator, Math.max(0, num - Number(expectedNumeratorReduction || 0)));
  const expectedRatePct = (100 * expectedNumerator) / denominator;

  const pExpected = Math.min(1 - 1e-6, Math.max(1e-6, expectedNumerator / denominator));
  const binomialRateSdPct = 100 * Math.sqrt((pExpected * (1 - pExpected)) / denominator);
  const effectiveRateSdPct =
    rateStdDevPct != null && Number.isFinite(Number(rateStdDevPct))
      ? Math.max(1e-6, Number(rateStdDevPct))
      : Math.max(50 / denominator, binomialRateSdPct);
  const totalStdDevPct = Math.hypot(effectiveRateSdPct, Math.max(0, Number(cutPointStdDevPct || 0)));

  let starProbabilities;
  let crossoverProbability;
  let nextStarEffectiveThresholdPct = null;

  if (measure.higherIsBetter) {
    // Whole-percent half-up rounding means score >= cut - 0.5 achieves the star.
    const b2 = measure.cut[0] - 0.5;
    const b3 = measure.cut[1] - 0.5;
    const b4 = measure.cut[2] - 0.5;
    const b5 = measure.cut[3] - 0.5;
    const c2 = standardNormalCdf((b2 - expectedRatePct) / totalStdDevPct);
    const c3 = standardNormalCdf((b3 - expectedRatePct) / totalStdDevPct);
    const c4 = standardNormalCdf((b4 - expectedRatePct) / totalStdDevPct);
    const c5 = standardNormalCdf((b5 - expectedRatePct) / totalStdDevPct);

    starProbabilities = {
      1: c2,
      2: Math.max(0, c3 - c2),
      3: Math.max(0, c4 - c3),
      4: Math.max(0, c5 - c4),
      5: Math.max(0, 1 - c5),
    };

    const boundaries = [b2, b3, b4, b5];
    if (nextStar != null) {
      nextStarEffectiveThresholdPct = boundaries[nextStar - 2];
      crossoverProbability = 1 - standardNormalCdf((nextStarEffectiveThresholdPct - expectedRatePct) / totalStdDevPct);
    } else {
      nextStarEffectiveThresholdPct = b5;
      crossoverProbability = starProbabilities[5];
    }
  } else {
    // Inverse measure: rounded rate <= cut means raw rate < cut + 0.5.
    const u5 = measure.cut[3] + 0.5;
    const u4 = measure.cut[2] + 0.5;
    const u3 = measure.cut[1] + 0.5;
    const u2 = measure.cut[0] + 0.5;
    const c5 = standardNormalCdf((u5 - expectedRatePct) / totalStdDevPct);
    const c4 = standardNormalCdf((u4 - expectedRatePct) / totalStdDevPct);
    const c3 = standardNormalCdf((u3 - expectedRatePct) / totalStdDevPct);
    const c2 = standardNormalCdf((u2 - expectedRatePct) / totalStdDevPct);

    starProbabilities = {
      5: c5,
      4: Math.max(0, c4 - c5),
      3: Math.max(0, c3 - c4),
      2: Math.max(0, c2 - c3),
      1: Math.max(0, 1 - c2),
    };

    const invBoundaries = { 2: u2, 3: u3, 4: u4, 5: u5 };
    if (nextStar != null) {
      nextStarEffectiveThresholdPct = invBoundaries[nextStar];
      crossoverProbability = standardNormalCdf((nextStarEffectiveThresholdPct - expectedRatePct) / totalStdDevPct);
    } else {
      nextStarEffectiveThresholdPct = u5;
      crossoverProbability = starProbabilities[5];
    }
  }

  return {
    measureId: measure.id,
    higherIsBetter: Boolean(measure.higherIsBetter),
    currentRatePct,
    expectedRatePct,
    currentStar,
    nextStar,
    nextStarEffectiveThresholdPct,
    membersNeededToNextStar,
    totalStdDevPct,
    crossoverProbability,
    starProbabilities,
    daysCoveredBuffer,
  };
}
