// How sure a pass rate is, given repeated attempts at the same tasks.
//
// Repeats are not new tasks. If an agent solves task A every time and task B never, ten repeats say
// nothing about task C, so counting them as ten times the evidence would be wrong. If results flip from
// one repeat to the next, repeats do add evidence. The within-task correlation (ICC, one-way ANOVA)
// measures which case we are in and sets how many independent attempts the sample is worth:
//   effective n = attempts / (1 + (attempts per task - 1) × ICC)
// The range is the 95% Wilson interval at that n. It is never tighter than independent attempts allow
// and never wider than counting each task once.

export interface Range {
  low: number;
  high: number;
}

const Z = 1.959964;

export function wilson(rate: number, n: number): Range {
  if (n <= 0) return { low: 0, high: 1 };
  const z2 = Z * Z;
  const mid = (rate + z2 / (2 * n)) / (1 + z2 / n);
  const half = (Z * Math.sqrt((rate * (1 - rate)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { low: Math.max(0, mid - half), high: Math.min(1, mid + half) };
}

/** `tasks` holds one [solved, attempted] pair per task. */
export function passRange(tasks: [solved: number, attempted: number][]): Range {
  const ts = tasks.filter(([, m]) => m > 0);
  const k = ts.length;
  const N = ts.reduce((a, [, m]) => a + m, 0);
  if (!N) return { low: 0, high: 1 };
  const p = ts.reduce((a, [s]) => a + s, 0) / N;
  // Attempts per task, weighted by size, so uneven runs (a resumed or interrupted one) stay cautious.
  const perTask = ts.reduce((a, [, m]) => a + m * m, 0) / N;
  const nEff = N / (1 + (perTask - 1) * icc(ts, N, p));
  return wilson(p, nEff);
}

/** 1 when it can't be estimated (one task, no repeats, or every attempt went the same way): the cautious end. */
function icc(ts: [number, number][], N: number, p: number): number {
  const k = ts.length;
  if (k < 2 || N <= k) return 1;
  const between = ts.reduce((a, [s, m]) => a + m * (s / m - p) ** 2, 0) / (k - 1);
  const within = ts.reduce((a, [s, m]) => a + m * (s / m) * (1 - s / m), 0) / (N - k);
  const m0 = (N - ts.reduce((a, [, m]) => a + m * m, 0) / N) / (k - 1);
  const total = between + (m0 - 1) * within;
  return total > 0 ? Math.min(1, Math.max(0, (between - within) / total)) : 1;
}

export const overlap = (a: Range, b: Range) => a.low <= b.high && b.low <= a.high;
