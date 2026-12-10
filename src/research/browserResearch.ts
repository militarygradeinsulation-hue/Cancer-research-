import type { DailyEvidenceFeedItem } from "../data/publishedEvidenceData";

type Study = {
  hasResults?: boolean;
  protocolSection?: {
    identificationModule?: { nctId?: string; briefTitle?: string };
    statusModule?: { overallStatus?: string; lastUpdatePostDateStruct?: { date?: string } };
    designModule?: { phases?: string[] };
    armsInterventionsModule?: { interventions?: { name?: string }[] };
    outcomesModule?: { primaryOutcomes?: { measure?: string }[] };
  };
};
type Article = { pmid?: string; title?: string; abstractText?: string };
export function toFinding(study: Study, article?: Article): DailyEvidenceFeedItem | null {
  const p = study.protocolSection;
  const nct = p?.identificationModule?.nctId;
  if (!nct || !/^NCT\d{8}$/.test(nct)) return null;
  const title = p?.identificationModule?.briefTitle || "Untitled registry record";
  const match = article?.pmid && /^\d+$/.test(article.pmid) &&
    new RegExp("\\b" + nct + "\\b", "i").test((article.title || "") + " " + (article.abstractText || ""));
  return {
    id: "live-" + nct,
    recordedDate: p?.statusModule?.lastUpdatePostDateStruct?.date || "Date not reported",
    drug: p?.armsInterventionsModule?.interventions?.map(x => x.name).filter(Boolean).join(" / ") || "Intervention not listed",
    eventType: study.hasResults ? "Trial Readout Posted" : "Registry Update",
    phase: p?.designModule?.phases?.join(" / ") || "Phase not reported",
    endpointLabel: p?.outcomesModule?.primaryOutcomes?.[0]?.measure || "Not reported",
    resultSummary: title + ". Registry status: " + (p?.statusModule?.overallStatus || "Not reported") + ". " + (study.hasResults ? "Registry reports posted results; effect size not assessed here." : "No posted results indicated by the registry."),
    uncertaintyNote: match ? "A PubMed-indexed article explicitly mentions this trial identifier. This does not confirm outcomes, efficacy, or publication independence." : "No exact identifier match was established in the literature search. Review the registry and original publication before drawing conclusions.",
    primarySourceLabel: "ClinicalTrials.gov (" + nct + ")",
    primarySourceUrl: "https://clinicaltrials.gov/study/" + nct,
    secondarySourceLabel: match ? "PubMed (identifier match)" : "Search PubMed (not verified)",
    secondarySourceTitle: match ? article?.title : undefined,
    secondarySourceUrl: match ? "https://pubmed.ncbi.nlm.nih.gov/" + article?.pmid + "/" : "https://pubmed.ncbi.nlm.nih.gov/?term=" + encodeURIComponent(nct),
    dualConfirmed: false,
  };
}
async function json<T>(url: string, outer: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (outer.aborted) abort();
  outer.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(abort, 15000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Research source returned HTTP " + response.status);
    return await response.json() as T;
  } finally {
    clearTimeout(timeout);
    outer.removeEventListener("abort", abort);
  }
}
export async function scanEvidence(topic: string, signal: AbortSignal) {
  const q = topic.trim();
  if (!q || q.length > 300) throw new Error("Enter a research topic of 1–300 characters.");
  const params = new URLSearchParams({ "query.cond": "cancer OR carcinoma OR leukemia OR melanoma", "query.term": q, pageSize: "6", sort: "LastUpdatePostDate:desc", format: "json" });
  const data = await json<{ studies?: Study[] }>("https://clinicaltrials.gov/api/v2/studies?" + params, signal);
  let literatureUnavailable = false;
  const studies = Array.isArray(data.studies) ? data.studies.slice(0, 6) : [];
  const findings: DailyEvidenceFeedItem[] = [];
  // Bound concurrent requests; article lookup never blocks registry availability indefinitely.
  for (let i = 0; i < studies.length; i += 3) {
    if (signal.aborted) throw new Error("Scan cancelled.");
    const batch = await Promise.all(studies.slice(i, i + 3).map(async study => {
      const nct = study.protocolSection?.identificationModule?.nctId;
      if (!nct || !/^NCT\d{8}$/.test(nct)) return null;
      let article: Article | undefined;
      try {
        const search = new URLSearchParams({ query: '"' + nct + '"', format: "json", resultType: "core", pageSize: "5" });
        const result = await json<{ resultList?: { result?: Article[] } }>("https://www.ebi.ac.uk/europepmc/webservices/rest/search?" + search, signal);
        article = result.resultList?.result?.find(a => a.pmid && new RegExp("\\b" + nct + "\\b", "i").test((a.title || "") + " " + (a.abstractText || "")));
      } catch { literatureUnavailable = true; }
      return toFinding(study, article);
    }));
    for (const record of batch) if (record) findings.push(record);
  }
  if (signal.aborted) throw new Error("Scan cancelled.");
  return { findings, literatureUnavailable, scannedAt: new Date().toISOString() };
}
export function createReviewChecklist(record: { endpoint: string; effectSize: string; uncertainty: string }) {
  const perspectives = [
    ["Clinical Oncology", "Check eligibility criteria, comparator, follow-up and applicability to the studied population.", "Biostatistics", "The observed effect generalizes beyond the trial population."],
    ["Pharmacology", "Inspect exposure, adverse event reporting, discontinuations and the original protocol.", "Clinical Oncology", "An efficacy endpoint alone establishes benefit-risk."],
    ["Evolutionary Biology", "Look for prespecified evidence on resistance and heterogeneity; do not infer mechanisms from survival alone.", "Pharmacology", "An average response captures all resistant subpopulations."],
    ["Immunology", "Check whether immune-related endpoints or biomarkers were measured and prospectively specified.", "Evolutionary Biology", "Mechanistic plausibility establishes a clinical outcome."],
    ["Biostatistics", "Inspect confidence intervals, missing data, multiplicity, censoring and whether the endpoint was prespecified.", "Clinical Oncology", "A point estimate is sufficient without uncertainty."],
    ["Cross-disciplinary", "Compare registry protocol and publication; record discrepancies and competing explanations.", "All perspectives", "Two source links constitute independent validation."],
  ];
  return {
    consensusPoints: ["Recorded endpoint: " + record.endpoint, "Reported effect metric: " + record.effectSize + " (from curated record; check the original source)."],
    disagreementPoints: ["Do the protocol and publication agree?", "Are reported outcomes mature, reproducible and clinically meaningful in the studied population?"],
    uncertaintySummary: record.uncertainty + " This checklist is not a new clinical conclusion.",
    reviewers: perspectives.map(([discipline, assessment, challengedDiscipline, namedAssumptionChallenged]) => ({ discipline, assessment, challengedDiscipline, namedAssumptionChallenged })),
  };
}
