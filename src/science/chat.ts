// Science Chat: a deterministic research assistant over the live collective state and the tumor engine.
// It answers from data the system holds and turns experiment requests into preregistered trials.
import type { DosingStrategy } from "../types/oncology";
import { AGENTS, CANCERS, agentById, cancerById, ENDPOINT_LABEL, type Endpoint } from "./trial";
import { Collective, paperTier, regimenLabel, STRAT_LABEL, TEAMS, type Hyp } from "./collective";

export type ChatAction = { label: string; kind: "paper-md" | "paper-tex" | "paper-html" | "registry" | "papers" | "transcript"; arg?: string };
export interface Reply { text: string; hid?: string; actions?: ChatAction[] }

const CANCER_ALIASES: Array<[RegExp, string]> = [
  [/\b(nsclc|lung)\b/i, "nsclc-adeno"], [/\b(pdac|pancrea\w*)\b/i, "pdac-pancreatic"], [/\b(gbm|glio\w*|brain)\b/i, "gbm-cns"],
  [/\b(tnbc|breast)\b/i, "tnbc-breast"], [/\b(crc|colorectal|colon|rectal)\b/i, "crc-colorectal"], [/\b(melanoma|skin)\b/i, "melanoma-braf"],
  [/\b(aml|leuk\w*)\b/i, "aml-hematologic"], [/\b(hcc|liver|hepato\w*)\b/i, "hcc-liver"], [/\b(urothelial|bladder)\b/i, "urothelial-nectin4"], [/\b(ovar\w*|cervi\w*|gyn\w*)\b/i, "ovarian-cervical-gyne"],
];
const STRAT_ALIASES: Array<[RegExp, DosingStrategy]> = [[/adaptive|gatenby/i, "ADAPTIVE_GATENBY"], [/metronomic/i, "METRONOMIC_FRACTIONATED"], [/sequential|trap/i, "SEQUENTIAL_EVOLUTIONARY_TRAP"], [/\b(mtd|continuous|maximum)\b/i, "MTD_CONTINUOUS"]];
const STOP = new Set(["with", "plus", "inhibitor", "therapy", "complex", "extract", "liposomal", "phytosome", "alkaloid", "copper", "gluconate", "polymorph", "sodium", "construct", "pill", "checkpoint", "antibody"]);
const agentKeys = AGENTS.map((a) => ({ id: a.id, keys: [a.id.toLowerCase(), ...a.name.toLowerCase().replace(/[()®™—–/+,]/g, " ").split(/\s+/).filter((w) => w.length > 4 && !STOP.has(w))] }));

export function findCancer(t: string) {
  for (const c of CANCERS) if (t.toLowerCase().includes(c.id) || t.toLowerCase().includes(c.name.toLowerCase().split(" (")[0])) return c;
  for (const [re, id] of CANCER_ALIASES) if (re.test(t)) return cancerById(id)!;
  return null;
}
export function findAgents(t: string) {
  const low = t.toLowerCase(), out: string[] = [];
  const hits = agentKeys.map((a) => ({ id: a.id, pos: Math.min(...a.keys.map((k) => { const i = low.indexOf(k); return i < 0 ? Infinity : i; })) })).filter((x) => x.pos < Infinity).sort((a, b) => a.pos - b.pos);
  for (const h of hits) if (!out.includes(h.id)) out.push(h.id);
  return out;
}
const findStrategy = (t: string) => STRAT_ALIASES.find(([re]) => re.test(t))?.[1];
const findEndpoint = (t: string): Endpoint => (/toxic|safety|side effect/i.test(t) ? "tox" : /resist/i.test(t) ? "res" : /survival|pfs|progression/i.test(t) ? "pfs" : /shrink|burden|volume/i.test(t) ? "burden" : /complete|cure|reversal/i.test(t) ? "cr" : "score");
const short = (id: string) => (agentById(id)?.name ?? id).split(" (")[0];
const fmt = (x: number | undefined, d = 2) => (x == null || !Number.isFinite(x) ? "NA" : x.toFixed(d));

