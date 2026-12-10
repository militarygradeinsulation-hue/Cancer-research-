import React, { useEffect, useState } from "react";
import { ExternalLink, Loader2, RefreshCw, Search } from "lucide-react";
import {
  CancerTypeProfile,
  LiveClinicalTrial,
  LiveGenomicProfile,
  LivePubMedArticle,
} from "../types/oncology";

interface LiveDatabasesSectionProps {
  cancer: CancerTypeProfile;
  activeAgentNames: string[];
  onApplyGenomicGeneToTwin: (geneProfile: LiveGenomicProfile) => void;
  onMatchTrialInterventions: (interventionNames: string[]) => void;
}

type DbTab = "CLINICAL_TRIALS" | "GENOMIC_SEQUENCING" | "PUBMED_PAPERS";

export const LiveDatabasesSection: React.FC<LiveDatabasesSectionProps> = ({
  cancer,
  activeAgentNames,
  onApplyGenomicGeneToTwin,
  onMatchTrialInterventions,
}) => {
  const [tab, setTab] = useState<DbTab>("CLINICAL_TRIALS");

  // ClinicalTrials.gov state
  const [trialCondition, setTrialCondition] = useState(
    cancer.name.split(" (")[0]
  );
  const [trialIntervention, setTrialIntervention] = useState("");
  const [trials, setTrials] = useState<LiveClinicalTrial[]>([]);
  const [trialsTotal, setTrialsTotal] = useState<number>(0);
  const [trialsLoading, setTrialsLoading] = useState(false);
  const [trialsError, setTrialsError] = useState<string | null>(null);

  // Genomics (MyGene.info + Open Targets) state
  const [geneQuery, setGeneQuery] = useState(
    cancer.canonicalDrivers[0] || "KRAS"
  );
  const [genomicProfile, setGenomicProfile] =
    useState<LiveGenomicProfile | null>(null);
  const [geneLoading, setGeneLoading] = useState(false);
  const [geneError, setGeneError] = useState<string | null>(null);

  // PubMed state
  const [pubmedQuery, setPubmedQuery] = useState(
    `${cancer.name.split(" (")[0]} synergistic combination therapy ferroptosis`
  );
  const [articles, setArticles] = useState<LivePubMedArticle[]>([]);
  const [articlesTotal, setArticlesTotal] = useState<number>(0);
  const [pubmedLoading, setPubmedLoading] = useState(false);
  const [pubmedError, setPubmedError] = useState<string | null>(null);

  const fetchTrials = async (cond: string, intr: string) => {
    setTrialsLoading(true);
    setTrialsError(null);
    try {
      const params = new URLSearchParams({
        condition: cond,
        intervention: intr,
        pageSize: "6",
      });
      const res = await fetch(`/api/trials?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load clinical trials");
      setTrials(data.studies || []);
      setTrialsTotal(data.totalCount || 0);
    } catch (err) {
      setTrialsError(
        err instanceof Error ? err.message : "ClinicalTrials.gov request failed"
      );
    } finally {
      setTrialsLoading(false);
    }
  };

  const fetchGenomics = async (symbol: string) => {
    setGeneLoading(true);
    setGeneError(null);
    try {
      const res = await fetch(
        `/api/genomics?gene=${encodeURIComponent(symbol.trim())}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to query genomic locus");
      setGenomicProfile(data as LiveGenomicProfile);
    } catch (err) {
      setGeneError(
        err instanceof Error ? err.message : "Genomic database lookup failed"
      );
    } finally {
      setGeneLoading(false);
    }
  };

  const fetchPubMed = async (q: string) => {
    setPubmedLoading(true);
    setPubmedError(null);
    try {
      const res = await fetch(
        `/api/pubmed?q=${encodeURIComponent(q.trim())}&limit=6`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to query NCBI PubMed");
      setArticles(data.articles || []);
      setArticlesTotal(data.totalCount || 0);
    } catch (err) {
      setPubmedError(
        err instanceof Error ? err.message : "NCBI PubMed query failed"
      );
    } finally {
      setPubmedLoading(false);
    }
  };

  // Sync default queries whenever user switches cancer archetype
  useEffect(() => {
    const cleanCancer = cancer.name.split(" (")[0];
    const primaryDriver = cancer.canonicalDrivers[0] || "KRAS";
    setTrialCondition(cleanCancer);
    setGeneQuery(primaryDriver);
    const firstAgent = activeAgentNames[0]?.split(" (")[0] || "combination";
    const nextPmQuery = `${cleanCancer} ${primaryDriver} ${firstAgent} anti-tumor`;
    setPubmedQuery(nextPmQuery);

    fetchTrials(cleanCancer, "");
    fetchGenomics(primaryDriver);
    fetchPubMed(nextPmQuery);
  }, [cancer.id]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Real-Time Clinical Trials, Genomic Sequencing & PubMed Evidence Feed
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Live bidirectional queries to ClinicalTrials.gov API v2, MyGene.info + Open Targets GraphQL, and NCBI Entrez E-Utilities
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab("CLINICAL_TRIALS")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === "CLINICAL_TRIALS"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            ClinicalTrials.gov ({trialsTotal.toLocaleString()})
          </button>
          <button
            type="button"
            onClick={() => setTab("GENOMIC_SEQUENCING")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === "GENOMIC_SEQUENCING"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Genomic Sequencing ({geneQuery})
          </button>
          <button
            type="button"
            onClick={() => setTab("PUBMED_PAPERS")}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === "PUBMED_PAPERS"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            NCBI PubMed ({articlesTotal.toLocaleString()})
          </button>
        </div>
      </div>

      {/* TAB 1: CLINICALTRIALS.GOV V2 */}
      {tab === "CLINICAL_TRIALS" && (
        <div className="mt-4 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchTrials(trialCondition, trialIntervention);
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={trialCondition}
              onChange={(e) => setTrialCondition(e.target.value)}
              placeholder="Condition (e.g., Glioblastoma, Pancreatic Cancer)"
              className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <input
              type="text"
              value={trialIntervention}
              onChange={(e) => setTrialIntervention(e.target.value)}
              placeholder="Drug / Phytochemical (e.g., Olaparib, Artesunate, Pembrolizumab)"
              className="sm:col-span-5 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              disabled={trialsLoading}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {trialsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              Query Registry
            </button>
          </form>

          {trialsError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {trialsError}
            </div>
          )}

          {trialsLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
              <span>Fetching live protocols from ClinicalTrials.gov v2 API...</span>
            </div>
          ) : trials.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No matching clinical trials returned for this condition and intervention filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {trials.map((study) => (
                <div
                  key={study.nctId}
                  className="p-4 border border-slate-200 rounded-lg flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 tabular-nums">
                      <span className="font-semibold text-sky-700">
                        {study.nctId}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{study.phases.join("/")}</span>
                      <span aria-hidden="true">·</span>
                      <span>{study.overallStatus.replace(/_/g, " ")}</span>
                      {study.enrollment > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>n={study.enrollment.toLocaleString()}</span>
                        </>
                      )}
                    </div>
                    <h4 className="text-xs font-semibold text-slate-900 leading-snug">
                      {study.title}
                    </h4>
                    {study.interventions.length > 0 && (
                      <p className="text-[11px] text-slate-600">
                        <strong className="text-slate-800">Interventions:</strong>{" "}
                        {study.interventions.map((i) => i.name).join(" · ")}
                      </p>
                    )}
                    {study.primaryOutcomes.length > 0 && (
                      <p className="text-[11px] text-slate-500 line-clamp-1">
                        Endpoint: {study.primaryOutcomes[0]}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        onMatchTrialInterventions(
                          study.interventions.map((i) => i.name)
                        )
                      }
                      className="text-sky-700 hover:text-sky-900 font-medium whitespace-nowrap"
                    >
                      Sync Arms to Simulator
                    </button>
                    <a
                      href={study.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 font-mono text-[11px] whitespace-nowrap"
                    >
                      Study Record
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LIVE GENOMIC SEQUENCING & OPEN TARGETS */}
      {tab === "GENOMIC_SEQUENCING" && (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchGenomics(geneQuery);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={geneQuery}
                onChange={(e) => setGeneQuery(e.target.value.toUpperCase())}
                placeholder="HGNC Gene Symbol (e.g., KRAS, EGFR, TP53, BRCA1, GPX4)"
                className="w-56 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
              />
              <button
                type="submit"
                disabled={geneLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                {geneLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                Sequence Lookup
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 ml-1">
              {cancer.canonicalDrivers.map((drv) => (
                <button
                  key={drv}
                  type="button"
                  onClick={() => {
                    setGeneQuery(drv);
                    fetchGenomics(drv);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap ${
                    geneQuery === drv
                      ? "bg-sky-100 text-sky-900 font-semibold"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {drv}
                </button>
              ))}
              {["GPX4", "BCL2", "MYC"].map((extra) =>
                !cancer.canonicalDrivers.includes(extra) ? (
                  <button
                    key={extra}
                    type="button"
                    onClick={() => {
                      setGeneQuery(extra);
                      fetchGenomics(extra);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap ${
                      geneQuery === extra
                        ? "bg-sky-100 text-sky-900 font-semibold"
                        : "bg-slate-100 text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {extra}
                  </button>
                ) : null
              )}
            </div>
          </div>

          {geneError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {geneError}
            </div>
          )}

          {geneLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
              <span>Querying MyGene.info GRCh38 & Open Targets Platform GraphQL...</span>
            </div>
          ) : (
            genomicProfile && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
                <div className="lg:col-span-7 p-4 border border-slate-200 rounded-lg space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                        <span className="text-base font-bold text-slate-900">
                          {genomicProfile.symbol}
                        </span>
                        <span>·</span>
                        <span>{genomicProfile.ensemblId || "Ensembl"}</span>
                        <span>·</span>
                        <span>{genomicProfile.locus}</span>
                      </div>
                      <div className="text-xs font-medium text-slate-700 mt-0.5">
                        {genomicProfile.name}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onApplyGenomicGeneToTwin(genomicProfile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Apply Driver to Digital Twin
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {genomicProfile.summary}
                  </p>

                  {genomicProfile.reactomePathways.length > 0 && (
                    <div className="text-xs">
                      <span className="font-semibold text-slate-800">
                        Reactome Signaling Cascades:{" "}
                      </span>
                      <span className="text-slate-600">
                        {genomicProfile.reactomePathways.join(" · ")}
                      </span>
                    </div>
                  )}

                  {genomicProfile.tractability.length > 0 && (
                    <div className="text-xs font-mono text-slate-600">
                      <strong className="font-sans text-slate-800">
                        Open Targets Druggability:{" "}
                      </strong>
                      {genomicProfile.tractability.join(" · ")}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 p-4 border border-slate-200 rounded-lg space-y-3">
                  <h4 className="text-xs font-semibold text-slate-900">
                    Open Targets Clinical Compounds & Oncology Scores
                  </h4>

                  {genomicProfile.diseaseAssociations.length > 0 && (
                    <div className="space-y-1.5">
                      {genomicProfile.diseaseAssociations.slice(0, 4).map((d, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between text-xs font-mono tabular-nums"
                        >
                          <span className="font-sans text-slate-700 truncate pr-2">
                            {d.disease}
                          </span>
                          <span className="text-sky-700 font-medium">
                            score {d.score.toFixed(3)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {genomicProfile.knownDrugs.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      <div className="text-[11px] font-mono text-slate-400">
                        KNOWN TARGETED AGENTS
                      </div>
                      {genomicProfile.knownDrugs.slice(0, 5).map((drug, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-slate-800 truncate">
                            {drug.drugName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">
                            Phase {drug.phase} · {drug.drugType}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* TAB 3: NCBI PUBMED LITERATURE */}
      {tab === "PUBMED_PAPERS" && (
        <div className="mt-4 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchPubMed(pubmedQuery);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={pubmedQuery}
              onChange={(e) => setPubmedQuery(e.target.value)}
              placeholder="Search PubMed biomedical papers (e.g., artesunate ferroptosis GPX4 glioblastoma)"
              className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              disabled={pubmedLoading}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {pubmedLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5" />
              )}
              Search PubMed
            </button>
          </form>

          {pubmedError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {pubmedError}
            </div>
          )}

          {pubmedLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
              <span>Querying NCBI Entrez PubMed indexed oncology literature...</span>
            </div>
          ) : articles.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No PubMed articles found for this query.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {articles.map((art) => (
                <div
                  key={art.pmid}
                  className="p-4 border border-slate-200 rounded-lg flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500">
                      <span className="text-sky-700 font-semibold">
                        PMID {art.pmid}
                      </span>
                      <span>·</span>
                      <span>{art.pubDate}</span>
                      <span>·</span>
                      <span className="font-sans truncate max-w-[210px]">
                        {art.journal}
                      </span>
                    </div>
                    <h4 className="text-xs font-semibold text-slate-900 leading-snug">
                      {art.title}
                    </h4>
                    {art.authors.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        {art.authors.join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                    <span className="font-mono text-slate-400 truncate max-w-[200px]">
                      {art.doi}
                    </span>
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 font-medium whitespace-nowrap"
                    >
                      View on PubMed
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
