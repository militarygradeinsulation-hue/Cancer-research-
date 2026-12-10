import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Loader2, RefreshCw, Search } from "lucide-react";
import {
  CROSS_DISCIPLINE_CONCEPTS,
  CURATED_DAILY_FINDINGS,
  DailyEvidenceFeedItem,
  DISCIPLINARY_DEBATE_CASES,
  PrimaryEndpointCategory,
  PUBLISHED_EVIDENCE_RECORDS,
  TrialResultOutcome,
} from "../data/publishedEvidenceData";
import { EvidenceVisualizationsPanel } from "./EvidenceVisualizationsPanel";
import { scanEvidence, createReviewChecklist } from "../research/browserResearch";

interface LivePanelReviewResult {
  consensusPoints: string[];
  disagreementPoints: string[];
  uncertaintySummary: string;
  reviewers: Array<{
    discipline: string;
    assessment: string;
    challengedDiscipline: string;
    namedAssumptionChallenged: string;
    crossDisciplineLabel?: string;
  }>;
}

interface OncologyEvidenceDashboardProps {
  externalScanTrigger: number;
}

export const OncologyEvidenceDashboard: React.FC<
  OncologyEvidenceDashboardProps
> = ({ externalScanTrigger }) => {
  // Selected drug synchronized across Evidence Map, Drug Ranking Table, and Review Panel
  const [selectedDrugId, setSelectedDrugId] = useState<string>(
    PUBLISHED_EVIDENCE_RECORDS[0].id
  );

  // Ranking table filters
  const [outcomeFilter, setOutcomeFilter] = useState<
    TrialResultOutcome | "ALL"
  >("ALL");
  const [endpointTableFilter, setEndpointTableFilter] = useState<
    PrimaryEndpointCategory | "ALL"
  >("ALL");
  const [drugSearch, setDrugSearch] = useState<string>("");

  // Review panel state (supports both curated published debates & live Gemini deliberation on any ranked drug)
  const [selectedDebateDrugId, setSelectedDebateDrugId] = useState<string>(
    "tdxd-destiny-breast04"
  );
  const [livePanelMap, setLivePanelMap] = useState<
    Record<string, LivePanelReviewResult>
  >({});
  const [panelLoading, setPanelLoading] = useState<boolean>(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  // Cross-discipline maturity filter
  const [maturityFilter, setMaturityFilter] = useState<
    "ALL" | "Established" | "Emerging" | "Speculative"
  >("ALL");

  // Daily dual-source feed state
  const [feedTopic, setFeedTopic] = useState<string>(
    "Phase 3 overall survival antibody drug conjugate"
  );
  const [liveFeedItems, setLiveFeedItems] = useState<DailyEvidenceFeedItem[]>(
    []
  );
  const [feedScannedAt, setFeedScannedAt] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState<boolean>(false);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedTypeFilter, setFeedTypeFilter] = useState<
    "ALL" | "APPROVALS_WITHDRAWALS" | "TRIAL_READOUTS"
  >("ALL");

  const scanSequence = useRef(0);
  const scanController = useRef<AbortController | null>(null);
  const handledTrigger = useRef(0);
  const runLiveDailyScan = useCallback(
    async (customTopic?: string) => {
      const queryToRun = (customTopic ?? feedTopic).trim();
      if (!queryToRun) { setFeedError("Enter a research topic."); return; }
      scanController.current?.abort();
      const controller = new AbortController();
      scanController.current = controller;
      const sequence = ++scanSequence.current;
      setFeedLoading(true);
      setFeedError(null);
      setLiveFeedItems([]);
      setFeedScannedAt(null);
      try {
        const data = await scanEvidence(queryToRun, controller.signal);
        if (sequence !== scanSequence.current) return;
        setLiveFeedItems(data.findings);
        setFeedScannedAt(data.scannedAt);
        if (!data.findings.length) setFeedError("No registry records matched this topic. Try a broader term.");
        else if (data.literatureUnavailable) setFeedError("Some literature searches could not be completed. Registry results remain available.");
      } catch (err) {
        if (sequence !== scanSequence.current || controller.signal.aborted) return;
        setFeedError(err instanceof Error ? err.message : "Unable to access ClinicalTrials.gov.");
      } finally {
        if (sequence === scanSequence.current) setFeedLoading(false);
      }
    },
    [feedTopic]
  );

  useEffect(() => () => { scanSequence.current++; scanController.current?.abort(); }, []);

  useEffect(() => {
    if (externalScanTrigger > handledTrigger.current) {
      handledTrigger.current = externalScanTrigger;
      void runLiveDailyScan();
      document.getElementById("daily-feed")?.scrollIntoView({ behavior: "smooth" });
    }
  }, [externalScanTrigger, runLiveDailyScan]);

  // Ranked drugs strictly sorted by empirical evidenceStrengthScore descending
  const rankedDrugs = useMemo(() => {
    return [...PUBLISHED_EVIDENCE_RECORDS]
      .sort((a, b) => b.evidenceStrengthScore - a.evidenceStrengthScore)
      .filter((rec) => {
        if (outcomeFilter !== "ALL" && rec.resultOutcome !== outcomeFilter) {
          return false;
        }
        if (
          endpointTableFilter !== "ALL" &&
          rec.primaryEndpoint !== endpointTableFilter
        ) {
          return false;
        }
        if (drugSearch.trim()) {
          const q = drugSearch.toLowerCase();
          const hay = `${rec.drugName} ${rec.indication} ${rec.pivotalTrialName} ${rec.mechanismClass} ${rec.nctId}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [outcomeFilter, endpointTableFilter, drugSearch]);

  const activeDebateDrug = useMemo(() => {
    return (
      PUBLISHED_EVIDENCE_RECORDS.find((r) => r.id === selectedDebateDrugId) ||
      PUBLISHED_EVIDENCE_RECORDS[0]
    );
  }, [selectedDebateDrugId]);

  const curatedDebateCase = useMemo(() => {
    return DISCIPLINARY_DEBATE_CASES.find(
      (c) => c.evidenceId === selectedDebateDrugId
    );
  }, [selectedDebateDrugId]);

  const activeLiveReview = livePanelMap[selectedDebateDrugId] || null;

  const handleRunLivePanelDeliberation = async (targetDrugId?: string) => {
    const idToUse = targetDrugId || selectedDebateDrugId;
    const rec =
      PUBLISHED_EVIDENCE_RECORDS.find((r) => r.id === idToUse) ||
      PUBLISHED_EVIDENCE_RECORDS[0];
    setSelectedDebateDrugId(rec.id);
    setPanelLoading(true);
    setPanelError(null);

    try {
      const review = createReviewChecklist({
        endpoint: rec.primaryEndpoint,
        effectSize: rec.effectMetricLabel,
        uncertainty: rec.uncertaintyStatement,
      });
      setLivePanelMap((prev) => ({ ...prev, [rec.id]: review }));
    } catch (err) {
      setPanelError(
        err instanceof Error
          ? err.message
          : "Failed to run multi-discipline panel review."
      );
    } finally {
      setPanelLoading(false);
    }
  };

  const filteredCrossDiscipline = useMemo(() => {
    if (maturityFilter === "ALL") return CROSS_DISCIPLINE_CONCEPTS;
    return CROSS_DISCIPLINE_CONCEPTS.filter(
      (c) => c.maturityLabel === maturityFilter
    );
  }, [maturityFilter]);

  const combinedFeedItems = useMemo(() => {
    const merged = [...liveFeedItems, ...CURATED_DAILY_FINDINGS];
    return merged.filter((item) => {
      if (feedTypeFilter === "APPROVALS_WITHDRAWALS") {
        return (
          item.eventType === "FDA / EMA Approval" ||
          item.eventType === "Indication Withdrawal"
        );
      }
      if (feedTypeFilter === "TRIAL_READOUTS") {
        return (
          item.eventType === "Phase III Trial Readout" ||
          item.eventType === "Trial Readout Posted" ||
          item.eventType === "Registry Update"
        );
      }
      return true;
    });
  }, [liveFeedItems, feedTypeFilter]);

  // Top-level summary benchmarks (each linked to published source)
  const topRankedRecord = PUBLISHED_EVIDENCE_RECORDS[0]; // EV-302
  const withdrawalRecords = PUBLISHED_EVIDENCE_RECORDS.filter(
    (r) => r.resultOutcome === "Negative"
  );

  return (
    <div className="space-y-12">
      {/* HERO OVERVIEW & METHODOLOGICAL GOVERNANCE */}
      <section className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-500">
            <div className="flex flex-wrap items-center gap-2">
              <span>Published Oncology Evidence Observatory</span>
              <span aria-hidden="true">·</span>
              <span>Source-linked evidence (ClinicalTrials.gov · PubMed · FDA / EMA EPAR)</span>
            </div>
            <span>Research Synthesis Only · No Treatment or Dosing Advice</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8 space-y-2.5">
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
                style={{ textWrap: "balance" }}
              >
                Quantitative Oncology Evidence Synthesis, Adversarial Peer Review & Regulatory Tracker
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                Ranks oncology therapeutics strictly by published empirical survival and confirmatory trial evidence rather than promotional claims. Source links and uncertainty notes support independent review. Five disciplinary perspectives and a cross-disciplinary checklist help identify assumptions to examine. Rankings are research heuristics, not treatment recommendations.
              </p>
            </div>

            <div className="lg:col-span-4 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 text-xs text-slate-600">
              <div className="font-semibold text-slate-900">
                Epistemic & Uncertainty Governance
              </div>
              <p className="leading-relaxed">
                1. Published trial & regulator records only; every numeric value links directly to its source.
              </p>
              <p className="leading-relaxed">
                2. Zero clinical treatment recommendations or patient dosing guidance.
              </p>
              <p className="leading-relaxed">
                3. 95% confidence bounds, censoring risks, and surrogate PFS-to-OS gaps flagged on every entry.
              </p>
            </div>
          </div>
        </div>

        {/* 4-COLUMN SOURCE-LINKED EMPIRICAL BENCHMARK STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-500 font-medium">
              Highest Ranked OS Evidence Score
            </div>
            <div className="flex items-baseline gap-1.5">
              <a
                href={topRankedRecord.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-3xl font-mono font-bold tabular-nums text-slate-900 hover:text-sky-700 hover:underline"
              >
                {topRankedRecord.evidenceStrengthScore}±
                {topRankedRecord.evidenceUncertaintyHalfWidth}
              </a>
              <span className="text-xs font-mono text-slate-400">/ 100</span>
            </div>
            <div className="text-xs text-emerald-700 font-medium">
              ● {topRankedRecord.pivotalTrialName}:{" "}
              <a
                href={topRankedRecord.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-mono tabular-nums"
              >
                OS HR 0.47 (0.38–0.58)
              </a>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-500 font-medium">
              PFS-to-OS Surrogate Dissociation Benchmark
            </div>
            <div className="flex items-baseline gap-1.5">
              <a
                href="https://pubmed.ncbi.nlm.nih.gov/39288389/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-3xl font-mono font-bold tabular-nums text-slate-900 hover:text-sky-700 hover:underline"
              >
                1.01
              </a>
              <span className="text-xs font-mono text-slate-400">
                FINAL OS HR
              </span>
            </div>
            <div className="text-xs text-amber-700 font-medium">
              ▲ TROPION-Breast01:{" "}
              <a
                href="https://pubmed.ncbi.nlm.nih.gov/39288389/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-mono tabular-nums"
              >
                PFS HR 0.63 vs OS 0.83–1.22
              </a>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-500 font-medium">
              Tracked Confirmatory Withdrawals
            </div>
            <div className="flex items-baseline gap-1.5">
              <a
                href={withdrawalRecords[0].primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-3xl font-mono font-bold tabular-nums text-slate-900 hover:text-sky-700 hover:underline"
              >
                4
              </a>
              <span className="text-xs font-mono text-slate-400">
                FDA / EMA ACTIONS
              </span>
            </div>
            <div className="text-xs text-rose-700 font-medium">
              ✖ Includes{" "}
              <a
                href="https://pubmed.ncbi.nlm.nih.gov/37816112/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-mono tabular-nums"
              >
                DREAMM-3 (HR 1.03)
              </a>{" "}
              &{" "}
              <a
                href="https://pubmed.ncbi.nlm.nih.gov/34375741/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-mono tabular-nums"
              >
                IMpassion131 (HR 0.82)
              </a>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <div className="text-xs text-slate-500 font-medium">
              Curated Source-Linked Records
            </div>
            <div className="flex items-baseline gap-1.5">
              <a
                href="https://clinicaltrials.gov/study/NCT04223856"
                target="_blank"
                rel="noopener noreferrer"
                className="text-3xl font-mono font-bold tabular-nums text-sky-700 hover:underline"
              >
                {PUBLISHED_EVIDENCE_RECORDS.length + combinedFeedItems.length}
              </a>
              <span className="text-xs font-mono text-slate-400">
                INDEXED ITEMS
              </span>
            </div>
            <div className="text-xs text-slate-600 font-mono tabular-nums">
              {liveFeedItems.length > 0
                ? `${liveFeedItems.length} live registry records`
                : "Syncing live ClinicalTrials.gov + PubMed"}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 01: EVIDENCE MAP, REGULATORY TIMELINE & DRUG-PATHWAY NETWORK */}
      <section id="evidence-map" className="space-y-4 scroll-mt-20">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            01. Evidence Map, Approvals & Withdrawals Timeline, and Pathway Network
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Visualizing empirical evidence strength against published effect magnitude, post-marketing regulatory durability, and targeted signaling biology
          </p>
        </div>

        <EvidenceVisualizationsPanel
          selectedDrugId={selectedDrugId}
          onSelectDrugId={(id) => {
            setSelectedDrugId(id);
            setSelectedDebateDrugId(id);
          }}
        />
      </section>

      {/* SECTION 02: EVIDENCE SCORING & RANKING LEDGER */}
      <section id="drug-rankings" className="space-y-5 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              02. Evidence Scoring & Empirical Drug Rankings
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Ranked strictly by strength of published trial design and survival confirmation (randomized OS &gt; randomized PFS &gt; single-arm ORR, penalized for wide CIs, censoring bias, or failed confirmatory studies)
            </p>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={drugSearch}
              onChange={(e) => setDrugSearch(e.target.value)}
              placeholder="Filter ranked drugs, NCT, trial..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
          </div>
        </div>

        {/* Interactive Outcome & Endpoint Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                ["ALL", "All Trial Results"],
                ["Positive", "● Positive"],
                ["Mixed", "▲ Mixed"],
                ["Negative", "✖ Negative"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setOutcomeFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  outcomeFilter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                ["ALL", "All Primary Endpoints"],
                ["Overall Survival (OS)", "Overall Survival"],
                ["Progression-Free Survival (PFS)", "PFS"],
                ["Objective Response Rate (ORR)", "ORR"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEndpointTableFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  endpointTableFilter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Source-Linked Ranking Table */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Drug & Pivotal Indication</th>
                  <th className="py-3 px-4">Phase & Result</th>
                  <th className="py-3 px-4">Primary Endpoint & Effect (95% CI)</th>
                  <th className="py-3 px-4">Evidence Score</th>
                  <th className="py-3 px-4">Uncertainty & Source Links</th>
                  <th className="py-3 px-4 text-right">Panel Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rankedDrugs.map((rec) => {
                  const globalRank =
                    [...PUBLISHED_EVIDENCE_RECORDS]
                      .sort(
                        (a, b) =>
                          b.evidenceStrengthScore - a.evidenceStrengthScore
                      )
                      .findIndex((r) => r.id === rec.id) + 1;

                  const resultGlyph =
                    rec.resultOutcome === "Positive"
                      ? {
                          label: "● Positive",
                          tone: "text-emerald-700 font-semibold",
                        }
                      : rec.resultOutcome === "Mixed"
                      ? {
                          label: "▲ Mixed",
                          tone: "text-amber-700 font-semibold",
                        }
                      : {
                          label: "✖ Negative",
                          tone: "text-rose-700 font-semibold",
                        };

                  const isRowSelected = rec.id === selectedDrugId;

                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedDrugId(rec.id)}
                      className={`transition-colors cursor-pointer ${
                        isRowSelected ? "bg-sky-50/50" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top font-mono font-bold tabular-nums text-slate-500">
                        #{String(globalRank).padStart(2, "0")}
                      </td>

                      <td className="py-3.5 px-4 align-top min-w-[230px] space-y-1">
                        <div className="font-bold text-slate-900">
                          {rec.drugName}
                        </div>
                        <div className="text-slate-600">{rec.indication}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {rec.pivotalTrialName} ·{" "}
                          <a
                            href={`https://clinicaltrials.gov/study/${rec.nctId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-sky-700 hover:underline"
                          >
                            {rec.nctId} (N={rec.sampleSizeN})
                          </a>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap space-y-1">
                        <div className="font-medium text-slate-800">
                          {rec.phase}
                        </div>
                        <div className={resultGlyph.tone}>
                          {resultGlyph.label}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top min-w-[230px] space-y-1">
                        <div className="font-semibold text-slate-800">
                          {rec.primaryEndpoint}
                        </div>
                        <a
                          href={rec.primarySource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 font-mono tabular-nums text-sky-700 hover:text-sky-900 hover:underline font-medium"
                        >
                          <span>{rec.effectMetricLabel}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        <div className="text-[11px] text-slate-500">
                          {rec.regulatorStatusSummary}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <a
                          href={rec.primarySource.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-baseline gap-1 font-mono tabular-nums hover:underline"
                        >
                          <span className="text-base font-bold text-slate-900">
                            {rec.evidenceStrengthScore}
                          </span>
                          <span className="text-slate-500">
                            ±{rec.evidenceUncertaintyHalfWidth} / 100
                          </span>
                        </a>
                      </td>

                      <td className="py-3.5 px-4 align-top min-w-[270px] max-w-[340px] space-y-1.5">
                        <p className="text-slate-600 leading-relaxed">
                          {rec.uncertaintyStatement}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                          <a
                            href={rec.primarySource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                          >
                            <span>1. {rec.primarySource.label}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <a
                            href={rec.confirmatorySecondSource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                          >
                            <span>2. {rec.confirmatorySecondSource.label}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDebateDrugId(rec.id);
                            const hasPreindexed = DISCIPLINARY_DEBATE_CASES.some(
                              (c) => c.evidenceId === rec.id
                            );
                            if (!hasPreindexed && !livePanelMap[rec.id]) {
                              void handleRunLivePanelDeliberation(rec.id);
                            }
                            document
                              .getElementById("review-panel")
                              ?.scrollIntoView({ behavior: "smooth" });
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          Challenge in Panel
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* SECTION 03: 5-DISCIPLINE ADVERSARIAL REVIEW PANEL */}
      <section id="review-panel" className="space-y-5 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              03. Five-Discipline Adversarial Evidence Review Panel
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Clinical Oncology, Pharmacology, Evolutionary Biology, Immunology, and Biostatistics provide structured review questions. These are not actual independent expert reviews.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedDebateDrugId}
              onChange={(e) => setSelectedDebateDrugId(e.target.value)}
              aria-label="Select drug record for multi-discipline panel review"
              className="px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            >
              {PUBLISHED_EVIDENCE_RECORDS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.drugName} ({r.pivotalTrialName})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                void handleRunLivePanelDeliberation(selectedDebateDrugId)
              }
              disabled={panelLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {panelLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Preparing research checklist...
                </>
              ) : (
                <span>Run Research Checklist</span>
              )}
            </button>
          </div>
        </div>

        {panelError && (
          <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
            {panelError}
          </div>
        )}

        {/* Active Debate Context Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                <span>{activeDebateDrug.pivotalTrialName}</span>
                <span aria-hidden="true">·</span>
                <span>{activeDebateDrug.phase}</span>
                <span aria-hidden="true">·</span>
                <a
                  href={activeDebateDrug.primarySource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-700 hover:underline"
                >
                  {activeDebateDrug.effectMetricLabel}
                </a>
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {curatedDebateCase
                  ? curatedDebateCase.topicTitle
                  : `${activeDebateDrug.drugName} in ${activeDebateDrug.indication}`}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
              <a
                href={activeDebateDrug.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
              >
                <span>{activeDebateDrug.primarySource.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <a
                href={activeDebateDrug.confirmatorySecondSource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium"
              >
                <span>{activeDebateDrug.confirmatorySecondSource.label}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {activeLiveReview && <p className="text-xs text-slate-600">Rule-based checklist generated from the selected record. No AI or human expert review has been performed.</p>}
          {!activeLiveReview && curatedDebateCase && <p className="text-xs text-slate-600">Curated illustrative disciplinary perspectives; not a documented independent expert panel.</p>}
          {/* Evidence questions */}
          {(activeLiveReview || curatedDebateCase) ? (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                  <div className="text-xs font-bold text-emerald-800">
                    ● Evidence to Inspect
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                    {(
                      activeLiveReview?.consensusPoints ||
                      curatedDebateCase?.consensusPoints ||
                      []
                    ).map((pt, idx) => (
                      <li key={idx}>• {pt}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                  <div className="text-xs font-bold text-amber-800">
                    ▲ Open Questions & Limitations
                  </div>
                  <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                    {(
                      activeLiveReview?.disagreementPoints ||
                      curatedDebateCase?.disagreementPoints ||
                      []
                    ).map((pt, idx) => (
                      <li key={idx}>• {pt}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Explicit Panel Uncertainty Statement */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">
                  Unresolved Methodological & Biological Uncertainty:
                </strong>{" "}
                {activeLiveReview?.uncertaintySummary ||
                  curatedDebateCase?.uncertaintySummary}
              </div>

              {/* Individual Discipline Cards Naming Challenged Assumptions */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {activeLiveReview
                  ? activeLiveReview.reviewers.map((rev, idx) => (
                      <div
                        key={idx}
                        className="p-4 bg-white border border-slate-200 rounded-lg flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-bold text-slate-900">
                              {rev.discipline}
                            </span>
                            {rev.crossDisciplineLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-sky-700">
                                  {rev.crossDisciplineLabel}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {rev.assessment}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                          <div className="font-medium text-rose-800">
                            Challenges: {rev.challengedDiscipline}
                          </div>
                          <p className="text-slate-600 leading-relaxed">
                            <strong className="text-slate-800">
                              Named Assumption:
                            </strong>{" "}
                            {rev.namedAssumptionChallenged}
                          </p>
                        </div>
                      </div>
                    ))
                  : curatedDebateCase?.reviewers.map((rev) => (
                      <div
                        key={rev.discipline}
                        className="p-4 bg-white border border-slate-200 rounded-lg flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="text-xs font-bold text-sky-800">
                            {rev.discipline}
                          </div>
                          <h4 className="text-xs font-bold text-slate-900 leading-snug">
                            {rev.positionHeadline}
                          </h4>
                          <p className="text-xs text-slate-600 leading-relaxed">
                            {rev.detailedCritique}
                          </p>
                        </div>

                        <div className="pt-3 border-t border-slate-100 space-y-1.5 text-xs">
                          <div className="font-semibold text-rose-800">
                            Challenges {rev.challengedDiscipline}
                          </div>
                          <p className="text-slate-600 leading-relaxed">
                            <strong className="text-slate-800">
                              Named Assumption:
                            </strong>{" "}
                            {rev.namedAssumptionChallenged}
                          </p>
                          <a
                            href={rev.supportingCitation.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-sky-700 hover:underline pt-0.5"
                          >
                            <span>{rev.supportingCitation.label}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        </div>
                      </div>
                    ))}
              </div>
            </>
          ) : (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-slate-600">
                Click &ldquo;Run Research Checklist&rdquo; to generate a rule-based research checklist for {activeDebateDrug.drugName} ({activeDebateDrug.pivotalTrialName}).
              </p>
              <button
                type="button"
                onClick={() =>
                  void handleRunLivePanelDeliberation(selectedDebateDrugId)
                }
                disabled={panelLoading}
                className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors"
              >
                Run Research Checklist
              </button>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 04: CROSS-DISCIPLINE REVIEWER (ECOLOGY, GAME THEORY, CONTROL THEORY, STATISTICAL PHYSICS) */}
      <section id="cross-discipline" className="space-y-5 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              04. Cross-Discipline Methods: Ecology, Game Theory & Control Theory
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Applying quantitative frameworks from non-oncology disciplines to explain published adaptive therapy and resistance dynamics, classified strictly as Established, Emerging, or Speculative
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            {(
              [
                ["ALL", "All Maturity Tiers"],
                ["Established", "Established"],
                ["Emerging", "Emerging"],
                ["Speculative", "Speculative"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMaturityFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  maturityFilter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredCrossDiscipline.map((concept) => {
            const maturityTone =
              concept.maturityLabel === "Established"
                ? "text-emerald-700 font-bold"
                : concept.maturityLabel === "Emerging"
                ? "text-sky-700 font-bold"
                : "text-amber-700 font-bold";

            const maturityGlyph =
              concept.maturityLabel === "Established"
                ? "● Established"
                : concept.maturityLabel === "Emerging"
                ? "▲ Emerging"
                : "◇ Speculative";

            return (
              <div
                key={concept.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  {/* Unboxed zero-pill metadata header */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={maturityTone}>{maturityGlyph}</span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-slate-700">
                      {concept.fieldOrigin}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {concept.conceptTitle}
                  </h3>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {concept.oncologyApplication}
                  </p>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
                    <div className="font-semibold text-slate-800">
                      Challenged Orthodox Assumption
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      {concept.challengedOrthodoxAssumption}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
                  <div>
                    <span className="font-semibold text-slate-800">
                      Published Quantitative Benchmark:{" "}
                    </span>
                    <a
                      href={concept.quantitativeSource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-700 hover:underline font-mono tabular-nums"
                    >
                      {concept.quantitativeMetricText}
                    </a>
                  </div>

                  <p className="text-slate-500 leading-relaxed">
                    <strong className="text-slate-700">
                      Uncertainty Caveat:
                    </strong>{" "}
                    {concept.uncertaintyCaveat}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1 font-medium">
                    <a
                      href={concept.quantitativeSource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                    >
                      <span>1. {concept.quantitativeSource.label}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <a
                      href={concept.confirmatorySource.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                    >
                      <span>2. {concept.confirmatorySource.label}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 05: DAILY DUAL-SOURCE FINDINGS FEED */}
      <section id="daily-feed" className="space-y-5 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              05. Daily Oncology Evidence Feed
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Searches ClinicalTrials.gov and indexed literature; curated entries include FDA and EMA records. A literature match does not confirm a trial outcome.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runLiveDailyScan();
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto"
          >
            <input
              type="text"
              value={feedTopic}
              onChange={(e) => setFeedTopic(e.target.value)}
              placeholder="Query live registries (e.g. HER2 ADC, KRAS Phase 3)..."
              className="w-full sm:w-72 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              disabled={feedLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {feedLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Scanning Sources...
                </>
              ) : (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Scan Live Sources
                </>
              )}
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(
              [
                ["ALL", "All Findings"],
                ["APPROVALS_WITHDRAWALS", "FDA / EMA Approvals & Withdrawals"],
                ["TRIAL_READOUTS", "Clinical Trial Readouts"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFeedTypeFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  feedTypeFilter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {feedScannedAt && (
            <div className="text-xs font-mono tabular-nums text-slate-500">
              Last Registry Search:{" "}
              {new Date(feedScannedAt).toISOString().slice(0, 19).replace("T", " ")} UTC
            </div>
          )}
        </div>

        {feedError && (
          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            Live registry notice: {feedError} Curated baseline records remain below.
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {combinedFeedItems.map((item) => {
            const eventTone =
              item.eventType === "Indication Withdrawal"
                ? "text-rose-700 font-semibold"
                : item.eventType === "FDA / EMA Approval"
                ? "text-emerald-700 font-semibold"
                : "text-sky-700 font-semibold";

            return (
              <div
                key={item.id}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  {/* Unboxed clean metadata row */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <a
                      href={item.primarySourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono tabular-nums font-semibold text-slate-800 hover:text-sky-700 hover:underline"
                    >
                      {item.recordedDate}
                    </a>
                    <span aria-hidden="true">·</span>
                    <span className={eventTone}>{item.eventType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.phase}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">
                      {item.dualConfirmed
                        ? "● Source links available"
                        : "▲ Registry record (outcome not independently verified)"}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {item.drug}
                  </h3>

                  <div className="text-xs font-medium text-slate-700">
                    Primary Endpoint: {item.endpointLabel}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.resultSummary}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                  <p className="text-slate-500 leading-relaxed">
                    <strong className="text-slate-700">Uncertainty:</strong>{" "}
                    {item.uncertaintyNote}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 font-medium">
                    <a
                      href={item.primarySourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                    >
                      <span>Source 1: {item.primarySourceLabel}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <a
                      href={item.secondarySourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                      title={item.secondarySourceTitle || item.secondarySourceLabel}
                    >
                      <span>Source 2: {item.secondarySourceLabel}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