export function describeHyp(h: Hyp): string {
  const e = h.primary?.ep[h.endpoint];
  const lines = [`${h.id} · ${h.status.toUpperCase()} · ${TEAMS.find((t) => t.id === h.team)?.name}`, h.statement, `Arm A: ${regimenLabel(h.a)}`, `Arm B: ${regimenLabel(h.b)}`, `Primary endpoint: ${ENDPOINT_LABEL[h.endpoint]} · n=${h.n} paired · protocol ${h.protocol} · seed ${h.seed}`];
  if (e) lines.push(`Result: difference ${fmt(e.diff)} (95% CI ${fmt(e.ci[0])} to ${fmt(e.ci[1])}), p=${e.p.toPrecision(2)}${h.q != null ? `, q=${h.q}` : ""}.`);
  if (h.challenges.length) lines.push("Challenges:", ...h.challenges.map((c) => `  ${c.passed ? "✓" : "✗"} ${c.name}: ${c.detail}`));
  if (h.status === "testing" || h.status === "challenging" || h.status === "preregistered") lines.push("Still running. I will post the verdict here when it lands.");
  return lines.join("\n");
}
function paperActions(h: Hyp): ChatAction[] {
  return paperTier(h) ? [{ label: "Paper .md", kind: "paper-md", arg: h.id }, { label: "LaTeX", kind: "paper-tex", arg: h.id }, { label: "Print / PDF", kind: "paper-html", arg: h.id }] : [];
}

export const HELP = `I answer from the live research state and run experiments for you. Try:
• "status" or "what is happening"
• "best regimen for colorectal"
• "findings" or "papers"
• "validation" (how accurate is the engine?)
• "explain osimertinib" · "list agents" · "list cancers"
• "test pembrolizumab in melanoma" (add-on to the current champion)
• "compare sacituzumab vs untreated in breast on survival"
• "try adaptive schedule for pancreatic" · "olaparib alone in ovarian on toxicity"
• Paste a hypothesis ID such as W1abc-FRO to see its protocol and challenges
• Upload .json (registry or idea list), .csv (cancer,a,b,strategy,endpoint) or .txt/.md (one request per line)
• "download registry" · "download papers" · "download chat"`;

