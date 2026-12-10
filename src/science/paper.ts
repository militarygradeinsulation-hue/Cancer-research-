// Academic manuscript generator for findings of the autonomous collective (Markdown, LaTeX, HTML).
import { agentById, cancerById, ENDPOINT_LABEL, ENDPOINTS, type Endpoint } from "./trial";
import { paperTier, regimenLabel, STRAT_LABEL, type Hyp, type State } from "./collective";

type Table = { caption: string; head: string[]; rows: string[][] };
type Section = { h: string; p: string[]; table?: Table; list?: string[] };
export interface Manuscript { title: string; authors: string; date: string; tier: "finding" | "preprint"; abstract: Array<[string, string]>; keywords: string[]; sections: Section[]; references: string[] }

const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "NA");
const pf = (p: number) => (p < 0.0001 ? "<0.0001" : p.toPrecision(2));
const short = (id: string) => (agentById(id)?.name ?? id).split(" (")[0];
const REPO = "https://github.com/militarygradeinsulation-hue/Cancer-research-";

const METHOD_REFS = [
  "Chou TC, Talalay P. Quantitative analysis of dose-effect relationships: the combined effects of multiple drugs or enzyme inhibitors. Adv Enzyme Regul. 1984;22:27-55.",
  "Goldie JH, Coldman AJ. A mathematic model for relating the drug sensitivity of tumors to their spontaneous mutation rate. Cancer Treat Rep. 1979;63(11-12):1727-1733.",
  "Gatenby RA, Silva AS, Gillies RJ, Frieden BR. Adaptive therapy. Cancer Res. 2009;69(11):4894-4903.",
  "Benjamini Y, Hochberg Y. Controlling the false discovery rate: a practical and powerful approach to multiple testing. J R Stat Soc Series B. 1995;57(1):289-300.",
  "American Society of Mechanical Engineers. V&V 40-2018: Assessing credibility of computational modeling through verification and validation: application to medical devices. ASME; 2018.",
];

