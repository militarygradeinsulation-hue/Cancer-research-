// Research triangulation: checks whether independent METHOD families (randomized trials,
// observational studies, regulatory labels, curated clinical development) each contain
// evidence for one intervention-condition claim. Presence means evidence exists, not that
// it is favorable. Direction and size of effect must be read in the linked sources.

export type Family = "randomized" | "observational" | "regulatory" | "development" | "synthesis" | "preprint" | "integrity";
export type LineStatus = "present" | "absent" | "flag" | "error";
export type EvidenceLine = {
  id: string;
  family: Family;
  source: string;
  method: string;
  status: LineStatus;
  count: number;
  detail: string;
  url: string;
  ids: string[];
  meta?: Record<string, number>;
};
export type Grade = "Converging" | "Partial" | "Thin" | "Insufficient";
export type Triangulation = {
  query: { intervention: string; condition: string };
  fetchedAt: string;
  lines: EvidenceLine[];
  families: { id: Family; label: string; scored: boolean; status: LineStatus }[];
  independentFamilies: number;
  scoredFamilies: number;
  grade: Grade;
  conflicts: string[];
  caveats: string[];
};

export const FAMILIES: { id: Family; label: string; scored: boolean; note: string }[] = [
  { id: "randomized", label: "Randomized trials", scored: true, note: "Registry records with posted results, or randomized trial publications." },
  { id: "observational", label: "Observational studies", scored: true, note: "Cohort and case-control designs. Different biases from trials (confounding, not selection into a protocol)." },
  { id: "regulatory", label: "Regulatory label", scored: true, note: "FDA label text names the condition. Reflects a regulator's benefit-risk review." },
  { id: "development", label: "Curated clinical development", scored: true, note: "Open Targets / ChEMBL highest clinical phase for this drug in a matching disease." },
  { id: "synthesis", label: "Systematic reviews", scored: false, note: "Not independent: they pool the same trials. Shown for context." },
  { id: "preprint", label: "Preprints", scored: false, note: "Not peer reviewed. Never counted as support." },
  { id: "integrity", label: "Retractions", scored: false, note: "Any retraction is flagged for review." },
];

const SCORED = FAMILIES.filter((f) => f.scored).map((f) => f.id);

export function summarize(query: { intervention: string; condition: string }, lines: EvidenceLine[], fetchedAt = new Date().toISOString()): Triangulation {
  const statusOf = (fam: Family): LineStatus => {
    const own = lines.filter((l) => l.family === fam);
    if (own.some((l) => l.status === "present")) return "present";
    if (own.some((l) => l.status === "flag")) return "flag";
    if (own.length && own.every((l) => l.status === "error")) return "error";
    return "absent";
  };
  const families = FAMILIES.map((f) => ({ id: f.id, label: f.label, scored: f.scored, status: statusOf(f.id) }));
  const present = (fam: Family) => families.find((f) => f.id === fam)?.status === "present";
  const independentFamilies = SCORED.filter(present).length;
  const grade: Grade =
    independentFamilies >= 4 || (independentFamilies === 3 && present("randomized") && present("regulatory")) ? "Converging"
    : independentFamilies >= 2 ? "Partial"
    : independentFamilies === 1 ? "Thin"
    : "Insufficient";

  const line = (id: string) => lines.find((l) => l.id === id);
  const n = (id: string) => (line(id)?.status === "error" ? 0 : line(id)?.count || 0);
  const conflicts: string[] = [];
  const registry = line("registry");
  const completedP3 = registry?.meta?.completedPhase3WithResults || 0;
  const devPhase = line("opentargets")?.meta?.maxPhase ?? -1;
  if (completedP3 >= 2 && !present("regulatory") && devPhase < 4)
    conflicts.push(`${completedP3} completed Phase 3 trials posted results, yet there is no label indication and no approved phase. Results may be negative or unpublished: read the registry results.`);
  if (present("regulatory") && !present("randomized"))
    conflicts.push("A label names this condition but no randomized evidence matched the search terms. Try synonyms or the specific subtype.");
  if (present("observational") && !present("randomized"))
    conflicts.push("Only observational evidence was found. Confounding is not ruled out: no trial has tested it under randomization.");
  const ok = (id: string) => line(id)?.status !== "error";
  if (ok("preprint") && ok("rct-literature") && ok("registry") && n("preprint") > 0 && n("preprint") >= n("rct-literature") + n("registry"))
    conflicts.push("Preprints outnumber peer-reviewed randomized reports. Much of this signal has not passed peer review.");
  if (n("retracted") > 0)
    conflicts.push(`${n("retracted")} retracted publication(s) match this claim. Check none of them underpin other records.`);
  if (devPhase >= 3 && !present("regulatory") && line("fda-label")?.status === "absent")
    conflicts.push("Curated development reports Phase 3 or later, but no FDA label names this condition. It may be approved elsewhere or under another indication name.");
  const errors = lines.filter((l) => l.status === "error").map((l) => l.source);
  const caveats = [
    "Presence means evidence exists, not that it is favorable. Read the direction and size of effect in each linked source.",
    "Counts depend on the search terms; synonyms, brand names and subtypes change them.",
    "A registry record and a publication about the same trial are one study, so they share a family.",
  ];
  if (errors.length) caveats.push(`Unavailable sources this run: ${[...new Set(errors)].join(", ")}. Their families are not scored as absent evidence.`);
  return { query, fetchedAt, lines, families, independentFamilies, scoredFamilies: SCORED.length, grade, conflicts, caveats };
}

