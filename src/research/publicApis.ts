// Direct browser clients for public biomedical APIs (no server, no keys).
// ClinicalTrials.gov v2, NCBI E-utilities, MyGene.info and the Open Targets Platform all allow cross-origin requests.
import type { LiveClinicalTrial, LiveGenomicProfile, LivePubMedArticle } from "../types/oncology";

async function getJson(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(15000), headers: { Accept: "application/json", ...(init?.headers || {}) } });
  if (!res.ok) throw new Error(`${new URL(url).hostname} returned HTTP ${res.status}`);
  return res.json();
}
type Obj = Record<string, unknown>;
const o = (x: unknown) => (x && typeof x === "object" ? (x as Obj) : {});

export async function searchTrials(condition: string, intervention = "", pageSize = 6): Promise<{ totalCount: number; studies: LiveClinicalTrial[] }> {
  const p = new URLSearchParams({ pageSize: String(pageSize), countTotal: "true", "filter.overallStatus": "RECRUITING,ACTIVE_NOT_RECRUITING,COMPLETED" });
  if (condition) p.set("query.cond", condition);
  if (intervention) p.set("query.intr", intervention);
  const raw = (await getJson(`https://clinicaltrials.gov/api/v2/studies?${p}`)) as { totalCount?: number; studies?: Obj[] };
  const studies = (raw.studies || []).map((st) => {
    const pr = o(st.protocolSection), id = o(pr.identificationModule), stat = o(pr.statusModule), des = o(pr.designModule), cond = o(pr.conditionsModule), arms = o(pr.armsInterventionsModule), out = o(pr.outcomesModule), sp = o(pr.sponsorCollaboratorsModule);
    const nct = String(id.nctId || "");
    return {
      nctId: nct,
      title: String(id.briefTitle || id.officialTitle || nct),
      overallStatus: String(stat.overallStatus || "UNKNOWN"),
      phases: Array.isArray(des.phases) ? (des.phases as string[]) : ["NA"],
      enrollment: Number(o(des.enrollmentInfo).count || 0),
      conditions: Array.isArray(cond.conditions) ? (cond.conditions as string[]).slice(0, 4) : [],
      interventions: Array.isArray(arms.interventions) ? (arms.interventions as Obj[]).slice(0, 5).map((i) => ({ type: String(i.type || "DRUG"), name: String(i.name || ""), description: String(i.description || "").slice(0, 200) })) : [],
      primaryOutcomes: Array.isArray(out.primaryOutcomes) ? (out.primaryOutcomes as Obj[]).slice(0, 2).map((x) => String(x.measure || "")) : [],
      sponsor: String(o(sp.leadSponsor).name || ""),
      startDate: String(o(stat.startDateStruct).date || ""),
      lastUpdated: String(o(stat.lastUpdatePostDateStruct).date || ""),
      url: `https://clinicaltrials.gov/study/${nct}`,
    };
  });
  return { totalCount: raw.totalCount ?? studies.length, studies };
}

