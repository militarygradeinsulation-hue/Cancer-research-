// In-silico paired trials on virtual patient cohorts, run on the OncoMatrix tumor engine.
// Pure functions: identical in browser workers and in the CI runner.
import { runOncologySimulation, solveOptimalRegimen } from "../engine/tumorSimulator";
import { PAN_CANCER_ATLAS, THERAPEUTIC_AGENTS } from "../data/oncologyAtlas";
import type { CancerTypeProfile, DosingStrategy, PatientDigitalTwin, TherapeuticAgent, SimulationSummary } from "../types/oncology";
import { paired, welch, rng, type PairedStats, type Rng } from "./math";

export type Endpoint = "score" | "pfs" | "burden" | "cr" | "tox" | "res";
export const ENDPOINTS: Endpoint[] = ["score", "pfs", "burden", "cr", "tox", "res"];
export const ENDPOINT_LABEL: Record<Endpoint, string> = {
  score: "composite benefit score (0–100)",
  pfs: "progression-free survival (days, 365-day horizon)",
  burden: "tumor burden response index (50 = stable)",
  cr: "complete reversal probability (%)",
  tox: "peak CTCAE toxicity grade",
  res: "resistant clone fraction at day 365 (%)",
};
/** +1: higher is better, -1: lower is better */
export const ENDPOINT_DIR: Record<Endpoint, 1 | -1> = { score: 1, pfs: 1, burden: 1, cr: 1, tox: -1, res: -1 };

export interface ArmSpec { agentIds: string[]; strategy: DosingStrategy }
export interface TrialSpec {
  cancerId: string;
  a: ArmSpec; // experimental
  b: ArmSpec; // comparator
  n: number;
  seed: number;
  perturb?: number; // seed for model-parameter perturbation (sensitivity analysis)
  perturbScale?: number;
}
export interface TrialResult {
  n: number;
  ep: Record<Endpoint, PairedStats>;
  /** effect of A–B on the composite score in high vs low TMB and hypoxia halves */
  sub: { tmb: { hi: number; lo: number; p: number }; hypoxia: { hi: number; lo: number; p: number } };
  sims: number;
  ms: number;
}

export const CANCERS = PAN_CANCER_ATLAS;
export const AGENTS = THERAPEUTIC_AGENTS;
export const agentById = (id: string) => AGENTS.find((a) => a.id === id);
export const cancerById = (id: string) => CANCERS.find((c) => c.id === id);

/** Virtual patient drawn from broad adult oncology distributions, conditioned on the tumor type. */
export function sampleTwin(c: CancerTypeProfile, r: Rng): PatientDigitalTwin {
  const age = Math.round(Math.min(88, Math.max(28, 63 + 11 * r.normal())));
  const u = r.next();
  return {
    age,
    weightKg: +Math.min(140, Math.max(42, 76 + 15 * r.normal())).toFixed(1),
    heightCm: +Math.min(200, Math.max(145, 170 + 9 * r.normal())).toFixed(0),
    egfrMlMin: +Math.min(130, Math.max(20, 118 - 0.8 * age + 14 * r.normal())).toFixed(0),
    cyp3a4Phenotype: u < 0.7 ? "NORMAL" : u < 0.85 ? "INTERMEDIATE" : u < 0.93 ? "POOR" : "ULTRA_RAPID",
    initialTumorVolumeCm3: +Math.min(250, Math.max(2, Math.exp(Math.log(32) + 0.75 * r.normal()))).toFixed(1),
    tmbMutPerMb: +Math.max(0.3, Math.exp(Math.log(Math.max(0.5, c.baselineTmb)) + 0.6 * r.normal())).toFixed(1),
    hypoxiaFractionPct: +Math.min(85, Math.max(2, c.baselineHypoxiaPct + 9 * r.normal())).toFixed(0),
    priorLinesOfTherapy: Math.min(4, Math.floor(-Math.log(1 - r.next() * 0.98) * 0.9)),
  };
}

const lognorm = (r: Rng, s: number) => Math.exp(s * r.normal());
function perturbAgent(a: TherapeuticAgent, r: Rng, s: number): TherapeuticAgent {
  return { ...a, ec50MicroMolar: a.ec50MicroMolar * lognorm(r, s), toxicityLoad: Math.min(0.6, a.toxicityLoad * lognorm(r, s)), immunogenicBoost: Math.min(0.6, a.immunogenicBoost * lognorm(r, s)), halfLifeHours: a.halfLifeHours * lognorm(r, s) };
}
function perturbCancer(c: CancerTypeProfile, r: Rng, s: number): CancerTypeProfile {
  return { ...c, intrinsicGrowthRatePerDay: c.intrinsicGrowthRatePerDay * lognorm(r, s), mutationRateMu: c.mutationRateMu * lognorm(r, s) };
}

