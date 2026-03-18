import { problemToWords, acceptedForms } from './numberToWords.js';

// ── Bucket classification ─────────────────────────────────────────────────────
export function digitCount(n) { const a = Math.abs(n); return a < 10 ? 1 : a < 100 ? 2 : 3; }

export function isNearRound(n) {
  const a = Math.abs(n);
  const distTo10  = Math.min(a % 10, 10 - a % 10);
  const distTo100 = Math.min(a % 100, 100 - a % 100);
  return distTo10 <= 2 || distTo100 <= 5;
}

export function factorDiff(n) {
  const a = Math.abs(n);
  if (a === 2 || a === 5 || a === 10) return "easy";
  if (a === 3 || a === 4)             return "medium";
  return "hard";
}

export function classifyProblem(a, op, b) {
  if (op === "+" || op === "−") {
    if (isNearRound(a) || isNearRound(b)) return "near-round ±";
    const carry = op === "+" ? (a % 10) + (b % 10) >= 10 : (a % 10) < (b % 10);
    const tag = carry ? "carry" : "no carry";
    const maxD = Math.max(digitCount(a), digitCount(b));
    const minD = Math.min(digitCount(a), digitCount(b));
    if (maxD === 1)              return `1d ± 1d, ${tag}`;
    if (maxD === 2 && minD === 1) return `2d ± 1d, ${tag}`;
    if (maxD === 2 && minD === 2) return `2d ± 2d, ${tag}`;
    return `3d ± any, ${tag}`;
  }
  if (op === "×" || op === "÷") {
    const dA = digitCount(a), dB = digitCount(b);
    const maxD = Math.max(dA, dB), minD = Math.min(dA, dB);
    if (maxD === 1) {
      const d = [factorDiff(a), factorDiff(b)];
      const diff = d.includes("hard") ? "hard" : d.includes("med") ? "med" : "easy";
      return `1d × 1d, ${diff}`;
    }
    if (maxD === 2 && minD === 1) { const s = dA === 1 ? a : b; return `2d × 1d, ${factorDiff(s)}`; }
    if (maxD === 2 && minD === 2) return "2d × 2d";
    if (maxD === 3 && minD === 1) { const s = dA === 1 ? a : b; return `3d × 1d, ${factorDiff(s)}`; }
    return "3d × 2d+";
  }
  return "other";
}

export function parseKey(key) {
  const m = key.match(/^(\d+)\s*([+−×÷])\s*(\d+)$/);
  return m ? { a: +m[1], op: m[2], b: +m[3] } : null;
}

// ── Stats helpers ─────────────────────────────────────────────────────────────
export function arrAvg(arr) { return arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0; }
export function arrMedian(arr) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function computeAllTimeBuckets(history) {
  const b = {};
  for (const [key, data] of Object.entries(history)) {
    const p = parseKey(key); if (!p) continue;
    const bk = classifyProblem(p.a, p.op, p.b);
    if (!b[bk]) b[bk] = [];
    b[bk].push(...data.times);
  }
  return Object.fromEntries(Object.entries(b).map(([bk, t]) => [bk, { median: arrMedian(t), avg: arrAvg(t), count: t.length }]));
}

export function computeSessionBucketStats(solved) {
  const b = {};
  for (const s of solved) {
    if (!b[s.bucket]) b[s.bucket] = [];
    b[s.bucket].push(s.ms);
  }
  return Object.fromEntries(Object.entries(b).map(([bk, t]) => [bk, { avg: arrAvg(t), count: t.length }]));
}

// ── Problem generation ────────────────────────────────────────────────────────
export function randInt(lo, hi) { return Math.floor(Math.random() * (hi - lo + 1)) + lo; }

export function digitRange(d) {
  if (d === 1) return [1, 9];
  if (d === 2) return [10, 99];
  return [100, 999];
}

export function randForDigits(d) {
  const [lo, hi] = digitRange(d);
  return randInt(lo, hi);
}

export function makeProblem(a, op, b) {
  let answer;
  if (op === "+") answer = a + b;
  else if (op === "−") answer = a - b;
  else if (op === "×") answer = a * b;
  else answer = Math.round(a / b);
  return {
    display: `${a} ${op} ${b}`,
    wordDisplay: problemToWords(a, op, b),
    answer,
    acceptedAnswers: acceptedForms(answer),
    key: `${a} ${op} ${b}`,
    a, op, b,
    bucket: classifyProblem(a, op, b),
  };
}