export function respond(input: string, col: Collective): Reply {
  const t = input.trim(), low = t.toLowerCase(), s = col.s;
  if (!t || /^(help|\?|what can you do|commands)/.test(low)) return { text: HELP };

  const idm = t.match(/\b[CW][a-z0-9]{4,}-[A-Z]{3}\b/i);
  if (idm) {
    const h = s.hyps.find((x) => x.id.toLowerCase() === idm[0].toLowerCase());
    return h ? { text: describeHyp(h), hid: h.id, actions: paperActions(h) } : { text: `No hypothesis ${idm[0]} in the current registry (it may have been pruned or come from another session).` };
  }
  if (/download|export|save/.test(low)) {
    if (/chat|transcript|conversation/.test(low)) return { text: "Transcript ready.", actions: [{ label: "Download chat", kind: "transcript" }] };
    if (/paper|manuscript/.test(low)) return { text: `${s.hyps.filter((h) => paperTier(h)).length} manuscripts available.`, actions: [{ label: "All papers .md", kind: "papers" }] };
    return { text: `Registry with ${s.hyps.length} hypotheses, the frontier and validation results.`, actions: [{ label: "Registry .json", kind: "registry" }] };
  }
  if (/\b(status|happening|going on|progress|update|summary|overview)\b/.test(low)) {
    const by: Record<string, number> = {};
    for (const h of s.hyps) by[h.status] = (by[h.status] ?? 0) + 1;
    const active = TEAMS.map((tm) => (col.busy[tm.id] ? `• ${tm.name}: ${col.busy[tm.id]}` : "")).filter(Boolean);
    return { text: [`${col.running ? "Running" : "Paused"} · ${s.counters.trials.toLocaleString()} trials · ${s.counters.patients.toLocaleString()} virtual patients · ${s.hyps.length} hypotheses`, `Supported ${by.supported ?? 0} · fragile ${by.fragile ?? 0} · inconclusive ${by.inconclusive ?? 0} · refuted ${by.refuted ?? 0} · in progress ${(by.testing ?? 0) + (by.challenging ?? 0)}`, s.validation ? `Engine credibility: ${s.validation.credibility} (Spearman ρ=${fmt(s.validation.rho)} vs ${s.validation.cases.length} published trials)` : "Engine validation is still running.", "", "Right now:", ...active.slice(0, 9), "", "Latest:", ...s.events.slice(0, 5).map((e) => `• ${e.text}`)].join("\n") };
  }
  if (/valid|credib|accura|trust|reliable/.test(low)) {
    const v = s.validation;
    if (!v) return { text: "The validation team has not finished its first run yet." };
    return { text: [`The engine was checked against ${v.cases.length} published phase II/III trials on ${v.at.slice(0, 10)}.`, `Spearman ρ=${fmt(v.rho)}, pairwise concordance ${fmt(v.concordance * 100, 0)}%, outcome agreement ${fmt(v.signAgreement * 100, 0)}% → credibility ${v.credibility}.`, ...v.cases.map((c) => `• ${c.trial} (${c.drug}): published effect ${c.observed}, engine predicts ${fmt(c.predicted)}`), "", v.credibility === "low" ? "Plain meaning: the engine does not yet rank real drugs the way trials did, so in-model winners are released as model-limited preprints. Calibration with real dose-response and outcome data is the fix." : "Plain meaning: predictions broadly track published results, but every finding still needs laboratory and clinical confirmation.", v.note].join("\n") };
  }
  if (/\b(findings?|papers?|preprints?|manuscripts?|discover\w*|promising)\b/.test(low)) {
    const ps = s.hyps.filter((h) => paperTier(h)).sort((a, b) => (a.q ?? 1) - (b.q ?? 1)).slice(0, 6);
    if (!ps.length) return { text: "Nothing has survived the full challenge battery yet. Most hypotheses are refuted, which is expected." };
    return { text: ["Top manuscripts (lowest q first):", ...ps.map((h) => `• ${h.id} [${paperTier(h)}] ${h.statement} (p=${h.p?.toPrecision(2)}, q=${h.q})`)].join("\n"), actions: [{ label: "All papers .md", kind: "papers" }, ...ps.slice(0, 1).flatMap(paperActions)] };
  }
  if (/\b(teams?|who is working)\b/.test(low)) return { text: TEAMS.map((tm) => `• ${tm.name}: ${tm.focus}. Now: ${col.busy[tm.id] ?? "idle"}. Hypotheses: ${s.hyps.filter((h) => h.team === tm.id).length}`).join("\n") };
  if (/list (agents|drugs|compounds)/.test(low)) return { text: AGENTS.map((a) => `• ${a.name} — ${a.evidenceLevel}`).join("\n") };
  if (/list (cancers|tumou?rs|diseases)/.test(low)) return { text: CANCERS.map((c) => `• ${c.name} (drivers ${c.canonicalDrivers.slice(0, 3).join(", ")})`).join("\n") };

  const cancer = findCancer(t), agents = findAgents(t), strat = findStrategy(t);
  const wantsTest = /\b(test|try|trial|experiment|compare|versus|vs\.?|what if|add|run|simulate|swap|replace|alone|only|monotherapy)\b/.test(low);
  if (wantsTest) {
    if (!cancer) return { text: "Which cancer? Name one of: " + CANCERS.map((c) => c.name.split(" (")[0]).join(", ") + "." };
    const ch = s.frontier[cancer.id];
    if (!ch) return { text: "The collective is still seeding the champion regimens. Ask again in a few seconds." };
    const endpoint = findEndpoint(t);
    let a: { agentIds: string[]; strategy: DosingStrategy }, b: { agentIds: string[]; strategy: DosingStrategy };
    const vs = t.split(/\b(?:vs\.?|versus|compared (?:to|with)|against)\b/i);
    if (vs.length > 1) {
      const left = findAgents(vs[0]), rightText = vs.slice(1).join(" "), right = findAgents(rightText);
      if (!left.length) return { text: "I could not find any agent on the left side of the comparison. Try names like osimertinib, pembrolizumab, olaparib." };
      a = { agentIds: left.slice(0, 5), strategy: findStrategy(vs[0]) ?? strat ?? ch.strategy };
      b = /untreated|nothing|no treatment|placebo|control/i.test(rightText) ? { agentIds: [], strategy: "MTD_CONTINUOUS" } : right.length ? { agentIds: right.slice(0, 5), strategy: findStrategy(rightText) ?? strat ?? ch.strategy } : { agentIds: ch.agentIds, strategy: ch.strategy };
    } else if (agents.length && /\b(alone|only|monotherapy|by itself)\b/.test(low)) {
      a = { agentIds: agents.slice(0, 5), strategy: strat ?? "MTD_CONTINUOUS" }; b = { agentIds: [], strategy: "MTD_CONTINUOUS" };
    } else if (agents.length && /\b(swap|replace)\b/.test(low) && agents.length >= 2) {
      const [out, inn] = agents; a = { agentIds: ch.agentIds.map((id) => (id === out ? inn : id)), strategy: ch.strategy }; b = { agentIds: ch.agentIds, strategy: ch.strategy };
      if (!ch.agentIds.includes(out)) return { text: `${short(out)} is not in the ${cancer.name} champion (${ch.agentIds.map(short).join(" + ")}).` };
    } else if (agents.length) {
      const add = agents.filter((x) => !ch.agentIds.includes(x));
      if (!add.length) return { text: `${agents.map(short).join(", ")} is already in the ${cancer.name} champion. Try "${short(agents[0])} alone in ${cancer.name.split(" (")[0]}" or a swap.` };
      a = { agentIds: [...ch.agentIds, ...add].slice(0, 6), strategy: strat ?? ch.strategy }; b = { agentIds: ch.agentIds, strategy: ch.strategy };
    } else if (strat) {
      a = { agentIds: ch.agentIds, strategy: strat }; b = { agentIds: ch.agentIds, strategy: ch.strategy };
    } else return { text: `Name at least one agent or a schedule. The ${cancer.name} champion is ${regimenLabel({ agentIds: ch.agentIds, strategy: ch.strategy })}.` };
    try {
      const h = col.submitIdea({ cancerId: cancer.id, a, b, endpoint, note: t, by: "Science Chat" });
      return { text: `Preregistered ${h.id}.\n${h.statement}\nPrimary endpoint: ${ENDPOINT_LABEL[endpoint]} · ${h.n} paired virtual patients · minimal important difference ${h.delta} · protocol ${h.protocol}.\nIf it is positive, the red team will challenge it. I will post the verdict here.${h.exploratory ? "\nNote: it includes a preclinical or hypothetical agent, so it cannot become a full finding." : ""}`, hid: h.id };
    } catch (e) { return { text: e instanceof Error ? e.message : String(e) }; }
  }
  if (/\b(best|champion|frontier|leading|top regimen)\b/.test(low)) {
    const list = cancer ? [s.frontier[cancer.id]].filter(Boolean) : Object.values(s.frontier);
    if (!list.length) return { text: "Champions are still being seeded." };
    return { text: list.map((c) => `• ${cancerById(c.cancerId)?.name}: ${regimenLabel({ agentIds: c.agentIds, strategy: c.strategy })} · score ${fmt(c.score, 1)} · ${c.history.length - 1} upgrades (last ${c.since.slice(0, 10)}, via ${c.source})`).join("\n") + (s.validation?.credibility === "low" ? "\nThese are in-model champions; the engine's validation is currently low." : "") };
  }
  if (agents.length && /\b(explain|what is|what's|tell me|about|mechanism|info)\b/.test(low)) {
    const a = agentById(agents[0])!;
    const tested = s.hyps.filter((h) => h.focusAgent === a.id || h.a.agentIds.includes(a.id));
    return { text: [`${a.name}`, `${a.evidenceLevel} · ${a.category.replace(/_/g, " ").toLowerCase()}`, `Targets: ${a.primaryTargets.join(", ")}`, a.mechanismSummary, `Engine parameters: EC50 ${a.ec50MicroMolar} µM, half-life ${a.halfLifeHours} h, toxicity load ${a.toxicityLoad}, immunogenic boost ${a.immunogenicBoost}, BBB penetration ${a.bbbPenetration}.`, `In the collective: ${tested.length} hypotheses involve it (${tested.filter((h) => h.status === "supported" || paperTier(h)).length} survived the battery).`].join("\n") };
  }
  if (cancer) {
    const ch = s.frontier[cancer.id], hs = s.hyps.filter((h) => h.cancerId === cancer.id);
    return { text: [`${cancer.name} · ${cancer.organSystem}`, `Drivers: ${cancer.canonicalDrivers.join(", ")} · growth ${cancer.intrinsicGrowthRatePerDay}/day · TMB ${cancer.baselineTmb} · hypoxia ${cancer.baselineHypoxiaPct}%`, ch ? `Champion: ${regimenLabel({ agentIds: ch.agentIds, strategy: ch.strategy })} (score ${fmt(ch.score, 1)})` : "Champion: seeding", `Hypotheses: ${hs.length} (${hs.filter((h) => paperTier(h)).length} with manuscripts)`].join("\n") };
  }
  const words = low.split(/\W+/).filter((w) => w.length > 3);
  const matches = s.hyps.filter((h) => words.some((w) => h.statement.toLowerCase().includes(w))).slice(0, 5);
  if (matches.length) return { text: ["Related hypotheses:", ...matches.map((h) => `• ${h.id} [${h.status}] ${h.statement}`)].join("\n") };
  return { text: `I could not map that to the research data. Name a cancer, an agent, a hypothesis ID, or type "help".` };
}

/** Parse uploaded files into chat requests or idea specs. */
export function parseUpload(name: string, text: string): { registry?: unknown; requests: string[]; error?: string } {
  const lower = name.toLowerCase();
  try {
    if (lower.endsWith(".json")) {
      const d = JSON.parse(text);
      if (d && d.version === 1 && Array.isArray(d.hyps)) return { registry: d, requests: [] };
      const arr = Array.isArray(d) ? d : Array.isArray(d?.ideas) ? d.ideas : null;
      if (!arr) return { requests: [], error: "JSON must be a science registry or an array of ideas." };
      return { requests: arr.slice(0, 20).map((x: Record<string, unknown>) => typeof x === "string" ? x : `compare ${[x.a].flat().join(" ")} vs ${x.b ? [x.b].flat().join(" ") : "untreated"} in ${x.cancer} ${x.strategy ?? ""} on ${x.endpoint ?? "score"}`) };
    }
    if (lower.endsWith(".csv")) {
      const rows = text.split(/\r?\n/).filter((r) => r.trim());
      const head = rows[0].toLowerCase().split(",").map((x) => x.trim());
      const ix = (k: string) => head.indexOf(k);
      if (ix("cancer") < 0 || ix("a") < 0) return { requests: [], error: "CSV needs columns cancer,a and optionally b,strategy,endpoint (agents separated by +)." };
      return { requests: rows.slice(1, 21).map((r) => { const c = r.split(",").map((x) => x.trim()); return `compare ${c[ix("a")].replace(/\+/g, " ")} vs ${ix("b") >= 0 && c[ix("b")] ? c[ix("b")].replace(/\+/g, " ") : "untreated"} in ${c[ix("cancer")]} ${ix("strategy") >= 0 ? c[ix("strategy")] ?? "" : ""} on ${ix("endpoint") >= 0 ? c[ix("endpoint")] ?? "" : ""}`; }) };
    }
    return { requests: text.split(/\r?\n/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter((l) => l.length > 3 && !l.startsWith("#")).slice(0, 20) };
  } catch (e) {
    return { requests: [], error: "Could not read the file: " + (e instanceof Error ? e.message : String(e)) };
  }
}
export { STRAT_LABEL };

/** Compact grounding context for a language model. */
export function contextFor(col: Collective): string {
  const s = col.s, v = s.validation;
  const by: Record<string, number> = {};
  for (const h of s.hyps) by[h.status] = (by[h.status] ?? 0) + 1;
  return [
    `STATUS: ${col.running ? "running" : "paused"}; trials ${s.counters.trials}; virtual patients ${s.counters.patients}; hypotheses ${s.hyps.length}; ${Object.entries(by).map(([k, n]) => k + " " + n).join(", ")}`,
    v ? `VALIDATION: credibility ${v.credibility}, Spearman rho ${v.rho.toFixed(2)}, outcome agreement ${(v.signAgreement * 100).toFixed(0)}% over ${v.cases.length} published trials. ${v.cases.map((c) => `${c.trial}: published ${c.observed}, predicted ${c.predicted}`).join("; ")}` : "VALIDATION: pending",
    "CHAMPIONS: " + Object.values(s.frontier).map((c) => `${c.cancerId}=${c.agentIds.join("+")} [${c.strategy}] score ${c.score.toFixed(1)}`).join("; "),
    "TOP MANUSCRIPTS: " + s.hyps.filter((h) => paperTier(h)).slice(0, 8).map((h) => `${h.id} (${paperTier(h)}, q=${h.q}): ${h.statement}`).join(" | "),
    "RECENT EVENTS: " + s.events.slice(0, 10).map((e) => e.text).join(" | "),
    "CANCER IDS: " + CANCERS.map((c) => `${c.id}=${c.name}`).join("; "),
    "AGENT IDS: " + AGENTS.map((a) => `${a.id}=${a.name.split(" (")[0]} [${a.evidenceLevel}]`).join("; "),
  ].join("\n");
}

/** Turn a model-proposed experiment into a preregistered trial. */
export function runModelExperiment(col: Collective, e: { cancerId?: string; a?: string[]; b?: string[] | string; strategy?: string | null; endpoint?: string }, note: string): Reply {
  const c = e.cancerId ? cancerById(e.cancerId) : null;
  if (!c) return { text: "The proposed experiment named an unknown cancer, so it was not run." };
  const ch = s0(col).frontier[c.id];
  const strat = (["MTD_CONTINUOUS", "METRONOMIC_FRACTIONATED", "ADAPTIVE_GATENBY", "SEQUENTIAL_EVOLUTIONARY_TRAP"] as const).find((x) => x === e.strategy) ?? ch?.strategy ?? "ADAPTIVE_GATENBY";
  const aIds = (e.a ?? []).filter((id) => agentById(id)).slice(0, 6);
  if (!aIds.length) return { text: "The proposed experiment had no valid agents, so it was not run." };
  const b = e.b === "untreated" ? { agentIds: [], strategy: "MTD_CONTINUOUS" as const } : e.b === "champion" || !e.b ? (ch ? { agentIds: ch.agentIds, strategy: ch.strategy } : null) : { agentIds: (e.b as string[]).filter((id) => agentById(id)).slice(0, 6), strategy: strat };
  if (!b) return { text: "Champions are still seeding; try again shortly." };
  const endpoint = (["score", "pfs", "burden", "cr", "tox", "res"] as const).find((x) => x === e.endpoint) ?? "score";
  try {
    const h = col.submitIdea({ cancerId: c.id, a: { agentIds: aIds, strategy: strat }, b, endpoint, note, by: "Science Chat (Gemini)" });
    return { text: `Preregistered ${h.id}: ${h.statement} I will post the verdict here.`, hid: h.id };
  } catch (err) { return { text: err instanceof Error ? err.message : String(err) }; }
}
const s0 = (col: Collective) => col.s;