export function buildManuscript(h: Hyp, s: State): Manuscript | null {
  const tier = paperTier(h);
  if (!tier || !h.primary) return null;
  const c = cancerById(h.cancerId)!;
  const P = h.primary, R = h.replication, v = s.validation;
  const e = P.ep[h.endpoint], sc = P.ep.score;
  const agentsInvolved = [...new Set([...h.a.agentIds, ...h.b.agentIds])].map((id) => agentById(id)!).filter(Boolean);
  const title = `${h.statement.replace(/\.$/, "")}: a preregistered in-silico paired trial with adversarial challenge${tier === "preprint" ? " (model-limited preprint)" : ""}`;
  const effectTxt = h.kind === "subgroup" ? `the treatment effect on the composite score was ${f(P.sub.tmb.hi - P.sub.tmb.lo)} points larger in TMB-high than TMB-low virtual patients (Welch p=${pf(P.sub.tmb.p)})` : `the paired mean difference in ${ENDPOINT_LABEL[h.endpoint]} was ${f(e.diff)} (95% CI ${f(e.ci[0])} to ${f(e.ci[1])}; p=${pf(e.p)}; Benjamini–Hochberg q=${h.q}; standardized effect d_z=${f(e.dz)})`;
  const passed = h.challenges.filter((x) => x.passed).length;
  const abstract: Array<[string, string]> = [
    ["Background", `${h.observation} We tested whether ${h.statement.charAt(0).toLowerCase() + h.statement.slice(1)}`],
    ["Methods", `Preregistered protocol ${h.protocol} compared ${regimenLabel(h.a)} with ${regimenLabel(h.b)} in a paired design: each of ${P.n} virtual patients with ${c.name} received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was ${ENDPOINT_LABEL[h.endpoint]}. Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, ${h.specificity?.length ? "specificity against matched alternative add-ons, " : ""}a safety guard, model-credibility and evidence-grade checks.`],
    ["Results", `In the primary cohort ${effectTxt}. The composite benefit score changed by ${f(sc.diff)} points (95% CI ${f(sc.ci[0])} to ${f(sc.ci[1])}).${R ? ` Replication in a new cohort (n=${R.n}) gave ${f(R.ep[h.endpoint].diff)} (p=${pf(R.ep[h.endpoint].p)}).` : ""} The hypothesis passed ${passed} of ${h.challenges.length} challenges.`],
    ["Conclusions", tier === "finding" ? `Within the model, the effect is statistically robust, replicable and insensitive to moderate parameter error. It is a computational hypothesis for laboratory and clinical investigation, not evidence of clinical benefit.` : `The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=${v ? f(v.rho) : "NA"}). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.`],
  ];
  const statTable: Table = {
    caption: `Primary cohort (n=${P.n}, paired). A = ${regimenLabel(h.a)}; B = ${regimenLabel(h.b)}.`,
    head: ["Endpoint", "A mean (SD)", "B mean (SD)", "Difference A−B", "95% CI", "p", "d_z"],
    rows: ENDPOINTS.map((k: Endpoint) => { const x = P.ep[k]; return [ENDPOINT_LABEL[k] + (k === h.endpoint ? " (primary)" : ""), `${f(x.meanA)} (${f(x.sdA)})`, `${f(x.meanB)} (${f(x.sdB)})`, f(x.diff), `${f(x.ci[0])} to ${f(x.ci[1])}`, pf(x.p), f(x.dz)]; }),
  };
  const chTable: Table = { caption: "Red-team challenge battery.", head: ["Challenge", "Result", "Detail"], rows: h.challenges.map((x) => [x.name, x.passed ? "Passed" : "Failed", x.detail]) };
  const valTable: Table | undefined = v ? { caption: `Engine validation against published trials (run ${v.at.slice(0, 10)}).`, head: ["Trial", "Drug", "Engine tumor profile", "Published standardized effect", "Predicted score gain vs untreated"], rows: v.cases.map((k) => [k.trial, k.drug, cancerById(k.cancerId)?.name ?? k.cancerId, String(k.observed), f(k.predicted)]) } : undefined;
  const sections: Section[] = [
    { h: "1. Introduction", p: [
      `${c.name} (${c.organSystem}) is driven in the engine by ${c.canonicalDrivers.join(", ")}, with a modeled intrinsic growth rate of ${c.intrinsicGrowthRatePerDay} per day, resistance mutation rate ${c.mutationRateMu}, baseline hypoxia ${c.baselineHypoxiaPct}% and TMB ${c.baselineTmb} mutations/Mb.`,
      `Observation that prompted this study: ${h.observation}`,
      `Mechanistic rationale: ${h.rationale}`,
      `Null hypothesis (H0): ${h.h0} Alternative (H1): ${h.h1}`,
    ] },
    { h: "2. Methods", p: [
      `2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.`,
      `2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: ${h.seed}.`,
      `2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: ${regimenLabel(h.a)}. Arm B: ${regimenLabel(h.b)}.`,
      `2.4 Endpoints. Primary: ${ENDPOINT_LABEL[h.endpoint]}. The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: ${h.delta}${h.margin ? `; non-inferiority margin on the composite score: ${h.margin} points` : ""}.`,
      `2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. ${h.kind === "subgroup" ? "Effect modification by TMB used a Welch test of per-patient differences above vs below the cohort median. " : ""}False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash ${h.protocol} was fixed before data generation.`,
      `2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; ${h.specificity?.length ? "(c) specificity, comparing the add-on with toxicity-matched alternative add-ons; " : ""}a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.`,
    ] },
    { h: "3. Results", p: [`Primary analysis: ${effectTxt}.`, R ? `Replication (n=${R.n}): primary-endpoint difference ${f(R.ep[h.endpoint].diff)} (95% CI ${f(R.ep[h.endpoint].ci[0])} to ${f(R.ep[h.endpoint].ci[1])}; p=${pf(R.ep[h.endpoint].p)}).` : "", h.sensitivity?.length ? `Sensitivity runs (benefit on the primary endpoint): ${h.sensitivity.map((x) => f(x)).join(", ")}.` : "", h.specificity?.length ? `Specificity: ${h.specificity.map((x) => `${short(x.comparator)} ${f(x.benefit)} (p=${pf(x.p)})`).join("; ")}.` : "", `Subgroups: composite-score effect ${f(P.sub.tmb.hi)} in TMB-high vs ${f(P.sub.tmb.lo)} in TMB-low (p=${pf(P.sub.tmb.p)}); ${f(P.sub.hypoxia.hi)} in high-hypoxia vs ${f(P.sub.hypoxia.lo)} in low-hypoxia (p=${pf(P.sub.hypoxia.p)}).`].filter(Boolean), table: statTable },
    { h: "4. Adversarial challenge", p: [`${passed} of ${h.challenges.length} challenges were passed.`], table: chTable },
    { h: "5. Model credibility", p: [v ? `Across ${v.cases.length} published trials, engine predictions correlated with published standardized effects with Spearman ρ=${f(v.rho)}; pairwise rank concordance was ${f(v.concordance * 100, 0)}% and outcome agreement ${f(v.signAgreement * 100, 0)}% (credibility: ${v.credibility}). ${v.note}` : "No validation run was available when this manuscript was generated."], table: valTable },
    { h: "6. Discussion", p: [
      tier === "finding" ? `The effect survived replication, parameter perturbation and multiplicity control, which reduces the chance that it is a statistical artifact or an artifact of one parameter set. It remains a property of the model; external validity depends on how well the engine's pathway weights, pharmacokinetics and resistance dynamics reflect human tumors.` : `The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.`,
      `Agents involved: ${agentsInvolved.map((a) => `${a.name} (${a.evidenceLevel}; ${a.mechanismSummary})`).join(" ")}`,
      `Real-world context from the live evidence ledger: ${h.citations.length ? h.citations.map((x) => x.label).join(" | ") : "not yet linked."}`,
    ] },
    { h: "7. Limitations", list: [
      "All data are simulated; no patient, animal or laboratory experiment was performed.",
      "Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.",
      "Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.",
      "Virtual cohort distributions are generic and not matched to any trial population.",
      "Mapped validation indications are approximate (see Section 5).",
      "Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.",
    ], p: [] },
    { h: "8. Conclusion", p: [abstract[3][1]] },
    { h: "Data and code availability", p: [`Protocol ${h.protocol}, seed ${h.seed}, hypothesis ${h.id} (${h.source === "ci" ? "scheduled autonomous run" : "interactive session"}). Code: ${REPO} (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.`] },
    { h: "Declarations", p: ["Generated automatically by the OncoMatrix Autonomous Research Collective. Not peer reviewed. Not medical advice. Requires review by qualified oncologists, pharmacologists and statisticians before any use."] },
  ];
  const refs = [...METHOD_REFS, ...h.citations.filter((x) => x.url).map((x) => `${x.label}. ${x.url}`)];
  return { title, authors: "OncoMatrix Autonomous Research Collective (in-silico agents); human review pending", date: (h.decided ?? h.created).slice(0, 10), tier, abstract, keywords: [c.name, ...h.a.agentIds.map(short), STRAT_LABEL[h.a.strategy], "in-silico trial", "virtual cohort", "computational oncology"], sections, references: refs };
}

