/**
 * Pure scoring, percentile, grading, and profile validation utilities.
 */

export function round1(num) {
  return Math.round(num * 10) / 10;
}

export function clampScore(num) {
  if (typeof num !== 'number' || !Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

/**
 * Computes percentile p (0..100) using linear interpolation on sorted values.
 * Returns null when input has no finite numbers.
 */
export function percentile(values, p) {
  if (!Array.isArray(values)) return null;
  const sorted = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return round1(sorted[0]);

  const clampedP = Math.max(0, Math.min(100, p));
  const index = (sorted.length - 1) * (clampedP / 100);
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  if (lo === hi) return round1(sorted[lo]);
  const weight = index - lo;
  return round1(sorted[lo] + (sorted[hi] - sorted[lo]) * weight);
}

export function summarizeLatencies(samplesMs) {
  const valid = (Array.isArray(samplesMs) ? samplesMs : [])
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);

  if (valid.length === 0) {
    return { count: 0, min: null, avg: null, p50: null, p95: null, p99: null, max: null };
  }

  const sum = valid.reduce((acc, n) => acc + n, 0);
  return {
    count: valid.length,
    min: round1(valid[0]),
    avg: round1(sum / valid.length),
    p50: percentile(valid, 50),
    p95: percentile(valid, 95),
    p99: percentile(valid, 99),
    max: round1(valid[valid.length - 1]),
  };
}

/**
 * Piecewise linear scoring where lower metrics are better (latency, size, CLS, noise).
 * <= excellent -> 100, good -> 80, >= poor -> 0.
 */
export function scoreLowerIsBetter(value, { excellent, good, poor }) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  if (value <= excellent) return 100;
  if (value >= poor) return 0;

  if (value <= good) {
    const span = good - excellent;
    if (span <= 0) return 100;
    return clampScore(100 - 20 * ((value - excellent) / span));
  }

  const span = poor - good;
  if (span <= 0) return 0;
  return clampScore(80 * (1 - (value - good) / span));
}

/**
 * Piecewise linear scoring where higher metrics are better (ratios, pass rate).
 * >= excellent -> 100, good -> 80, <= poor -> 0.
 */
export function scoreHigherIsBetter(value, { excellent, good, poor }) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  if (value >= excellent) return 100;
  if (value <= poor) return 0;

  if (value >= good) {
    const span = excellent - good;
    if (span <= 0) return 100;
    return clampScore(80 + 20 * ((value - good) / span));
  }

  const span = good - poor;
  if (span <= 0) return 0;
  return clampScore(80 * ((value - poor) / span));
}

export function gradeFromScore(score) {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 'F';
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}

/**
 * Aggregates modular criteria results into an overall scorecard.
 * Dynamically re-normalizes weights across executed (`status !== 'skipped'`) criteria.
 */
export function aggregateScorecard(criteriaResults, { minScore = 80 } = {}) {
  const list = Array.isArray(criteriaResults) ? criteriaResults : [];
  const executed = list.filter((c) => c && c.status !== 'skipped');
  const skipped = list.filter((c) => c && c.status === 'skipped');

  const totalWeight = executed.reduce((sum, c) => sum + (Number(c.weight) > 0 ? Number(c.weight) : 0), 0);
  let weightedSum = 0;

  const normalizedCriteria = list.map((c) => {
    const isSkipped = c.status === 'skipped';
    const rawWeight = Number(c.weight) > 0 ? Number(c.weight) : 0;
    const effectiveWeight = isSkipped || totalWeight <= 0 ? 0 : round1((rawWeight / totalWeight) * 100);
    const score = isSkipped ? null : clampScore(c.score ?? 0);
    if (!isSkipped && totalWeight > 0) {
      weightedSum += score * (rawWeight / totalWeight);
    }
    return {
      ...c,
      score,
      grade: score === null ? null : gradeFromScore(score),
      effectiveWeight,
    };
  });

  const hardGateFailures = [];
  for (const c of executed) {
    for (const gate of c.hardGates ?? []) {
      if (gate && gate.passed === false) {
        hardGateFailures.push({
          criterionId: c.id,
          criterionName: c.name,
          gateId: gate.id,
          label: gate.label,
          detail: gate.detail ?? '',
        });
      }
    }
  }

  const totalScore = executed.length === 0 ? 0 : clampScore(weightedSum);
  const grade = gradeFromScore(totalScore);
  const passed = executed.length > 0 && hardGateFailures.length === 0 && totalScore >= minScore;

  return {
    totalScore,
    grade,
    passed,
    minScore,
    executedCount: executed.length,
    skippedCount: skipped.length,
    hardGateFailures,
    criteria: normalizedCriteria,
  };
}

/**
 * Validates that a module/page quality profile conforms to the generic contract.
 */
export function validateProfile(profile) {
  if (!profile || typeof profile !== 'object') {
    throw new Error('Quality profile must export a default profile object.');
  }
  if (!profile.id || typeof profile.id !== 'string' || !/^[a-z0-9-]+$/i.test(profile.id)) {
    throw new Error('Quality profile requires a valid alphanumeric `id` (e.g. "monitoring", "iam").');
  }
  if (!profile.name || typeof profile.name !== 'string') {
    throw new Error(`Profile "${profile.id}" requires a non-empty \`name\`.`);
  }
  if (!profile.apiPrefix || typeof profile.apiPrefix !== 'string') {
    throw new Error(`Profile "${profile.id}" requires \`apiPrefix\` (e.g. "/api/v1").`);
  }

  const hasPages = Array.isArray(profile.pages) && profile.pages.length > 0;
  const hasEndpoints = Array.isArray(profile.apiEndpoints) && profile.apiEndpoints.length > 0;
  if (!hasPages && !hasEndpoints) {
    throw new Error(`Profile "${profile.id}" must define at least one entry in \`pages\` or \`apiEndpoints\`.`);
  }

  if (!profile.criteriaWeights || typeof profile.criteriaWeights !== 'object') {
    throw new Error(`Profile "${profile.id}" requires \`criteriaWeights\`.`);
  }

  return profile;
}
