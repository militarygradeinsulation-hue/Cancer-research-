// Autonomous research collective: observation -> falsifiable hypothesis -> preregistered paired in-silico trial
// -> statistics with multiplicity control -> red-team challenge battery -> verdict -> finding -> paper.
// Teams run concurrently; the executor decides whether jobs run in worker threads (browser) or inline (CI).
import { evaluatePairwiseSynergy } from "../engine/tumorSimulator";
import { PUBLISHED_EVIDENCE_RECORDS } from "../data/publishedEvidenceData";
import type { DosingStrategy, TherapeuticAgent } from "../types/oncology";
import { bh, hash, mean, rng, spearman, type PairedStats, type Rng } from "./math";
import { AGENTS, CANCERS, ENDPOINT_DIR, ENDPOINT_LABEL, agentById, cancerById, type ArmSpec, type Endpoint, type Job, type TrialResult, type TrialSpec } from "./trial";

export type TeamId = "synergy" | "evolution" | "immuno" | "pharm" | "pancancer" | "frontier" | "validation" | "redteam" | "liaison" | "user";
export interface Team { id: TeamId; name: string; focus: string; color: string }
export const TEAMS: Team[] = [
  { id: "frontier", name: "Frontier team", focus: "Champion vs challenger trials to beat the best regimen for each cancer", color: "#5cf08a" },
  { id: "synergy", name: "Combination synergy", focus: "Add-ons predicted to be synergistic with the current best regimen", color: "#7a9cff" },
  { id: "evolution", name: "Evolutionary dynamics", focus: "Dosing schedules and resistant-clone suppression", color: "#ffb347" },
  { id: "immuno", name: "Immuno-oncology", focus: "Immune add-ons and TMB-dependent benefit", color: "#c38bff" },
  { id: "pharm", name: "Pharmacology and safety", focus: "Lower-toxicity substitutions that keep efficacy", color: "#5ff0d0" },
  { id: "pancancer", name: "Pan-cancer translation", focus: "Do supported findings generalize to other tumor types?", color: "#ff7a59" },
  { id: "validation", name: "Model validation", focus: "Fact-checks the engine against published phase II/III trials", color: "#ffd24a" },
  { id: "redteam", name: "Red team", focus: "Replication, parameter sensitivity, specificity, safety and multiplicity challenges", color: "#ff5fae" },
  { id: "liaison", name: "Evidence liaison", focus: "Links hypotheses to registered trials and publications in the live ledger", color: "#93a29b" },
  { id: "user", name: "Your ideas", focus: "Experiments you submit through the Science Chat, uploads or the workbench", color: "#e5ebe7" },
];

export type Status = "preregistered" | "testing" | "challenging" | "supported" | "fragile" | "refuted" | "inconclusive";
export type Kind = "add-on" | "schedule" | "substitution" | "subgroup" | "generalization" | "champion" | "comparison";
export interface Challenge { name: string; passed: boolean; detail: string }
export interface Cite { label: string; url: string }
export interface Summary { n: number; ep: Record<Endpoint, PairedStats>; sub: TrialResult["sub"] }
export interface Hyp {
  id: string; source: "web" | "ci"; team: TeamId; kind: Kind; cancerId: string;
  statement: string; observation: string; rationale: string; h0: string; h1: string;
  a: ArmSpec; b: ArmSpec; endpoint: Endpoint; delta: number; margin?: number; subgroupKey?: "tmb" | "hypoxia"; focusAgent?: string;
  n: number; seed: number; protocol: string; status: Status; p?: number; q?: number;
  primary?: Summary; replication?: Summary; sensitivity?: number[]; specificity?: Array<{ comparator: string; benefit: number; p: number }>;
  challenges: Challenge[]; created: string; decided?: string; parent?: string; exploratory: boolean; citations: Cite[];
}
export interface Champion { cancerId: string; agentIds: string[]; strategy: DosingStrategy; score: number; since: string; source: string; history: Array<{ at: string; score: number; agentIds: string[]; strategy: DosingStrategy; by: string }> }
export interface ValidationCase { record: string; trial: string; drug: string; cancerId: string; agentIds: string[]; observed: number; outcome: string; predicted: number; p: number; url: string }
export interface Validation { at: string; cases: ValidationCase[]; rho: number; concordance: number; signAgreement: number; credibility: "low" | "moderate" | "high"; note: string }
export interface Ev { at: string; team: TeamId; text: string; hid?: string }
export interface State {
  version: 1; started: string; updated: string;
  hyps: Hyp[]; frontier: Record<string, Champion>; validation: Validation | null;
  counters: { trials: number; sims: number; patients: number };
  events: Ev[];
}
export interface LedgerRef { id: string; title: string; url: string }