const mdTable = (t: Table) => `*${t.caption}*\n\n| ${t.head.join(" | ")} |\n| ${t.head.map(() => "---").join(" | ")} |\n${t.rows.map((r) => `| ${r.map((x) => x.replace(/\|/g, "/")).join(" | ")} |`).join("\n")}\n`;
export function toMarkdown(m: Manuscript) {
  let s = `# ${m.title}\n\n**${m.authors}**  \n${m.date} · ${m.tier === "finding" ? "Computational finding" : "Model-limited preprint"} · Not peer reviewed\n\n## Abstract\n\n${m.abstract.map(([k, v]) => `**${k}.** ${v}`).join("\n\n")}\n\n**Keywords:** ${m.keywords.join("; ")}\n\n`;
  for (const sec of m.sections) {
    s += `## ${sec.h}\n\n${sec.p.join("\n\n")}\n\n`;
    if (sec.list) s += sec.list.map((x) => `- ${x}`).join("\n") + "\n\n";
    if (sec.table) s += mdTable(sec.table) + "\n";
  }
  return s + `## References\n\n${m.references.map((r, i) => `${i + 1}. ${r}`).join("\n")}\n`;
}
const tex = (x: string) => x.replace(/\\/g, "\\textbackslash{}").replace(/([&%$#_{}])/g, "\\$1").replace(/~/g, "\\textasciitilde{}").replace(/\^/g, "\\textasciicircum{}").replace(/</g, "$<$").replace(/>/g, "$>$").replace(/≥/g, "$\\geq$").replace(/≤/g, "$\\leq$").replace(/±/g, "$\\pm$").replace(/−/g, "--").replace(/–/g, "--").replace(/—/g, "---").replace(/ρ/g, "$\\rho$").replace(/σ/g, "$\\sigma$").replace(/α/g, "$\\alpha$").replace(/×/g, "$\\times$").replace(/·/g, "$\\cdot$").replace(/³/g, "$^3$");
export function toLatex(m: Manuscript) {
  const tab = (t: Table) => `\\begin{table}[h]\\centering\\small\\caption{${tex(t.caption)}}\n\\begin{tabular}{${t.head.map((_, i) => (i ? "p{2.1cm}" : "p{3.6cm}")).join("")}}\\toprule\n${t.head.map(tex).join(" & ")}\\\\\\midrule\n${t.rows.map((r) => r.map(tex).join(" & ") + "\\\\").join("\n")}\n\\bottomrule\\end{tabular}\\end{table}\n`;
  let s = `\\documentclass[11pt]{article}\n\\usepackage[margin=1in]{geometry}\\usepackage{booktabs}\\usepackage[hidelinks]{hyperref}\\usepackage[T1]{fontenc}\\usepackage[utf8]{inputenc}\n\\title{${tex(m.title)}}\\author{${tex(m.authors)}}\\date{${m.date} --- ${m.tier === "finding" ? "Computational finding" : "Model-limited preprint"}, not peer reviewed}\n\\begin{document}\\maketitle\n\\begin{abstract}\n${m.abstract.map(([k, v]) => `\\textbf{${tex(k)}.} ${tex(v)}`).join("\n\n")}\n\\end{abstract}\n\\noindent\\textbf{Keywords:} ${tex(m.keywords.join("; "))}\n`;
  for (const sec of m.sections) {
    s += `\\section*{${tex(sec.h)}}\n${sec.p.map(tex).join("\n\n")}\n`;
    if (sec.list) s += `\\begin{itemize}\n${sec.list.map((x) => `\\item ${tex(x)}`).join("\n")}\n\\end{itemize}\n`;
    if (sec.table) s += tab(sec.table);
  }
  return s + `\\begin{thebibliography}{99}\n${m.references.map((r, i) => `\\bibitem{r${i + 1}} ${tex(r)}`).join("\n")}\n\\end{thebibliography}\n\\end{document}\n`;
}
const he = (x: string) => x.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export function toHtml(m: Manuscript) {
  const tab = (t: Table) => `<table><caption>${he(t.caption)}</caption><thead><tr>${t.head.map((x) => `<th>${he(x)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((x) => `<td>${he(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${he(m.title)}</title><style>body{font:16px/1.6 Georgia,"Times New Roman",serif;max-width:780px;margin:40px auto;padding:0 20px;color:#111}h1{font-size:24px;line-height:1.25}h2{font-size:18px;margin-top:28px}.meta{color:#555;font-size:14px}.abs{background:#f4f6f5;padding:14px 18px;border-left:3px solid #0d8f45}table{border-collapse:collapse;width:100%;font:13px/1.4 Arial,sans-serif;margin:12px 0}th,td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left;vertical-align:top}caption{text-align:left;font-style:italic;margin-bottom:6px}ol{font-size:14px}@media print{body{margin:0}}</style></head><body><h1>${he(m.title)}</h1><p class="meta">${he(m.authors)}<br>${m.date} · ${m.tier === "finding" ? "Computational finding" : "Model-limited preprint"} · Not peer reviewed</p><div class="abs">${m.abstract.map(([k, v]) => `<p><strong>${he(k)}.</strong> ${he(v)}</p>`).join("")}<p><strong>Keywords:</strong> ${he(m.keywords.join("; "))}</p></div>${m.sections.map((sec) => `<h2>${he(sec.h)}</h2>${sec.p.map((x) => `<p>${he(x)}</p>`).join("")}${sec.list ? `<ul>${sec.list.map((x) => `<li>${he(x)}</li>`).join("")}</ul>` : ""}${sec.table ? tab(sec.table) : ""}`).join("")}<h2>References</h2><ol>${m.references.map((r) => `<li>${he(r)}</li>`).join("")}</ol></body></html>`;
}