// ---------- live fetchers (browser and Node 18+) ----------
async function getJson<T>(url: string, signal: AbortSignal, init: RequestInit = {}): Promise<{ status: number; body: T | null }> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal.aborted) abort();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 25000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal, headers: { Accept: "application/json", ...(init.headers || {}) } });
    if (res.status === 404) return { status: 404, body: null };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { status: res.status, body: (await res.json()) as T };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
const clean = (s: string) => s.replace(/["\\]/g, "").trim();
const errLine = (base: Omit<EvidenceLine, "status" | "count" | "detail" | "ids">, e: unknown): EvidenceLine =>
  ({ ...base, status: "error", count: 0, detail: e instanceof Error ? e.message : "Source unavailable", ids: [] });

type Study = { hasResults?: boolean; protocolSection?: { identificationModule?: { nctId?: string }; statusModule?: { overallStatus?: string }; designModule?: { phases?: string[]; designInfo?: { allocation?: string } } } };
async function registryLine(i: string, c: string, signal: AbortSignal): Promise<EvidenceLine> {
  const url = `https://clinicaltrials.gov/search?intr=${encodeURIComponent(i)}&cond=${encodeURIComponent(c)}`;
  const base = { id: "registry", family: "randomized" as Family, source: "ClinicalTrials.gov", method: "Randomized trials with posted results", url };
  try {
    const params = new URLSearchParams({
      "query.intr": i, "query.cond": c, pageSize: "200", countTotal: "true", format: "json",
      fields: "protocolSection.identificationModule.nctId,protocolSection.statusModule.overallStatus,protocolSection.designModule.phases,protocolSection.designModule.designInfo.allocation,hasResults",
    });
    const { body } = await getJson<{ totalCount?: number; studies?: Study[] }>("https://clinicaltrials.gov/api/v2/studies?" + params, signal);
    const studies = body?.studies || [];
    const randomized = studies.filter((s) => s.protocolSection?.designModule?.designInfo?.allocation === "RANDOMIZED");
    const withResults = randomized.filter((s) => s.hasResults);
    const p3 = (s: Study) => (s.protocolSection?.designModule?.phases || []).includes("PHASE3");
    const completedPhase3WithResults = withResults.filter((s) => p3(s) && s.protocolSection?.statusModule?.overallStatus === "COMPLETED").length;
    const total = body?.totalCount ?? studies.length;
    return {
      ...base, status: withResults.length ? "present" : "absent", count: withResults.length,
      detail: `${total} registered studies; ${randomized.length} randomized${studies.length < total ? " (first 200 checked)" : ""}; ${withResults.length} randomized with posted results; ${randomized.filter(p3).length} randomized Phase 3.`,
      ids: withResults.slice(0, 8).map((s) => s.protocolSection?.identificationModule?.nctId || "").filter(Boolean),
      meta: { total, randomized: randomized.length, withResults: withResults.length, completedPhase3WithResults },
    };
  } catch (e) { return errLine(base, e); }
}

type EpmcResult = { id?: string; pmid?: string; doi?: string; source?: string };
async function epmcLine(id: string, family: Family, method: string, filter: string, i: string, c: string, signal: AbortSignal, flagOnHit = false, attempt = 0): Promise<EvidenceLine> {
  const q = `(TITLE:"${clean(i)}" OR ABSTRACT:"${clean(i)}") AND (TITLE:"${clean(c)}" OR ABSTRACT:"${clean(c)}") AND ${filter}`;
  const url = "https://europepmc.org/search?query=" + encodeURIComponent(q);
  const base = { id, family, source: "Europe PMC", method, url };
  try {
    const params = new URLSearchParams({ query: q, format: "json", pageSize: "5", resultType: "lite" });
    const { body } = await getJson<{ hitCount?: number; resultList?: { result?: EpmcResult[] } }>("https://www.ebi.ac.uk/europepmc/webservices/rest/search?" + params, signal);
    const count = body?.hitCount || 0;
    const ids = (body?.resultList?.result || []).map((r) => (r.pmid ? "PMID:" + r.pmid : r.doi ? "DOI:" + r.doi : r.id || "")).filter(Boolean);
    return { ...base, status: count ? (flagOnHit ? "flag" : "present") : "absent", count, detail: `${count} matching record(s).`, ids };
  } catch (e) {
    if (attempt < 1 && !signal.aborted) { await new Promise((r) => setTimeout(r, 1500)); return epmcLine(id, family, method, filter, i, c, signal, flagOnHit, attempt + 1); }
    return errLine(base, e);
  }
}

async function fdaLine(i: string, c: string, signal: AbortSignal): Promise<EvidenceLine> {
  const url = "https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=" + encodeURIComponent(i);
  const base = { id: "fda-label", family: "regulatory" as Family, source: "openFDA drug labels", method: "Label indication names the condition", url };
  try {
    const term = (field: string, v: string) => `${field}:"${encodeURIComponent(clean(v))}"`;
    const search = `(${term("openfda.generic_name", i)}+${term("openfda.brand_name", i)})+AND+${term("indications_and_usage", c)}`;
    const { status, body } = await getJson<{ meta?: { results?: { total?: number } }; results?: { set_id?: string; openfda?: { brand_name?: string[] } }[] }>(`https://api.fda.gov/drug/label.json?search=${search}&limit=3`, signal);
    if (status === 404 || !body) return { ...base, status: "absent", count: 0, detail: "No current US label lists this condition for this drug.", ids: [] };
    const count = body.meta?.results?.total || body.results?.length || 0;
    const brands = [...new Set((body.results || []).flatMap((r) => r.openfda?.brand_name || []))];
    return { ...base, status: count ? "present" : "absent", count, detail: `${count} label version(s) name the condition${brands.length ? ` (${brands.slice(0, 3).join(", ")})` : ""}.`, ids: (body.results || []).map((r) => "SETID:" + r.set_id).filter((x) => x !== "SETID:undefined") };
  } catch (e) { return errLine(base, e); }
}

const OT = "https://api.platform.opentargets.org/api/v4/graphql";
// Open Targets reports clinical stage as text; map it to a numeric phase.
export const stageToPhase = (stage?: string): number =>
  ({ APPROVAL: 4, PHASE_4: 4, PHASE_3: 3, PHASE_2_3: 2.5, PHASE_2: 2, PHASE_1_2: 1.5, PHASE_1: 1, EARLY_PHASE_1: 0.5 } as Record<string, number>)[stage || ""] ?? 0;
async function openTargetsLine(i: string, c: string, signal: AbortSignal): Promise<EvidenceLine> {
  const base = { id: "opentargets", family: "development" as Family, source: "Open Targets / ChEMBL", method: "Highest curated clinical phase for a matching disease", url: "https://platform.opentargets.org/search?q=" + encodeURIComponent(i) };
  const post = <T,>(query: string, variables: Record<string, unknown>) =>
    getJson<{ data?: T; errors?: { message: string }[] }>(OT, signal, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
  try {
    const s = await post<{ search?: { hits?: { id: string; name: string }[] } }>(
      `query($q:String!){search(queryString:$q,entityNames:["drug"],page:{index:0,size:1}){hits{id name}}}`, { q: i });
    const hit = s.body?.data?.search?.hits?.[0];
    if (!hit) return { ...base, status: "absent", count: 0, detail: "Drug not found in Open Targets.", ids: [], meta: { maxPhase: -1 } };
    const d = await post<{ drug?: { name?: string; indications?: { rows?: { maxClinicalStage?: string; disease?: { name?: string } }[] } } }>(
      `query($id:String!){drug(chemblId:$id){name indications{rows{maxClinicalStage disease{name}}}}}`, { id: hit.id });
    if (d.body?.errors?.length) throw new Error(d.body.errors[0].message);
    const tokens = clean(c).toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3 && !["cancer", "carcinoma", "tumor", "tumour", "neoplasm"].includes(t));
    const rows = d.body?.data?.drug?.indications?.rows || [];
    const match = rows.filter((r) => { const name = (r.disease?.name || "").toLowerCase(); return tokens.length ? tokens.every((t) => name.includes(t)) : name.includes(clean(c).toLowerCase()); });
    const maxPhase = match.reduce((m, r) => Math.max(m, stageToPhase(r.maxClinicalStage)), -1);
    return {
      ...base, url: "https://platform.opentargets.org/drug/" + hit.id,
      status: maxPhase >= 3 ? "present" : "absent", count: match.length,
      detail: match.length ? `${hit.name}: highest stage ${maxPhase >= 4 ? "approval" : "phase " + maxPhase} across ${match.length} matching indication(s) (${match.slice(0, 3).map((r) => r.disease?.name).join("; ")}).` : `${hit.name}: no indication name matched "${c}".`,
      ids: [hit.id], meta: { maxPhase },
    };
  } catch (e) { return errLine(base, e); }
}

export async function triangulate(intervention: string, condition: string, signal: AbortSignal, onLine?: (line: EvidenceLine) => void): Promise<Triangulation> {
  const i = intervention.trim(), c = condition.trim();
  if (!i || !c || i.length > 120 || c.length > 120) throw new Error("Enter an intervention and a condition (1-120 characters each).");
  const report = (l: EvidenceLine) => { onLine?.(l); return l; };
  // Europe PMC throttles bursts, so its five queries run two at a time while the other sources run in parallel.
  const epmc = async () => {
    const jobs = [
      ["rct-literature", "randomized", "Randomized controlled trial publications", 'PUB_TYPE:"Randomized Controlled Trial"', false],
      ["observational", "observational", "Observational study publications", '(PUB_TYPE:"Observational Study" OR ABSTRACT:"cohort study" OR ABSTRACT:"case-control")', false],
      ["synthesis", "synthesis", "Meta-analyses and systematic reviews", '(PUB_TYPE:"Meta-Analysis" OR PUB_TYPE:"Systematic Review")', false],
      ["preprint", "preprint", "Preprints (not peer reviewed)", "SRC:PPR", true],
      ["retracted", "integrity", "Retracted publications", 'PUB_TYPE:"Retracted Publication"', true],
    ] as [string, Family, string, string, boolean][];
    const out: EvidenceLine[] = new Array(jobs.length);
    let next = 0;
    const worker = async () => {
      while (next < jobs.length && !signal.aborted) {
        const k = next++;
        const [id, fam, method, filter, flag] = jobs[k];
        out[k] = report(await epmcLine(id, fam, method, filter, i, c, signal, flag));
      }
    };
    await Promise.all([worker(), worker()]);
    return out;
  };
  const [registry, fda, ot, lit] = await Promise.all([
    registryLine(i, c, signal).then(report), fdaLine(i, c, signal).then(report), openTargetsLine(i, c, signal).then(report), epmc(),
  ]);
  const lines = [registry, ...lit.slice(0, 2), fda, ot, ...lit.slice(2)];
  if (signal.aborted) throw new Error("Triangulation cancelled.");
  return summarize({ intervention: i, condition: c }, lines);
}