export const emptyState = (): State => ({ version: 1, started: new Date().toISOString(), updated: new Date().toISOString(), hyps: [], frontier: {}, validation: null, counters: { trials: 0, sims: 0, patients: 0 }, events: [] });
const STRATS: DosingStrategy[] = ["MTD_CONTINUOUS", "METRONOMIC_FRACTIONATED", "ADAPTIVE_GATENBY", "SEQUENTIAL_EVOLUTIONARY_TRAP"];
export const STRAT_LABEL: Record<DosingStrategy, string> = { MTD_CONTINUOUS: "continuous maximum tolerated dose", METRONOMIC_FRACTIONATED: "metronomic fractionated dosing", ADAPTIVE_GATENBY: "adaptive (Gatenby) dosing", SEQUENTIAL_EVOLUTIONARY_TRAP: "sequential evolutionary-trap dosing" };
const short = (id: string) => (agentById(id)?.name ?? id).split(" (")[0];
export const regimenLabel = (a: ArmSpec) => (a.agentIds.length ? a.agentIds.map(short).join(" + ") : "no active treatment") + ` [${STRAT_LABEL[a.strategy]}]`;
const isExploratory = (id: string) => { const a = agentById(id); return !a || a.category === "EXPLORATORY_HYPOTHETICAL" || a.evidenceLevel === "Exploratory Hypothesis" || a.evidenceLevel === "Preclinical / Botanical"; };
/** Paper tier: full finding, model-limited preprint (only the model-credibility check failed), or none. */
export function paperTier(h: Hyp): "finding" | "preprint" | null {
  if (h.status === "supported") return "finding";
  if (h.status === "fragile" && h.challenges.length && h.challenges.filter((c) => !c.passed).every((c) => c.name === "Model credibility")) return "preprint";
  return null;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const sig = (h: Pick<Hyp, "kind" | "cancerId" | "a" | "b" | "endpoint" | "subgroupKey">) => [h.kind, h.cancerId, [...h.a.agentIds].sort().join(","), h.a.strategy, [...h.b.agentIds].sort().join(","), h.b.strategy, h.endpoint, h.subgroupKey ?? ""].join("|");
function cosine(a: TherapeuticAgent, b: TherapeuticAgent) {
  const ka = Object.keys(a.pathwayWeights) as Array<keyof typeof a.pathwayWeights>;
  let d = 0, na = 0, nb = 0;
  for (const k of ka) { const x = a.pathwayWeights[k] ?? 0, y = b.pathwayWeights[k] ?? 0; d += x * y; na += x * x; nb += y * y; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}

/** Published records the engine can be checked against (drug and indication mapped to engine agents and tumor profiles). */
const VALIDATION_MAP: Array<[string, string[], string]> = [
  ["Enfortumab Vedotin + Pembrolizumab", ["enfortumab-vedotin", "pembrolizumab"], "urothelial-nectin4"],
  ["Trastuzumab Deruxtecan (T-DXd)", ["trastuzumab-deruxtecan"], "tnbc-breast"],
  ["Osimertinib", ["osimertinib"], "nsclc-adeno"],
  ["Sacituzumab Govitecan", ["sacituzumab-govitecan"], "tnbc-breast"],
  ["Mirvetuximab Soravtansine", ["mirvetuximab-soravtansine"], "ovarian-cervical-gyne"],
  ["Trastuzumab Emtansine (T-DM1)", ["trastuzumab-emtansine"], "tnbc-breast"],
  ["Tisotumab Vedotin", ["tisotumab-vedotin"], "ovarian-cervical-gyne"],
  ["Datopotamab Deruxtecan (Dato-DXd)", ["datopotamab-deruxtecan"], "tnbc-breast"],
  ["Sotorasib", ["sotorasib-rmc6236"], "nsclc-adeno"],
  ["Atezolizumab + Paclitaxel", ["atezolizumab", "paclitaxel-nab"], "tnbc-breast"],
];

export interface CollectiveOpts {
  exec: (job: Job) => Promise<unknown>;
  source: "web" | "ci";
  state?: State;
  ledger?: LedgerRef[];
  includeExploratory?: boolean;
  pace?: number;
  n?: number;
}

export class Collective {
  s: State;
  running = false;
  private gen = 0;
  busy: Partial<Record<TeamId, string>> = {};
  private exec: CollectiveOpts["exec"];
  private r: Rng;
  private seq = 0;
  private opts: CollectiveOpts;
  private seen = new Set<string>();
  version = 0;

  constructor(opts: CollectiveOpts) {
    this.opts = opts;
    this.exec = opts.exec;
    this.s = opts.state ?? emptyState();
    this.r = rng((Date.now() ^ (Math.random() * 1e9)) >>> 0);
    for (const h of this.s.hyps) this.seen.add(sig(h));
  }
  private touch() { this.version++; this.s.updated = now(); }
  emit(team: TeamId, text: string, hid?: string) {
    this.s.events.unshift({ at: now(), team, text, hid });
    if (this.s.events.length > 250) this.s.events.length = 250;
    this.touch();
  }
  private pool() { return AGENTS.filter((a) => this.opts.includeExploratory || !isExploratory(a.id)); }
  private async trial(spec: TrialSpec): Promise<TrialResult> {
    const res = (await this.exec({ kind: "trial", spec })) as TrialResult;
    this.s.counters.trials++; this.s.counters.sims += res.sims; this.s.counters.patients += res.n;
    return res;
  }
  private newId(team: TeamId) { this.seq++; return `${this.opts.source === "ci" ? "C" : "W"}${Date.now().toString(36).slice(-5)}${this.seq.toString(36)}-${team.slice(0, 3).toUpperCase()}`; }

  stop() { this.running = false; }
  async start() {
    if (this.running) return;
    this.running = true;
    const gen = ++this.gen;
    this.emit("frontier", "Collective started: teams are seeding baselines and opening investigations in parallel.");
    await this.seedFrontier();
    const loops = TEAMS.map((t) => this.loop(t.id, gen));
    await Promise.all(loops);
  }

  // ---------- baselines ----------
  private async seedFrontier() {
    const missing = CANCERS.filter((c) => !this.s.frontier[c.id]);
    await Promise.all(missing.map(async (c, i) => {
      if (!this.running) return;
      this.busy.frontier = `Seeding baseline champion for ${c.name}`;
      const ids = (await this.exec({ kind: "solve", cancerId: c.id, includeExploratory: false })) as string[];
      const res = await this.trial({ cancerId: c.id, a: { agentIds: ids, strategy: "ADAPTIVE_GATENBY" }, b: { agentIds: [], strategy: "MTD_CONTINUOUS" }, n: 40, seed: 1000 + i });
      this.s.frontier[c.id] = { cancerId: c.id, agentIds: ids, strategy: "ADAPTIVE_GATENBY", score: +res.ep.score.meanA.toFixed(2), since: now(), source: "baseline optimizer", history: [{ at: now(), score: +res.ep.score.meanA.toFixed(2), agentIds: ids, strategy: "ADAPTIVE_GATENBY", by: "baseline optimizer" }] };
      this.emit("frontier", `Baseline champion for ${c.name}: ${ids.map(short).join(" + ")} (score ${res.ep.score.meanA.toFixed(1)}).`);
    }));
  }

  // ---------- team loops ----------
  private async loop(team: TeamId, gen: number) {
    await sleep(this.r.int(400));
    while (this.running && gen === this.gen) {
      try {
        if (team === "redteam" || team === "user") { await sleep(1000); continue; }
        if (team === "validation") { await this.validationLoop(); continue; }
        if (team === "liaison") { this.liaise(); await sleep(this.opts.pace ? 2500 : 0); if (!this.opts.pace) await sleep(5); continue; }
        const h = this.propose(team);
        if (!h) { this.busy[team] = "Waiting for new observations"; await sleep(this.opts.pace ? 1500 : 5); continue; }
        await this.investigate(h);
      } catch (e) {
        this.emit(team, "Job failed and was skipped: " + (e instanceof Error ? e.message : String(e)));
        await sleep(500);
      }
      await sleep(this.opts.pace ?? 0);
    }
    this.busy[team] = undefined;
  }

  private pickCancer() {
    const counts = new Map<string, number>();
    for (const h of this.s.hyps) counts.set(h.cancerId, (counts.get(h.cancerId) ?? 0) + 1);
    const w = CANCERS.map((c) => 1 / (1 + (counts.get(c.id) ?? 0)) + (100 - (this.s.frontier[c.id]?.score ?? 50)) / 400);
    let u = this.r.next() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < CANCERS.length; i++) { u -= w[i]; if (u <= 0) return CANCERS[i]; }
    return CANCERS[0];
  }

  private make(team: TeamId, p: Omit<Hyp, "id" | "source" | "team" | "n" | "seed" | "protocol" | "status" | "challenges" | "created" | "exploratory" | "citations">): Hyp | null {
    const key = sig(p);
    if (this.seen.has(key)) return null;
    this.seen.add(key);
    const n = this.opts.n ?? 40;
    const seed = this.r.int(2 ** 31);
    const proto = { ...p, n, seed, alpha: 0.05, test: "paired two-sided t-test", multiplicity: "Benjamini-Hochberg q<0.10", challenges: ["replication", "sensitivity", "specificity", "safety", "multiplicity", "model credibility", "evidence grade"] };
    const h: Hyp = { ...p, id: this.newId(team), source: this.opts.source, team, n, seed, protocol: hash(JSON.stringify(proto)), status: "preregistered", challenges: [], created: now(), exploratory: [...p.a.agentIds, ...p.b.agentIds].some(isExploratory), citations: [] };
    this.s.hyps.unshift(h);
    this.prune();
    this.emit(team, `Preregistered ${h.id}: ${h.statement}`, h.id);
    return h;
  }
  private prune() {
    if (this.s.hyps.length <= 500) return;
    const keep = this.s.hyps.filter((h) => h.status === "supported" || h.status === "fragile" || h.status === "testing" || h.status === "challenging");
    const rest = this.s.hyps.filter((h) => !keep.includes(h)).slice(0, Math.max(0, 500 - keep.length));
    this.s.hyps = [...keep, ...rest].sort((a, b) => (a.created < b.created ? 1 : -1));
  }

  private propose(team: TeamId): Hyp | null {
    const c = this.pickCancer(), ch = this.s.frontier[c.id];
    if (!ch) return null;
    const champ: ArmSpec = { agentIds: ch.agentIds, strategy: ch.strategy };
    const pool = this.pool().filter((a) => !ch.agentIds.includes(a.id));
    const base = { cancerId: c.id, b: champ };
    if (team === "synergy" && ch.agentIds.length < 5) {
      const scored = pool.map((x) => {
        const cells = ch.agentIds.map((y) => evaluatePairwiseSynergy(x, agentById(y)!, c));
        return { x, ci: mean(cells.map((k) => k.combinationIndex)), bliss: mean(cells.map((k) => k.blissExcessPct)) };
      }).sort((p, q) => p.ci - q.ci).slice(0, 10);
      const pick = this.r.pick(scored);
      if (!pick) return null;
      return this.make(team, { ...base, kind: "add-on", focusAgent: pick.x.id, a: { agentIds: [...ch.agentIds, pick.x.id], strategy: ch.strategy }, endpoint: "score", delta: 2,
        observation: `The pairwise synergy model predicts a mean Chou–Talalay combination index of ${pick.ci.toFixed(2)} (Bliss excess ${pick.bliss.toFixed(1)}%) between ${short(pick.x.id)} and the current ${c.name} champion agents.`,
        statement: `Adding ${short(pick.x.id)} to the ${c.name} champion regimen improves the composite benefit score by at least 2 points.`,
        rationale: `${pick.x.mechanismSummary}`,
        h0: `Adding ${short(pick.x.id)} does not change the composite score.`, h1: `Adding ${short(pick.x.id)} increases the composite score.` });
    }
    if (team === "evolution") {
      const s2 = this.r.pick(STRATS.filter((s) => s !== ch.strategy));
      const ep: Endpoint = this.r.next() < 0.5 ? "score" : "res";
      return this.make(team, { ...base, kind: "schedule", a: { agentIds: ch.agentIds, strategy: s2 }, endpoint: ep, delta: ep === "score" ? 1.5 : 3,
        observation: `The ${c.name} champion runs on ${STRAT_LABEL[ch.strategy]}; the cancer's modeled resistance mutation rate is ${c.mutationRateMu.toExponential(1)} per division.`,
        statement: `Switching the ${c.name} champion to ${STRAT_LABEL[s2]} ${ep === "score" ? "improves the composite score by at least 1.5 points" : "lowers the resistant clone fraction by at least 3 percentage points"}.`,
        rationale: `Evolutionary scheduling can delay competitive release of resistant clones (adaptive therapy) or exploit collateral sensitivity (sequential traps).`,
        h0: "Schedule has no effect.", h1: `${STRAT_LABEL[s2]} outperforms ${STRAT_LABEL[ch.strategy]}.` });
    }
    if (team === "immuno") {
      const io = pool.filter((a) => a.category === "IMMUNOTHERAPY_BIOLOGIC" && a.immunogenicBoost >= 0.15);
      const x = this.r.pick(io.length ? io : pool);
      if (!x || ch.agentIds.length >= 5) return null;
      const sub = this.r.next() < 0.5;
      return this.make(team, { ...base, kind: sub ? "subgroup" : "add-on", subgroupKey: sub ? "tmb" : undefined, focusAgent: x.id, a: { agentIds: [...ch.agentIds, x.id], strategy: ch.strategy }, endpoint: "score", delta: sub ? 1 : 2,
        observation: `${c.name} has a modeled baseline TMB of ${c.baselineTmb} mut/Mb; ${short(x.id)} carries an immunogenic boost of ${x.immunogenicBoost.toFixed(2)} in the engine.`,
        statement: sub ? `The benefit of adding ${short(x.id)} to the ${c.name} champion is larger in TMB-high than TMB-low virtual patients.` : `Adding ${short(x.id)} to the ${c.name} champion improves the composite score by at least 2 points.`,
        rationale: x.mechanismSummary,
        h0: sub ? "Treatment effect does not differ by TMB." : `${short(x.id)} adds no benefit.`, h1: sub ? "Treatment effect is larger when TMB is above the cohort median." : `${short(x.id)} adds benefit.` });
    }
    if (team === "pharm") {
      const tox = [...ch.agentIds].sort((p, q) => agentById(q)!.toxicityLoad - agentById(p)!.toxicityLoad)[0];
      const y = agentById(tox)!;
      const cands = pool.filter((a) => a.toxicityLoad < y.toxicityLoad * 0.85).map((a) => ({ a, sim: cosine(a, y) })).sort((p, q) => q.sim - p.sim).slice(0, 4);
      const pick = this.r.pick(cands);
      if (!pick) return null;
      return this.make(team, { ...base, kind: "substitution", focusAgent: pick.a.id, a: { agentIds: ch.agentIds.map((id) => (id === tox ? pick.a.id : id)), strategy: ch.strategy }, endpoint: "tox", delta: 0.1, margin: 3,
        observation: `${short(tox)} carries the highest modeled toxicity load (${y.toxicityLoad.toFixed(2)}) in the ${c.name} champion; ${short(pick.a.id)} has pathway-profile cosine similarity ${pick.sim.toFixed(2)} at load ${pick.a.toxicityLoad.toFixed(2)}.`,
        statement: `Replacing ${short(tox)} with ${short(pick.a.id)} in the ${c.name} champion lowers peak toxicity grade without losing more than 3 composite-score points.`,
        rationale: `Similar pathway coverage at lower toxicity load could widen the therapeutic window.`,
        h0: "The substitution does not lower toxicity, or it loses efficacy beyond the non-inferiority margin.", h1: "Toxicity falls and efficacy is non-inferior (margin 3 points)." });
    }
    if (team === "pancancer") {
      const src = this.s.hyps.filter((h) => h.status === "supported" && h.focusAgent && h.cancerId !== c.id && (h.kind === "add-on" || h.kind === "substitution" || h.kind === "generalization"));
      const h0 = this.r.pick(src);
      if (!h0 || ch.agentIds.includes(h0.focusAgent!) || ch.agentIds.length >= 5) return null;
      return this.make(team, { ...base, kind: "generalization", parent: h0.id, focusAgent: h0.focusAgent, a: { agentIds: [...ch.agentIds, h0.focusAgent!], strategy: ch.strategy }, endpoint: "score", delta: 2,
        observation: `Finding ${h0.id} supported ${short(h0.focusAgent!)} in ${cancerById(h0.cancerId)?.name}.`,
        statement: `The benefit of ${short(h0.focusAgent!)} observed in ${cancerById(h0.cancerId)?.name} generalizes to ${c.name}.`,
        rationale: `Transfer test: shared pathway dependencies between tumor types may or may not carry the effect.`,
        h0: "No benefit in the new tumor type.", h1: "The add-on benefit replicates in the new tumor type." });
    }
    if (team === "frontier") {
      const ops = ["swap", "strategy", ...(ch.agentIds.length < 5 ? ["add"] : []), ...(ch.agentIds.length > 2 ? ["drop"] : [])];
      const op = this.r.pick(ops);
      let ids = [...ch.agentIds], strat = ch.strategy, desc = "";
      if (op === "add") { const x = this.r.pick(pool); ids.push(x.id); desc = `adds ${short(x.id)}`; }
      else if (op === "drop") { const y = this.r.pick(ids); ids = ids.filter((i) => i !== y); desc = `drops ${short(y)}`; }
      else if (op === "swap") { const y = this.r.pick(ids), x = this.r.pick(pool); ids = ids.map((i) => (i === y ? x.id : i)); desc = `swaps ${short(y)} for ${short(x.id)}`; }
      else { strat = this.r.pick(STRATS.filter((s) => s !== ch.strategy)); desc = `moves to ${STRAT_LABEL[strat]}`; }
      return this.make(team, { ...base, kind: "champion", a: { agentIds: ids, strategy: strat }, endpoint: "score", delta: 1.5,
        observation: `The ${c.name} champion scores ${ch.score.toFixed(1)} (since ${ch.since.slice(0, 10)}, ${ch.history.length - 1} upgrades).`,
        statement: `A challenger that ${desc} beats the ${c.name} champion by at least 1.5 composite-score points.`,
        rationale: "Evolutionary search over regimens; every upgrade must survive the full challenge battery.",
        h0: "Challenger and champion are equivalent.", h1: "Challenger is superior." });
    }
    return null;
  }

  /** Submit an externally proposed experiment (chat, upload, workbench). It is preregistered and run immediately. */
  submitIdea(input: { cancerId: string; a: ArmSpec; b: ArmSpec; endpoint?: Endpoint; note?: string; by?: string }): Hyp {
    const c = cancerById(input.cancerId);
    if (!c) throw new Error("Unknown cancer " + input.cancerId);
    for (const id of [...input.a.agentIds, ...input.b.agentIds]) if (!agentById(id)) throw new Error("Unknown agent " + id);
    if (input.a.agentIds.join() === input.b.agentIds.join() && input.a.strategy === input.b.strategy) throw new Error("Both arms are identical.");
    const endpoint = input.endpoint ?? "score";
    const added = input.a.agentIds.filter((x) => !input.b.agentIds.includes(x));
    const removed = input.b.agentIds.filter((x) => !input.a.agentIds.includes(x));
    const kind: Kind = !added.length && !removed.length ? "schedule" : added.length === 1 && !removed.length && input.a.strategy === input.b.strategy ? "add-on" : added.length === 1 && removed.length === 1 ? "substitution" : "comparison";
    const key = sig({ kind, cancerId: c.id, a: input.a, b: input.b, endpoint, subgroupKey: undefined });
    const prior = this.s.hyps.find((h) => sig(h) === key);
    if (prior) return prior;
    this.seen.delete(key);
    const delta = endpoint === "score" ? 1.5 : endpoint === "pfs" ? 14 : endpoint === "tox" ? 0.1 : endpoint === "res" ? 3 : 3;
    const better = ENDPOINT_DIR[endpoint] > 0 ? "improves" : "lowers";
    const h = this.make("user", {
      kind: kind === "substitution" ? "comparison" : kind, cancerId: c.id, a: input.a, b: input.b, endpoint, delta, focusAgent: added.length === 1 ? added[0] : undefined,
      observation: input.note ? `Submitted by ${input.by ?? "a user"}: ${input.note.slice(0, 400)}` : `Submitted by ${input.by ?? "a user"}.`,
      statement: `In ${c.name}, ${regimenLabel(input.a)} ${better} ${ENDPOINT_LABEL[endpoint]} versus ${regimenLabel(input.b)}.`,
      rationale: added.length ? added.map((id) => agentById(id)!.mechanismSummary).join(" ") : "User-proposed comparison.",
      h0: "No difference between the regimens on the primary endpoint.", h1: `Arm A ${better} the primary endpoint by at least ${delta}.`,
    })!;
    void this.investigate(h).catch((e) => this.emit("user", `${h.id} failed: ${e instanceof Error ? e.message : String(e)}`, h.id));
    return h;
  }

  // ---------- testing ----------
  private evaluate(h: Hyp, s: Summary) {
    if (h.kind === "subgroup" && h.subgroupKey) {
      const g = s.sub[h.subgroupKey];
      const eff = g.hi - g.lo;
      return { benefit: eff, p: g.p, sig: g.p < 0.05 && eff > 0 && s.ep.score.diff > 0, meets: eff >= h.delta };
    }
    const e = s.ep[h.endpoint], benefit = ENDPOINT_DIR[h.endpoint] * e.diff;
    let ok = e.p < 0.05 && benefit > 0;
    if (h.kind === "substitution") ok = ok && s.ep.score.ci[0] > -(h.margin ?? 3);
    return { benefit, p: e.p, sig: ok, meets: benefit >= h.delta };
  }
  private summarize(r: TrialResult): Summary { return { n: r.n, ep: r.ep, sub: r.sub }; }
  private refreshQ() {
    const tested = this.s.hyps.filter((h) => h.p != null);
    const q = bh(tested.map((h) => h.p!));
    tested.forEach((h, i) => (h.q = +q[i].toPrecision(3)));
  }

  private async investigate(h: Hyp) {
    const spec = { cancerId: h.cancerId, a: h.a, b: h.b, n: h.n, seed: h.seed };
    h.status = "testing"; this.busy[h.team] = `Testing ${h.id} on ${h.n} virtual patients`; this.touch();
    const prim = this.summarize(await this.trial(spec));
    h.primary = prim;
    const ev = this.evaluate(h, prim);
    h.p = ev.p; this.refreshQ();
    if (!ev.sig) {
      h.status = ev.benefit <= 0 || ev.p > 0.25 ? "refuted" : "inconclusive";
      h.decided = now();
      this.emit(h.team, `${h.id} ${h.status}: effect ${ev.benefit.toFixed(2)} on ${h.kind === "subgroup" ? "TMB interaction" : h.endpoint}, p=${ev.p.toPrecision(2)}.`, h.id);
      return;
    }
    if (!ev.meets) {
      h.status = "inconclusive"; h.decided = now();
      this.emit(h.team, `${h.id} inconclusive: statistically significant (p=${ev.p.toPrecision(2)}) but below the preregistered minimal important difference (${ev.benefit.toFixed(2)} < ${h.delta}).`, h.id);
      return;
    }
    h.status = "challenging"; this.busy.redteam = `Challenging ${h.id}`; this.touch();
    this.emit("redteam", `Red team opened a challenge battery on ${h.id} (primary p=${ev.p.toPrecision(2)}, effect ${ev.benefit.toFixed(2)}).`, h.id);
    const addOn = h.focusAgent && (h.kind === "add-on" || h.kind === "generalization" || h.kind === "subgroup");
    const zs = addOn ? this.pool().filter((a) => !h.a.agentIds.includes(a.id) && Math.abs(a.toxicityLoad - (agentById(h.focusAgent!)?.toxicityLoad ?? 0)) < 0.12).sort(() => this.r.next() - 0.5).slice(0, 3) : [];
    const [rep, sens, spec2] = await Promise.all([
      this.trial({ ...spec, seed: (h.seed + 7919) % 2 ** 31, n: Math.ceil(h.n * 1.5) }),
      Promise.all([0, 1, 2, 3].map((k) => this.trial({ ...spec, seed: (h.seed + 104729 * (k + 1)) % 2 ** 31, n: Math.max(20, Math.ceil(h.n / 2)), perturb: h.seed + k + 1 }))),
      Promise.all(zs.map((z) => this.trial({ ...spec, b: { agentIds: [...h.b.agentIds, z.id], strategy: h.b.strategy }, seed: (h.seed + 31337) % 2 ** 31 }).then((r) => ({ comparator: z.id, benefit: r.ep.score.diff, p: r.ep.score.p })))),
    ]);
    h.replication = this.summarize(rep);
    h.sensitivity = sens.map((r) => +this.evaluate(h, this.summarize(r)).benefit.toFixed(3));
    h.specificity = spec2.map((x) => ({ ...x, benefit: +x.benefit.toFixed(3), p: +x.p.toPrecision(3) }));
    const repEv = this.evaluate(h, h.replication);
    const sensPos = h.sensitivity.filter((b) => b > 0).length;
    const toxUp = Math.max(prim.ep.tox.diff, rep.ep.tox.diff);
    const val = this.s.validation;
    const ch: Challenge[] = [
      { name: "Independent replication", passed: repEv.sig, detail: `New cohort (n=${rep.n}, new seed): effect ${repEv.benefit.toFixed(2)}, p=${repEv.p.toPrecision(2)}.` },
      { name: "Parameter sensitivity", passed: sensPos >= 3, detail: `Effect stayed positive in ${sensPos}/4 runs with drug and tumor parameters perturbed ±20% (log-normal).` },
      { name: "Multiplicity control", passed: (h.q ?? 1) < 0.1, detail: `Benjamini–Hochberg q=${h.q} across ${this.s.hyps.filter((x) => x.p != null).length} primary tests.` },
      { name: "Safety guard", passed: h.endpoint === "tox" || toxUp <= 0.35, detail: `Largest increase in mean peak toxicity grade across primary and replication: ${toxUp.toFixed(2)} (limit 0.35).` },
      { name: "Model credibility", passed: !!val && val.credibility !== "low", detail: val ? `Engine-vs-trial validation: Spearman ρ=${val.rho.toFixed(2)}, sign agreement ${(val.signAgreement * 100).toFixed(0)}% (${val.credibility}).` : "No validation run available yet." },
      { name: "Evidence grade", passed: !h.exploratory, detail: h.exploratory ? "Depends on a preclinical, botanical or hypothetical agent whose engine parameters lack clinical calibration." : "All agents have phase II/III, repurposed-clinical or regulatory evidence entries." },
    ];
    if (zs.length) {
      const m = mean(h.specificity.map((x) => x.benefit)), pos = h.specificity.filter((x) => x.benefit > 0).length;
      ch.splice(2, 0, { name: "Specificity vs other add-ons", passed: m > 0 && pos >= Math.ceil(zs.length * 0.66), detail: `Against ${zs.length} toxicity-matched alternative add-ons (${zs.map((z) => short(z.id)).join(", ")}), mean score advantage ${m.toFixed(2)}; better in ${pos}/${zs.length}.` });
    }
    h.challenges = ch;
    h.status = ch.every((c) => c.passed) ? "supported" : "fragile";
    h.decided = now();
    this.busy.redteam = undefined;
    const failed = ch.filter((c) => !c.passed).map((c) => c.name);
    this.emit("redteam", `${h.id} ${h.status === "supported" ? "SURVIVED all challenges and is now a finding" : "is fragile; failed: " + failed.join(", ")}.`, h.id);
    if (paperTier(h)) this.promote(h, ev.benefit);
    this.liaise(h);
  }

  private promote(h: Hyp, benefit: number) {
    const ch = this.s.frontier[h.cancerId];
    const isChampionArm = !!ch && h.b.agentIds.join() === ch.agentIds.join() && h.b.strategy === ch.strategy;
    const scoreGain = h.primary!.ep.score.diff;
    if (ch && isChampionArm && h.kind !== "subgroup" && scoreGain > 0) {
      ch.agentIds = [...h.a.agentIds]; ch.strategy = h.a.strategy; ch.score = +(ch.score + scoreGain).toFixed(2); ch.since = now(); ch.source = h.id;
      ch.history.push({ at: now(), score: ch.score, agentIds: ch.agentIds, strategy: ch.strategy, by: h.id });
      this.emit("frontier", `New ${h.status === "supported" ? "" : "in-model "}champion for ${cancerById(h.cancerId)?.name}: ${regimenLabel(h.a)}, score ${ch.score.toFixed(1)} (+${scoreGain.toFixed(1)}) via ${h.id}.`, h.id);
    }
    void benefit;
  }

  // ---------- evidence liaison ----------
  liaise(target?: Hyp) {
    const h = target ?? this.s.hyps.find((x) => (x.status === "supported" || x.status === "fragile") && !x.citations.length);
    if (!h) { this.busy.liaison = "All decided hypotheses are linked"; return; }
    this.busy.liaison = `Linking ${h.id} to the evidence ledger`;
    const ids = [...new Set([...h.a.agentIds, ...h.b.agentIds])];
    const keys = ids.map((id) => (agentById(id)?.name ?? "").split(/[ (/+]/)[0].toLowerCase()).filter((k) => k.length > 4);
    const cites: Cite[] = [];
    for (const r of PUBLISHED_EVIDENCE_RECORDS) if (keys.some((k) => r.drugName.toLowerCase().includes(k))) cites.push({ label: `${r.pivotalTrialName} (${r.nctId}): ${r.drugName}, ${r.indication}. ${r.primarySource.label}`, url: r.primarySource.url });
    for (const e of this.opts.ledger ?? []) if (keys.some((k) => e.title.toLowerCase().includes(k))) cites.push({ label: `${e.title} [${e.id}]`, url: e.url });
    h.citations = cites.slice(0, 8);
    if (!h.citations.length) h.citations = [{ label: "No matching registered trial or publication in the current ledger snapshot (gap).", url: "" }];
    this.emit("liaison", `Linked ${h.id} to ${cites.length} ledger or published records${cites.length ? "" : " (evidence gap flagged)"}.`, h.id);
  }

  // ---------- model validation (fact checks) ----------
  private async validationLoop() {
    const v = this.s.validation;
    if (v && Date.now() - Date.parse(v.at) < 30 * 60 * 1000) { this.busy.validation = `Last validation ρ=${v.rho.toFixed(2)}; next re-check scheduled`; await sleep(this.opts.pace ? 5000 : 50); return; }
    this.busy.validation = "Re-running engine predictions for published trials";
    const seed = this.r.int(2 ** 31);
    const cases: ValidationCase[] = [];
    await Promise.all(VALIDATION_MAP.map(async ([drug, ids, cancerId], i) => {
      const rec = PUBLISHED_EVIDENCE_RECORDS.find((r) => r.drugName === drug);
      if (!rec || !ids.every(agentById) || !cancerById(cancerId)) return;
      const r = await this.trial({ cancerId, a: { agentIds: ids, strategy: "MTD_CONTINUOUS" }, b: { agentIds: [], strategy: "MTD_CONTINUOUS" }, n: 30, seed: seed + i });
      cases.push({ record: rec.id, trial: rec.pivotalTrialName, drug, cancerId, agentIds: ids, observed: rec.standardizedEffectMagnitudePct, outcome: rec.resultOutcome, predicted: +r.ep.score.diff.toFixed(2), p: r.ep.score.p, url: rec.primarySource.url });
    }));
    if (cases.length < 4) return;
    const rho = spearman(cases.map((c) => c.predicted), cases.map((c) => c.observed));
    let agree = 0, pairs = 0;
    for (let i = 0; i < cases.length; i++) for (let j = i + 1; j < cases.length; j++) { if (cases[i].observed === cases[j].observed) continue; pairs++; if (Math.sign(cases[i].predicted - cases[j].predicted) === Math.sign(cases[i].observed - cases[j].observed)) agree++; }
    const med = [...cases.map((c) => c.predicted)].sort((a, b) => a - b)[Math.floor(cases.length / 2)];
    const judged = cases.filter((c) => c.outcome !== "Mixed");
    const signAgreement = judged.length ? judged.filter((c) => (c.outcome === "Positive") === c.predicted >= med).length / judged.length : 0;
    const credibility = rho >= 0.6 && signAgreement >= 0.75 ? "high" : rho >= 0.3 && signAgreement >= 0.6 ? "moderate" : "low";
    this.s.validation = { at: now(), cases, rho, concordance: pairs ? agree / pairs : 0, signAgreement, credibility,
      note: "Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment." };
    this.emit("validation", `Validation on ${cases.length} published trials: Spearman ρ=${rho.toFixed(2)}, pairwise concordance ${((pairs ? agree / pairs : 0) * 100).toFixed(0)}%, outcome agreement ${(signAgreement * 100).toFixed(0)}%. Credibility: ${credibility}.`);
  }
}

/** Merge a saved state into another (CI snapshot + browser session). */
export function mergeStates(base: State, extra: State): State {
  const by = new Map(base.hyps.map((h) => [h.id, h]));
  for (const h of extra.hyps) if (!by.has(h.id)) by.set(h.id, h);
  const frontier = { ...base.frontier };
  for (const [k, c] of Object.entries(extra.frontier)) if (!frontier[k] || c.score > frontier[k].score) frontier[k] = c;
  const val = [base.validation, extra.validation].filter(Boolean).sort((a, b) => (a!.at < b!.at ? 1 : -1))[0] ?? null;
  return { ...base, hyps: [...by.values()].sort((a, b) => (a.created < b.created ? 1 : -1)).slice(0, 600), frontier, validation: val, counters: { trials: Math.max(base.counters.trials, extra.counters.trials), sims: Math.max(base.counters.sims, extra.counters.sims), patients: Math.max(base.counters.patients, extra.counters.patients) }, events: [...base.events, ...extra.events].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 250) };
}
export { ENDPOINT_LABEL };

/** Shrink stored state: decided negative results keep only their primary and composite endpoints. */
export function compactState(s: State, maxHyps = 450): State {
  const r2 = (x: number) => +x.toPrecision(4);
  const slim = (st: PairedStats): PairedStats => ({ meanA: r2(st.meanA), sdA: r2(st.sdA), meanB: r2(st.meanB), sdB: r2(st.sdB), diff: r2(st.diff), sdDiff: r2(st.sdDiff), ci: [r2(st.ci[0]), r2(st.ci[1])], t: r2(st.t), p: +st.p.toPrecision(3), dz: r2(st.dz), n: st.n });
  const hyps = s.hyps.slice(0, maxHyps).map((h) => {
    if (!h.primary) return h;
    const neg = h.status === "refuted" || h.status === "inconclusive";
    const keys = (neg ? [...new Set<Endpoint>([h.endpoint, "score"])] : (Object.keys(h.primary.ep) as Endpoint[]));
    const ep = Object.fromEntries(keys.map((k) => [k, slim(h.primary!.ep[k])])) as Record<Endpoint, PairedStats>;
    const rep = h.replication && !neg ? { ...h.replication, ep: Object.fromEntries(Object.entries(h.replication.ep).map(([k, v]) => [k, slim(v)])) as Record<Endpoint, PairedStats> } : undefined;
    return { ...h, primary: { ...h.primary, ep }, replication: rep };
  });
  return { ...s, hyps, events: s.events.slice(0, 120) };
}
