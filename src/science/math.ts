// Seeded randomness and the statistics used by the autonomous research collective.

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    while (u === 0) u = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
  return { next, normal, int: (n: number) => Math.floor(next() * n), pick: <T>(xs: T[]) => xs[Math.floor(next() * xs.length)] };
}
export type Rng = ReturnType<typeof rng>;

export function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0);
export function sd(x: number[]) {
  if (x.length < 2) return 0;
  const m = mean(x);
  return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1));
}

// Regularized incomplete beta (Numerical Recipes continued fraction), used for Student t tails.
function betacf(a: number, b: number, x: number) {
  const MAXIT = 200, EPS = 3e-12, FPMIN = 1e-300;
  let c = 1, d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a - 1 + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + 1 + m2));
    d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}
function lgamma(z: number): number {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  z -= 1;
  let x = c[0];
  for (let i = 1; i < g + 2; i++) x += c[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}
export function ibeta(x: number, a: number, b: number) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
}
/** Two-sided p-value for Student t with df degrees of freedom. */
export function tTwoSided(t: number, df: number) {
  if (!isFinite(t)) return 0;
  if (df <= 0) return 1;
  return ibeta(df / (df + t * t), df / 2, 0.5);
}
/** Two-sided 97.5% t quantile by bisection. */
export function tCrit(df: number, alpha = 0.05) {
  let lo = 0, hi = 50;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (tTwoSided(mid, df) > alpha) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

export interface PairedStats { meanA: number; sdA: number; meanB: number; sdB: number; diff: number; sdDiff: number; ci: [number, number]; t: number; p: number; dz: number; n: number }
export function paired(a: number[], b: number[]): PairedStats {
  const d = a.map((v, i) => v - b[i]);
  const n = d.length, md = mean(d), s = sd(d), se = s / Math.sqrt(n);
  const t = se > 1e-12 ? md / se : md === 0 ? 0 : Math.sign(md) * 1e6;
  const tc = tCrit(n - 1);
  return { meanA: mean(a), sdA: sd(a), meanB: mean(b), sdB: sd(b), diff: md, sdDiff: s, ci: [md - tc * se, md + tc * se], t, p: se > 1e-12 ? tTwoSided(t, n - 1) : md === 0 ? 1 : 0, dz: s > 1e-12 ? md / s : 0, n };
}
export function welch(x: number[], y: number[]) {
  const mx = mean(x), my = mean(y), vx = sd(x) ** 2 / Math.max(1, x.length), vy = sd(y) ** 2 / Math.max(1, y.length);
  const se = Math.sqrt(vx + vy);
  if (se < 1e-12) return { diff: mx - my, t: 0, p: 1 };
  const t = (mx - my) / se;
  const df = (vx + vy) ** 2 / ((vx * vx) / Math.max(1, x.length - 1) + (vy * vy) / Math.max(1, y.length - 1));
  return { diff: mx - my, t, p: tTwoSided(t, df) };
}
/** Benjamini–Hochberg adjusted q-values, same order as input. */
export function bh(ps: number[]) {
  const n = ps.length, idx = ps.map((p, i) => [p, i] as const).sort((a, b) => a[0] - b[0]);
  const q = new Array<number>(n);
  let min = 1;
  for (let k = n - 1; k >= 0; k--) {
    const [p, i] = idx[k];
    min = Math.min(min, (p * n) / (k + 1));
    q[i] = Math.min(1, min);
  }
  return q;
}
export function spearman(x: number[], y: number[]) {
  const rank = (v: number[]) => {
    const s = v.map((val, i) => [val, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(v.length);
    for (let i = 0; i < s.length; ) {
      let j = i;
      while (j + 1 < s.length && s[j + 1][0] === s[i][0]) j++;
      for (let k = i; k <= j; k++) r[s[k][1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(x), ry = rank(y), mx = mean(rx), my = mean(ry);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < x.length; i++) { num += (rx[i] - mx) * (ry[i] - my); dx += (rx[i] - mx) ** 2; dy += (ry[i] - my) ** 2; }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}