function pickDigit(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

export function generateProblem(ops, addDigits, mulDigits) {
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a, b;
  switch (op) {
    case "+": { a = randForDigits(pickDigit(addDigits[0])); b = randForDigits(pickDigit(addDigits[1])); break; }
    case "−": { let x = randForDigits(pickDigit(addDigits[0])); let y = randForDigits(pickDigit(addDigits[1])); a = Math.max(x, y); b = Math.min(x, y); break; }
    case "×": { a = randForDigits(pickDigit(mulDigits[0])); b = randForDigits(pickDigit(mulDigits[1])); break; }
    case "÷": { b = randForDigits(pickDigit(mulDigits[1])); if (b === 0) b = 1; const ans = randForDigits(pickDigit(mulDigits[0])); a = b * ans; if (a > 999) { a = Math.min(b * Math.floor(999 / b), 999); } break; }
    default: a = 1; b = 1;
  }
  return makeProblem(a, op, b);
}

export function recordTime(history, key, ms) {
  const e = history[key] || { times: [], count: 0 };
  return { ...history, [key]: { times: [...e.times, ms].slice(-20), count: e.count + 1 } };
}

const DEFAULT_W = 4000;
export function weightedProblem(ops, history, lastKey, addDigits, mulDigits) {
  const pool = Array.from({ length: 40 }, () => generateProblem(ops, addDigits, mulDigits)).filter(p => p.key !== lastKey);
  const active = pool.length ? pool : Array.from({ length: 10 }, () => generateProblem(ops, addDigits, mulDigits));
  const weights = active.map(p => { const h = history[p.key]; return h?.times.length ? Math.max(arrAvg(h.times), 500) : DEFAULT_W; });
  const total = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * total;
  for (let i = 0; i < active.length; i++) { r -= weights[i]; if (r <= 0) return active[i]; }
  return active[active.length - 1];
}

// ── Improve mode ──────────────────────────────────────────────────────────────
export const IMPROVE_COLS = {
  "+": ["no carry", "carry"],
  "−": ["no borrow", "borrow"],
  "×": ["easy", "medium", "hard"],
  "÷": ["easy", "medium", "hard"],
};

export const IMPROVE_COL_HINTS = {
  "+": { "no carry": "e.g. 3+4", "carry": "e.g. 7+6" },
  "−": { "no borrow": "e.g. 7−3", "borrow": "e.g. 23−16" },
  "×": { "easy": "2,3,5,10", "medium": "4,6", "hard": "7,8,9" },
  "÷": { "easy": "÷2,3,5", "medium": "÷4,6", "hard": "÷7,8,9" },
};

export const MIN_CELL_PROBLEMS = 3;
export const MIN_BUCKET_PROBLEMS = 5;
export const SLOW_THRESHOLD = 1.5;

export function classifyImproveCell(a, op, b) {
  if (op === "+") return (a % 10) + (b % 10) >= 10 ? "carry" : "no carry";
  if (op === "−") return (a % 10) < (b % 10) ? "borrow" : "no borrow";
  const dom = n => { if (digitCount(n) === 1) return n; const ones = n % 10; return ones !== 0 ? ones : (Math.floor(n / 10) % 10 || 1); };
  const diffs = op === "÷" ? [factorDiff(dom(b))] : [factorDiff(dom(a)), factorDiff(dom(b))];
  if (diffs.includes("hard")) return "hard";
  if (diffs.includes("medium")) return "medium";
  return "easy";
}

export function matchesDig(a, op, b, d) {
  if (op === "+" || op === "−" || op === "×") return digitCount(a) === d && digitCount(b) === d;
  if (op === "÷") return digitCount(b) === d;
  return false;
}

export function computeImproveGrid(history, digitSize) {
  const grid = {};
  for (const op of ["+", "−", "×", "÷"]) {
    grid[op] = {};
    for (const col of IMPROVE_COLS[op]) grid[op][col] = { times: [], count: 0, median: 0 };
  }
  for (const [key, data] of Object.entries(history)) {
    if (!data.times.length) continue;
    const p = parseKey(key); if (!p) continue;
    if (!matchesDig(p.a, p.op, p.b, digitSize)) continue;
    const col = classifyImproveCell(p.a, p.op, p.b);
    if (grid[p.op]?.[col]) { grid[p.op][col].times.push(...data.times); grid[p.op][col].count += data.times.length; }
  }
  for (const op of Object.keys(grid))
    for (const col of Object.keys(grid[op])) {
      const c = grid[op][col]; c.median = c.count > 0 ? arrMedian(c.times) : 0;
    }
  return grid;
}

export function generateForCell(op, col, digitSize, lastKey) {
  const [lo, hi] = digitRange(digitSize);
  for (let i = 0; i < 300; i++) {
    let a, b;
    switch (op) {
      case "+": a = randInt(lo, hi); b = randInt(lo, hi); break;
      case "−": { const x = randInt(lo, hi), y = randInt(lo, hi); a = Math.max(x, y); b = Math.min(x, y); break; }
      case "×": a = randInt(lo, hi); b = randInt(lo, hi); break;
      case "÷": { b = randInt(Math.max(1, lo), hi); const ans = randInt(lo, hi); a = b * ans; if (a > 999) a = b * Math.floor(999 / b); break; }
      default: a = 1; b = 1;
    }
    const p = makeProblem(a, op, b);
    if (classifyImproveCell(p.a, p.op, p.b) === col && p.key !== lastKey) return p;
  }
  return null;
}

// ── Formatting ────────────────────────────────────────────────────────────────
export function fmtTime(ms) { return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`; }
export function dotColor(ms) { return !ms ? null : ms < 2000 ? "#4ade80" : ms < 4500 ? "#facc15" : "#f87171"; }
export function timeColor(ms) { return ms < 2000 ? "#4ade80" : ms < 4500 ? "#facc15" : "#f87171"; }
export function speedColor(n) {
  const t = Math.max(0, Math.min(1, n));
  if (t < 0.5) { const x = t / 0.5; return `rgb(${Math.round(74+176*x)},${Math.round(222-18*x)},${Math.round(128-107*x)})`; }
  const x = (t-0.5)/0.5; return `rgb(${Math.round(250-2*x)},${Math.round(204-91*x)},${Math.round(21+92*x)})`;
}

export function cellColor(count, median, baseline, light) {
  if (count < MIN_CELL_PROBLEMS) return { bg: "transparent", text: null, border: null, hasData: false };
  const ratio = median / Math.max(baseline, 1);
  const bands = light ? [
    [0.50,  "#166534", "#bbf7d0", "#16a34a60"],
    [0.75,  "#15803d", "#dcfce7", "#16a34a50"],
    [0.90,  "#166534", "#f0fdf4", "#16a34a40"],
    [1.05,  "#14532d", "#f0fdf4", "#16a34a30"],
    [1.20,  "#92400e", "#fef3c7", "#d9770660"],
    [1.40,  "#b45309", "#fef9c3", "#ca8a0460"],
    [1.70,  "#991b1b", "#fee2e2", "#dc262660"],
    [2.20,  "#7f1d1d", "#fecaca", "#ef444470"],
    [3.00,  "#6b0f0f", "#fca5a5", "#f8717180"],
    [Infinity, "#450a0a", "#fca5a5", "#f8717190"],
  ] : [
    [0.50,  "#4ade80", "#052e1635", "#4ade8070"],
    [0.75,  "#6ee7a0", "#14532d35", "#6ee7a060"],
    [0.90,  "#a7f3c0", "#16a34a28", "#a7f3c050"],
    [1.05,  "#bbf7d0", "#15803d20", "#bbf7d040"],
    [1.20,  "#fcd34d", "#ca8a0430", "#fcd34d50"],
    [1.40,  "#fbbf24", "#d9770635", "#fbbf2460"],
    [1.70,  "#ef4444", "#7f1d1d35", "#ef444460"],
    [2.20,  "#dc2626", "#7f1d1d40", "#dc262660"],
    [3.00,  "#b91c1c", "#450a0a40", "#b91c1c60"],
    [Infinity, "#991b1b", "#450a0a50", "#991b1b70"],
  ];
  for (const [threshold, text, bg, border] of bands) {
    if (ratio <= threshold) return { bg, text, border, hasData: true };
  }
  const last = bands[bands.length - 1];
  return { text: last[1], bg: last[2], border: last[3], hasData: true };
}