/** Per-patient endpoints from one engine run. */
export function endpoints(s: SimulationSummary) {
  const ratio = Math.max(1e-4, s.finalVolumeCm3 / Math.max(1e-4, s.initialVolumeCm3));
  const burden = Math.max(0, Math.min(100, 50 - 25 * Math.log(ratio)));
  const pfsN = (Math.min(365, s.medianPfsDays) / 365) * 100;
  const score = 0.5 * pfsN + 0.3 * burden + 0.2 * s.completeReversalProbabilityPct - 30 * Math.max(0, s.peakToxicityGrade - 2);
  return { score, pfs: Math.min(365, s.medianPfsDays), burden, cr: s.completeReversalProbabilityPct, tox: s.peakToxicityGrade, res: s.resistantCloneFractionEndPct };
}

function resolveAgents(ids: string[], pr: Rng | null, s: number) {
  return ids.map((id) => {
    const a = agentById(id);
    if (!a) throw new Error("Unknown agent " + id);
    return pr ? perturbAgent(a, pr, s) : a;
  });
}

export function runTrial(spec: TrialSpec): TrialResult {
  const t0 = Date.now();
  const base = cancerById(spec.cancerId);
  if (!base) throw new Error("Unknown cancer " + spec.cancerId);
  const pr = spec.perturb != null ? rng(spec.perturb) : null;
  const s = spec.perturbScale ?? 0.2;
  const cancer = pr ? perturbCancer(base, pr, s) : base;
  const A = resolveAgents(spec.a.agentIds, pr, s), B = resolveAgents(spec.b.agentIds, pr, s);
  const r = rng(spec.seed);
  const cols: Record<Endpoint, [number[], number[]]> = { score: [[], []], pfs: [[], []], burden: [[], []], cr: [[], []], tox: [[], []], res: [[], []] };
  const tmb: number[] = [], hyp: number[] = [], dScore: number[] = [];
  for (let i = 0; i < spec.n; i++) {
    const tw = sampleTwin(cancer, r);
    const ea = endpoints(runOncologySimulation(cancer, A, tw, spec.a.strategy, { fastScreening: true, cohortSize: 12 }));
    const eb = endpoints(runOncologySimulation(cancer, B, tw, spec.b.strategy, { fastScreening: true, cohortSize: 12 }));
    for (const k of Object.keys(cols) as Endpoint[]) { cols[k][0].push(ea[k]); cols[k][1].push(eb[k]); }
    tmb.push(tw.tmbMutPerMb); hyp.push(tw.hypoxiaFractionPct); dScore.push(ea.score - eb.score);
  }
  const ep = {} as Record<Endpoint, PairedStats>;
  for (const k of Object.keys(cols) as Endpoint[]) ep[k] = paired(cols[k][0], cols[k][1]);
  const split = (cov: number[]) => {
    const med = [...cov].sort((x, y) => x - y)[Math.floor(cov.length / 2)];
    const hi = dScore.filter((_, i) => cov[i] >= med), lo = dScore.filter((_, i) => cov[i] < med);
    const w = welch(hi, lo);
    return { hi: hi.reduce((a, b) => a + b, 0) / Math.max(1, hi.length), lo: lo.reduce((a, b) => a + b, 0) / Math.max(1, lo.length), p: w.p };
  };
  return { n: spec.n, ep, sub: { tmb: split(tmb), hypoxia: split(hyp) }, sims: spec.n * 2, ms: Date.now() - t0 };
}

/** Baseline regimen from the existing greedy/beam optimizer, used to seed each cancer's champion. */
export function solveBaseline(cancerId: string, includeExploratory: boolean) {
  const c = cancerById(cancerId)!;
  const tw = sampleTwin(c, rng(7));
  const pool = includeExploratory ? AGENTS : AGENTS.filter((a) => a.evidenceLevel !== "Preclinical / Botanical" && a.evidenceLevel !== "Exploratory Hypothesis" && a.category !== "EXPLORATORY_HYPOTHETICAL");
  return solveOptimalRegimen(c, pool, tw, "ADAPTIVE_GATENBY", includeExploratory).map((a) => a.id);
}

export type Job = { kind: "trial"; spec: TrialSpec } | { kind: "solve"; cancerId: string; includeExploratory: boolean };
export function runJob(job: Job): TrialResult | string[] {
  return job.kind === "trial" ? runTrial(job.spec) : solveBaseline(job.cancerId, job.includeExploratory);
}