export async function searchPubMed(q: string, limit = 6): Promise<{ totalCount: number; articles: LivePubMedArticle[] }> {
  const s = (await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${new URLSearchParams({ db: "pubmed", term: q, retmode: "json", retmax: String(limit), sort: "relevance" })}`)) as { esearchresult?: { count?: string; idlist?: string[] } };
  const ids = s.esearchresult?.idlist || [];
  const totalCount = Number(s.esearchresult?.count || 0);
  if (!ids.length) return { totalCount, articles: [] };
  const sum = (await getJson(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?${new URLSearchParams({ db: "pubmed", id: ids.join(","), retmode: "json" })}`)) as { result?: Record<string, Obj> };
  const r = sum.result || {};
  const articles = ids.flatMap((pmid) => {
    const it = r[pmid];
    if (!it) return [];
    return [{ pmid, title: String(it.title || "").replace(/\.$/, ""), journal: String(it.fulljournalname || it.source || ""), pubDate: String(it.pubdate || ""), authors: Array.isArray(it.authors) ? (it.authors as Obj[]).slice(0, 4).map((a) => String(a.name || "")).filter(Boolean) : [], doi: String(it.elocationid || ""), url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` }];
  });
  return { totalCount, articles };
}

export async function lookupGene(symbolIn: string): Promise<LiveGenomicProfile> {
  const symbol = symbolIn.trim().toUpperCase();
  const mg = (await getJson(`https://mygene.info/v3/query?${new URLSearchParams({ q: `symbol:${symbol}`, species: "human", fields: "symbol,name,entrezgene,ensembl.gene,summary,genomic_pos,pathway.reactome,type_of_gene", size: "1" })}`)) as { hits?: Obj[] };
  const hit = mg.hits?.[0];
  if (!hit) throw new Error(`No human gene record found for "${symbol}".`);
  const ens = Array.isArray(hit.ensembl) ? String(o(hit.ensembl[0]).gene || "") : String(o(hit.ensembl).gene || "");
  const pos = Array.isArray(hit.genomic_pos) ? o(hit.genomic_pos[0]) : o(hit.genomic_pos);
  const reactome = o(hit.pathway).reactome;
  const reactomePathways = Array.isArray(reactome) ? (reactome as Obj[]).slice(0, 8).map((x) => String(x.name || "")).filter(Boolean) : reactome ? [String(o(reactome).name || "")] : [];
  let tractability: string[] = [], diseaseAssociations: Array<{ disease: string; score: number }> = [], knownDrugs: LiveGenomicProfile["knownDrugs"] = [];
  if (ens) {
    try {
      const q = `query T($id:String!){target(ensemblId:$id){tractability{label modality value} associatedDiseases(page:{index:0,size:6}){rows{disease{name} score}} drugAndClinicalCandidates{rows{maxClinicalStage drug{name drugType mechanismsOfAction{rows{mechanismOfAction}}}}}}}`;
      const ot = (await getJson("https://api.platform.opentargets.org/api/v4/graphql", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q, variables: { id: ens } }) })) as { data?: { target?: { tractability?: Array<{ label: string; modality: string; value: boolean }>; associatedDiseases?: { rows?: Array<{ disease?: { name?: string }; score?: number }> }; drugAndClinicalCandidates?: { rows?: Array<{ maxClinicalStage?: string; drug?: { name?: string; drugType?: string; mechanismsOfAction?: { rows?: Array<{ mechanismOfAction?: string }> } } }> } } } };
      const t = ot.data?.target;
      tractability = (t?.tractability || []).filter((x) => x.value).map((x) => `${x.modality}: ${x.label}`).slice(0, 6);
      diseaseAssociations = (t?.associatedDiseases?.rows || []).map((x) => ({ disease: String(x.disease?.name || ""), score: Number(x.score || 0) }));
      const stage = (x?: string) => (x === "APPROVAL" ? 4 : Number((x || "").match(/PHASE_(\d)/)?.[1] || 0));
      knownDrugs = (t?.drugAndClinicalCandidates?.rows || []).slice(0, 8).map((x) => ({ drugName: String(x.drug?.name || ""), drugType: String(x.drug?.drugType || ""), phase: stage(x.maxClinicalStage), mechanismOfAction: String(x.drug?.mechanismsOfAction?.rows?.[0]?.mechanismOfAction || "") }));
    } catch { /* Open Targets optional; MyGene data still returned */ }
  }
  return { symbol: String(hit.symbol || symbol), name: String(hit.name || ""), entrezId: String(hit.entrezgene || hit._id || ""), ensemblId: ens, locus: pos.chr ? `chr${pos.chr}:${Number(pos.start || 0).toLocaleString()}-${Number(pos.end || 0).toLocaleString()}` : "", geneType: String(hit.type_of_gene || ""), summary: String(hit.summary || ""), reactomePathways, tractability, diseaseAssociations, knownDrugs };
}
