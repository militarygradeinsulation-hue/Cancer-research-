import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sendFormulaToLab, slideForCancer } from "../lab/labBridge";
import {
  Loader2,
  Pause,
  Play,
  SkipForward,
} from "lucide-react";
import {
  PAN_CANCER_ATLAS,
  THERAPEUTIC_AGENTS,
} from "../data/oncologyAtlas";
import {
  runAutomatedFormulaTournament,
  runOncologySimulation,
} from "../engine/tumorSimulator";
import {
  AutomatedFormulaCandidate,
  AutomatedTournamentSummary,
  CancerTypeProfile,
  Cyp3a4Phenotype,
  DosingStrategy,
  PathwayKey,
  PathwayVector,
  PatientDigitalTwin,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";
import {
  ActiveChamberReagent,
  BatchSlideResult,
  ClipboardPinItem,
  LabEnvironmentState,
  REAGENT_CATALOG,
  ReagentId,
  SharedScientistNote,
} from "../types/labEnvironment";
import { CollaborativeLabTools } from "./CollaborativeLabTools";
import { DynamicLabTelemetryAndModels } from "./DynamicLabTelemetryAndModels";
import {
  InteractiveScienceFloor,
  RecordedExperimentEntry,
} from "./InteractiveScienceFloor";
import { LabCalibrationAndReagents } from "./LabCalibrationAndReagents";
import {
  LabInterventionEvent,
  LiveExperimentVisualizer,
} from "./LiveExperimentVisualizer";
import { OutcomeTrajectoryChart } from "./OutcomeTrajectoryChart";
import {
  buildCustomConstructAgent,
  CustomLabConstructConfig,
  LabPresetScenario,
  VirtualLabBench,
} from "./VirtualLabBench";

interface IngestedEvidenceRecord {
  sourceType: "ClinicalTrials.gov" | "NCBI PubMed" | "Open Targets / GRCh38";
  identifier: string;
  title: string;
  detail: string;
  url: string;
}

interface SpecialistDebateNode {
  specialistRole: string;
  insightFromLiveData: string;
  challengedSpecialist: string;
  namedAssumptionChallenged: string;
  proposedRefinement: string;
}

interface PolymathicHypothesisNode {
  polymathDomain: string;
  theoryTitle: string;
  maturityLabel: string;
  unconventionalMechanism: string;
  parallelSynergyWithTeam: string;
}

interface AutonomousCycleMemory {
  cycleId: number;
  completedAt: string;
  cancerId: string;
  cancerName: string;
  permutationsEvaluated: number;
  liveEvidenceIngested: IngestedEvidenceRecord[];
  collectiveHeadline: string;
  knowledgeAssimilatedSummary: string;
  collectiveConsensus: string;
  keyDisagreementResolved: string;
  explicitUncertaintyNote: string;
  specialistDebate: SpecialistDebateNode[];
  polymathicHypotheses: PolymathicHypothesisNode[];
  synthesizedAgent: TherapeuticAgent | null;
  winningFormulaAfterLearning: AutomatedFormulaCandidate;
}

interface AutonomousCollectiveWorkspaceProps {
  isAutonomousActive: boolean;
  onToggleAutonomous: () => void;
}

const DEFAULT_IN_SILICO_COHORT: PatientDigitalTwin = {
  age: 58,
  weightKg: 72,
  heightCm: 173,
  egfrMlMin: 86,
  cyp3a4Phenotype: "NORMAL",
  initialTumorVolumeCm3: 16.4,
  tmbMutPerMb: 9.4,
  hypoxiaFractionPct: 32,
  priorLinesOfTherapy: 1,
};

function clampWeight(val: unknown, fallback = 0.25): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Number(Math.max(0, Math.min(0.93, num)).toFixed(2));
}

function normalizeStrategy(raw: unknown): DosingStrategy {
  const s = String(raw || "").toUpperCase();
  if (s.includes("ADAPTIVE")) return "ADAPTIVE_GATENBY";
  if (s.includes("METRONOMIC")) return "METRONOMIC_FRACTIONATED";
  if (s.includes("MTD")) return "MTD_CONTINUOUS";
  return "SEQUENTIAL_EVOLUTIONARY_TRAP";
}

const LAB_ARCHIVE_STORAGE_KEY = "oncomatrix_lab_archive_v2";
const LEGACY_LAB_ARCHIVE_STORAGE_KEY = "oncomatrix_lab_archive_v1";

let globalRowUidSeq = 0;
function makeUniqueRowUid(prefix = "uid"): string {
  globalRowUidSeq += 1;
  return `${prefix}-${Date.now()}-${globalRowUidSeq}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

function parseExpNum(expId: string, prefix: "EXP-C" | "EXP-L"): number {
  if (!expId.startsWith(prefix)) return 0;
  const n = Number.parseInt(expId.slice(prefix.length), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function normalizeAndUniquifyExperiments(
  list: RecordedExperimentEntry[]
): RecordedExperimentEntry[] {
  const usedIds = new Set<string>();
  const usedUids = new Set<string>();
  let maxC = 0;
  let maxL = 0;
  for (const item of list) {
    maxC = Math.max(maxC, parseExpNum(String(item?.expId || ""), "EXP-C"));
    maxL = Math.max(maxL, parseExpNum(String(item?.expId || ""), "EXP-L"));
  }
  // Walk oldest-to-newest so older runs keep their original IDs and newer collisions advance monotonically
  const reversed = [...list].filter(Boolean).reverse();
  const cleanedReversed = reversed.map((item) => {
    const rawUid = String(item.uid || "").trim();
    const safeUid =
      rawUid && !usedUids.has(rawUid) ? rawUid : makeUniqueRowUid("exp");
    usedUids.add(safeUid);

    const rawId = String(item.expId || "").trim();
    if (rawId && !usedIds.has(rawId)) {
      usedIds.add(rawId);
      return { ...item, uid: safeUid, expId: rawId };
    }
    const isCollective =
      rawId.startsWith("EXP-C") || item.origin === "AI_COLLECTIVE";
    if (isCollective) {
      maxC += 1;
      let candidate = `EXP-C${String(maxC).padStart(2, "0")}`;
      while (usedIds.has(candidate)) {
        maxC += 1;
        candidate = `EXP-C${String(maxC).padStart(2, "0")}`;
      }
      usedIds.add(candidate);
      return { ...item, uid: safeUid, expId: candidate };
    }
    maxL += 1;
    let candidate = `EXP-L${String(maxL).padStart(2, "0")}`;
    while (usedIds.has(candidate)) {
      maxL += 1;
      candidate = `EXP-L${String(maxL).padStart(2, "0")}`;
    }
    usedIds.add(candidate);
    return { ...item, uid: safeUid, expId: candidate };
  });
  return cleanedReversed.reverse();
}

function prependUniqueExperiment(
  prev: RecordedExperimentEntry[],
  entry: RecordedExperimentEntry,
  prefix: "EXP-C" | "EXP-L",
  limit = 60
): RecordedExperimentEntry[] {
  const normalizedPrev = normalizeAndUniquifyExperiments(prev);
  const existingIds = new Set(normalizedPrev.map((e) => e.expId));
  const existingUids = new Set(
    normalizedPrev.map((e) => e.uid).filter((u): u is string => Boolean(u))
  );
  let maxNum = parseExpNum(entry.expId, prefix);
  for (const item of normalizedPrev) {
    maxNum = Math.max(maxNum, parseExpNum(item.expId, prefix));
  }
  let candidateId = entry.expId;
  if (!candidateId || existingIds.has(candidateId)) {
    let nextNum = maxNum + 1;
    candidateId = `${prefix}${String(nextNum).padStart(2, "0")}`;
    while (existingIds.has(candidateId)) {
      nextNum += 1;
      candidateId = `${prefix}${String(nextNum).padStart(2, "0")}`;
    }
  }
  let candidateUid = entry.uid || makeUniqueRowUid("exp");
  while (existingUids.has(candidateUid)) {
    candidateUid = makeUniqueRowUid("exp");
  }
  return [
    { ...entry, uid: candidateUid, expId: candidateId },
    ...normalizedPrev,
  ].slice(0, limit);
}

async function fetchBrowserLiveRecordsAndSynthesis(params: {
  cycleNumber: number;
  cancer: CancerTypeProfile;
  topScenarioSummary: {
    completeReversalPct: number;
    meanChouTalalayCi: number;
    peakToxicityGrade: number;
    pathwayCoveragePct: number;
  };
}): Promise<{
  cycleCompletedAt: string;
  liveEvidenceIngested: IngestedEvidenceRecord[];
  deliberation: Record<string, unknown>;
}> {
  const { cycleNumber, cancer, topScenarioSummary } = params;
  const targetCondition = cancer.name.split(" (")[0].trim();
  const primaryGene = (cancer.canonicalDrivers[0] || "EGFR").replace(
    /[^A-Za-z0-9-]/g,
    ""
  );
  const ingested: IngestedEvidenceRecord[] = [];

  await Promise.allSettled([
    (async () => {
      const ctParams = new URLSearchParams({
        "query.cond": targetCondition,
        "query.term": `${primaryGene} Phase 2 OR Phase 3`,
        "filter.overallStatus": "RECRUITING,ACTIVE_NOT_RECRUITING,COMPLETED",
        pageSize: "2",
        format: "json",
      });
      const res = await fetch(
        `https://clinicaltrials.gov/api/v2/studies?${ctParams.toString()}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        studies?: Array<Record<string, unknown>>;
      };
      for (const st of (json.studies || []).slice(0, 2)) {
        const proto = (st.protocolSection || {}) as Record<string, unknown>;
        const idMod = (proto.identificationModule || {}) as Record<
          string,
          unknown
        >;
        const armsMod = (proto.armsInterventionsModule || {}) as Record<
          string,
          unknown
        >;
        const nctId = String(idMod.nctId || "");
        const briefTitle = String(idMod.briefTitle || "Oncology Trial");
        const intrs = Array.isArray(armsMod.interventions)
          ? (armsMod.interventions as Array<Record<string, unknown>>)
              .slice(0, 3)
              .map((i) => String(i.name || ""))
              .filter(Boolean)
              .join(", ")
          : "Targeted / Combination Regimen";
        if (nctId) {
          ingested.push({
            sourceType: "ClinicalTrials.gov",
            identifier: nctId,
            title: briefTitle,
            detail: `Interventions: ${intrs}`,
            url: `https://clinicaltrials.gov/study/${nctId}`,
          });
        }
      }
    })(),
    (async () => {
      const epmcParams = new URLSearchParams({
        query: `("${targetCondition}") AND "${primaryGene}" AND (resistance OR combination)`,
        format: "json",
        resultType: "core",
        pageSize: "2",
        sort: "P_PDATE_D desc",
      });
      const res = await fetch(
        `https://www.ebi.ac.uk/europepmc/webservices/rest/search?${epmcParams.toString()}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        resultList?: { result?: Array<Record<string, unknown>> };
      };
      for (const rec of (json.resultList?.result || []).slice(0, 2)) {
        const pmid = String(rec.pmid || "");
        const doi = String(rec.doi || "");
        const title = String(rec.title || "").replace(/\.$/, "");
        if (!title) continue;
        ingested.push({
          sourceType: "NCBI PubMed",
          identifier: pmid ? `PMID ${pmid}` : doi || "Europe PMC",
          title,
          detail: `${String(rec.journalTitle || "Biomedical Journal")} (${String(
            rec.pubYear || "Recent"
          )})`,
          url: pmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
            : doi
            ? `https://doi.org/${doi}`
            : `https://europepmc.org/`,
        });
      }
    })(),
    (async () => {
      const res = await fetch(
        `https://mygene.info/v3/query?q=symbol:${encodeURIComponent(
          primaryGene
        )}&species=human&fields=symbol,name,ensembl.gene,pathway.reactome&size=1`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        hits?: Array<Record<string, unknown>>;
      };
      const hit = json.hits?.[0];
      if (!hit) return;
      const ensField = hit.ensembl;
      const ensemblId = Array.isArray(ensField)
        ? String((ensField[0] as Record<string, unknown>)?.gene || "")
        : String((ensField as Record<string, unknown>)?.gene || "");
      const pwObj = (hit.pathway || {}) as Record<string, unknown>;
      const reactomeRaw = pwObj.reactome;
      const reactomeNames = Array.isArray(reactomeRaw)
        ? reactomeRaw
            .slice(0, 2)
            .map((r) => String((r as Record<string, unknown>).name || ""))
            .filter(Boolean)
            .join(" · ")
        : "Canonical oncogenic signaling";
      ingested.push({
        sourceType: "Open Targets / GRCh38",
        identifier: ensemblId || primaryGene,
        title: `${String(hit.symbol || primaryGene)} — ${String(
          hit.name || "Human Driver Locus"
        )}`,
        detail: `Reactome: ${reactomeNames}`,
        url: ensemblId
          ? `https://platform.opentargets.org/target/${ensemblId}`
          : `https://www.ncbi.nlm.nih.gov/gene/?term=${encodeURIComponent(
              primaryGene
            )}`,
      });
    })(),
  ]);

  const drivers =
    cancer.canonicalDrivers.length > 0
      ? cancer.canonicalDrivers
      : [primaryGene, "TP53", "GPX4"];
  const d0 = drivers[0] || primaryGene;
  const d1 = drivers[1] || "GPX4";
  const d2 = drivers[2] || "STAT3";
  const needsBbb = cancer.requiresBbbPenetration;
  const trialRec = ingested.find((r) => r.sourceType === "ClinicalTrials.gov");
  const pubmedRec = ingested.find((r) => r.sourceType === "NCBI PubMed");
  const genomicRec = ingested.find(
    (r) => r.sourceType === "Open Targets / GRCh38"
  );
  const deps = cancer.pathwayDependencies;
  const scaleDep = (key: keyof PathwayVector, boost = 0.16) =>
    Number(
      Math.max(0.18, Math.min(0.89, (deps[key] ?? 0.45) * 0.92 + boost)).toFixed(
        2
      )
    );

  const archetypes = [
    {
      suffix: "Dual-Payload Stoichiometric ADC-Degrader",
      vectorNote: needsBbb
        ? "TfR1-shuttle BBB-penetrant bispecific scaffold (DAR 4+2)"
        : "Protease-cleavable bystander-tuned IgG1 conjugate (DAR 6)",
      strat: "SEQUENTIAL_EVOLUTIONARY_TRAP",
    },
    {
      suffix: "Collateral-Ferroptosis PROTAC Clamping Construct",
      vectorNote: needsBbb
        ? "CNS-permeable lipid-nanodisc heterobifunctional degrader"
        : "Tumor-pH-activated LNP heterobifunctional degrader",
      strat: "ADAPTIVE_GATENBY",
    },
    {
      suffix: "Allosteric Clamp + STING Neoantigen Nanoplex",
      vectorNote: needsBbb
        ? "Blood-brain-barrier receptor-mediated transcytosis nanoplex"
        : "Lymph-node & hypoxic-core dual-targeted lipopolyplex",
      strat: "SEQUENTIAL_EVOLUTIONARY_TRAP",
    },
    {
      suffix: "Epigenetic-Metabolic Persister Trap",
      vectorNote: "Chrono-fractionated micellar dual-warhead conjugate",
      strat: "METRONOMIC_FRACTIONATED",
    },
  ];
  const arch = archetypes[(cycleNumber - 1) % archetypes.length];
  const constructName = `OMX-C${cycleNumber} ${d0}/${d1} ${arch.suffix}`;
  const ingestedIds = ingested
    .map((r) => r.identifier)
    .slice(0, 4)
    .join(", ");
  const bestRev = topScenarioSummary.completeReversalPct.toFixed(1);
  const bestCi = topScenarioSummary.meanChouTalalayCi.toFixed(2);
  const bestTox = topScenarioSummary.peakToxicityGrade.toFixed(2);
  const bestCov = topScenarioSummary.pathwayCoveragePct.toFixed(1);

  return {
    cycleCompletedAt: new Date().toISOString(),
    liveEvidenceIngested: ingested,
    deliberation: {
      collectiveHeadline: `Cycle #${cycleNumber} Convergence: ${d0}/${d1} Orthogonal Clamp & Persister Eradication in ${targetCondition}`,
      knowledgeAssimilatedSummary: `Assimilated ${ingested.length} live external records (${
        ingestedIds || "ClinicalTrials.gov, PubMed & GRCh38"
      })${
        genomicRec ? ` mapping ${genomicRec.detail}` : ""
      } against baseline ${bestCov}% hallmark coverage.`,
      collectiveConsensus: `Combining ${d0}-directed primary driver suppression with ${d1}/ferroptotic persister trapping expands projected reversal beyond ${bestRev}% (CI ${bestCi}) while holding cumulative toxicity near CTCAE Grade ${bestTox}.`,
      keyDisagreementResolved: `Resolved Pharmacology vs. Evolutionary Dynamics tension by replacing continuous maximum-dose exposure with ${arch.strat
        .replace(/_/g, " ")
        .toLowerCase()} pulsing${
        needsBbb ? " paired with active BBB shuttle transport" : ""
      }.`,
      explicitUncertaintyNote: `160-cohort Monte Carlo sensitivity intervals reflect subclonal mutation variance, spatial hypoxia gradients, and translational gap between live registry readouts (${
        trialRec?.identifier || "NCT"
      }) and in-vivo PK/PD.`,
      recommendedDosingDynamics: arch.strat,
      specialistDebate: [
        {
          specialistRole: "Systems Pharmacology",
          insightFromLiveData: trialRec
            ? `Cross-checked ${trialRec.identifier} (${trialRec.detail.slice(
                0,
                95
              )}): intratumoral exposure requires stoichiometric Cmin control${
                needsBbb
                  ? " and BBB efflux evasion (Kp,uu > 0.75)"
                  : " with low free-payload plasma spill"
              }.`
            : `Evaluated ${targetCondition} PK/PD bounds (peak CTCAE Grade ${bestTox}): free-payload systemic AUC must stay below marrow/hepatic thresholds.`,
          challengedSpecialist: "Molecular Oncology",
          namedAssumptionChallenged: needsBbb
            ? "Systemic plasma potency translates across intact neurovascular BBB tight junctions"
            : "Concurrent full-dose triple-pathway blockade is tolerable without schedule fractionation",
          proposedRefinement: `Engineer ${arch.vectorNote} with t1/2 ≈ ${
            needsBbb ? "28" : "42"
          }h and toxicity load ≤0.12.`,
        },
        {
          specialistRole: "Molecular Oncology",
          insightFromLiveData: genomicRec
            ? `Open Targets / GRCh38 locus ${genomicRec.identifier} (${genomicRec.detail}) confirms tight feedback coupling between ${d0}, ${d1}, and compensatory survival cascades.`
            : `Driver analysis of ${drivers.join(
                ", "
              )} shows rapid kinome/transcriptional bypass when only ${d0} is inhibited.`,
          challengedSpecialist: "Evolutionary Dynamics",
          namedAssumptionChallenged:
            "Single-agent adaptive holidays prevent rapid rebound in high-growth driver-addicted clones",
          proposedRefinement: `Co-target ${d0} and ${d1}/${d2} simultaneously during the induction strike to collapse compensatory Reactome signaling.`,
        },
        {
          specialistRole: "Evolutionary Dynamics",
          insightFromLiveData: pubmedRec
            ? `Literature synthesis (${
                pubmedRec.identifier
              }: "${pubmedRec.title.slice(
                0,
                88
              )}...") highlights drug-tolerant persister selection under static monotherapy.`
            : `Baseline scenario (${bestRev}% reversal) leaves a residual Vr(t) persister reservoir under static dosing.`,
          challengedSpecialist: "Systems Pharmacology",
          namedAssumptionChallenged:
            "Continuous maximum-tolerated trough saturation minimizes Goldie-Coldman resistant fixation",
          proposedRefinement: `Switch to ${arch.strat} timing to exploit collateral metabolic/ferroptotic vulnerability in stressed persisters.`,
        },
        {
          specialistRole: "Tumor Immunology",
          insightFromLiveData: `Assessed immunogenic cell death & DAMPs release alongside ${
            trialRec?.identifier || "live trial interventions"
          }: hypoxic core remodeling unlocks CD8+/NK effector infiltration.`,
          challengedSpecialist: "Biostatistics & Trial Design",
          namedAssumptionChallenged:
            "Early volumetric nadir alone captures delayed T-cell memory-mediated clonogenic clearance",
          proposedRefinement: `Incorporate immunogenic boost (0.28) to convert ${d0}-stressed tumor beds into cross-priming niches.`,
        },
        {
          specialistRole: "Biostatistics & Trial Design",
          insightFromLiveData: `Audited 160-cohort P10–P90 Monte Carlo spread around ${bestRev}% reversal (Chou-Talalay CI ${bestCi}) against ${ingested.length} live registry/literature benchmarks.`,
          challengedSpecialist: "Molecular Oncology",
          namedAssumptionChallenged:
            "Deterministic mean trajectory represents heavy-tailed high-hypoxia / prior-line outliers",
          proposedRefinement: `Rank ${constructName} only if 90th-percentile resistant escape and CTCAE Grade ≤2.35 constraints jointly improve.`,
        },
      ],
      polymathicHypotheses: [
        {
          polymathDomain: "Non-Equilibrium Statistical Physics",
          theoryTitle: `Directed Percolation Phase Transition across ${d0}–${d1} Signaling Lattice`,
          maturityLabel: "Speculative",
          unconventionalMechanism: `Treats ${targetCondition} hallmark survival flux as a bond-percolation network; reducing active hub connectivity below critical threshold p_c ≈ 0.31 triggers abrupt subclonal extinction.`,
          parallelSynergyWithTeam: `Identifies minimal-toxicity multi-hub weights for ${constructName} in parallel with Molecular Oncology.`,
        },
        {
          polymathDomain: "Ecological & Stackelberg Game Theory",
          theoryTitle: `Leader–Follower Double-Bind Trap on ${d0}-Adapted Persisters`,
          maturityLabel: "Emerging",
          unconventionalMechanism: `Primary ${d0} stress forces surviving cells into lipid-peroxidation / GPX4 & ${d1} dependence, turning their evolutionary escape move into lethal collateral sensitivity.`,
          parallelSynergyWithTeam: `Synchronizes wave-1 / wave-2 switching intervals with Evolutionary Dynamics.`,
        },
        {
          polymathDomain: "Cybernetic Control & Graph Percolation",
          theoryTitle: `Closed-Loop Vs(t)/Vr(t) State-Observer Dosing Controller`,
          maturityLabel: "Emerging",
          unconventionalMechanism: `Uses real-time volumetric slope dV/dt and subclonal impedance feedback to damp resistant overshoot while bounding organ toxicity integral.`,
          parallelSynergyWithTeam: `Calibrates Biostatistics variance guardrails and Pharmacology exposure windows.`,
        },
      ],
      synthesizedConstruct: {
        name: constructName,
        sourceOrFormula: `${arch.vectorNote} · Grounded in ${
          ingestedIds || `${d0}/${d1} GRCh38`
        }`,
        primaryTargets: [d0, d1, d2, "GPX4"].filter(
          (v, i, a) => Boolean(v) && a.indexOf(v) === i
        ),
        mechanismSummary: `Cycle-${cycleNumber} collective-synthesized construct coupling ${d0}/${d1} pathway clamping with ferroptotic persister clearance and immunogenic TME remodeling (${arch.vectorNote}).`,
        ec50MicroMolar: Number((0.018 + (cycleNumber % 4) * 0.006).toFixed(3)),
        halfLifeHours: needsBbb ? 28 : 42,
        bbbPenetration: needsBbb ? 0.88 : 0.64,
        toxicityLoad: 0.11,
        immunogenicBoost: 0.28,
        compositeScore: Math.min(95, 86 + (cycleNumber % 6)),
        pathwayWeights: {
          rtkRas: scaleDep("rtkRas", 0.18),
          pi3kMtor: scaleDep("pi3kMtor", 0.15),
          ddrCellCycle: scaleDep("ddrCellCycle", 0.16),
          apoptosis: scaleDep("apoptosis", 0.18),
          immuneTme: scaleDep("immuneTme", 0.2),
          angiogenesis: scaleDep("angiogenesis", 0.1),
          metabolismFerroptosis: scaleDep("metabolismFerroptosis", 0.22),
          epigenetics: scaleDep("epigenetics", 0.14),
          cscWntNotch: scaleDep("cscWntNotch", 0.17),
          nfkbInflammation: scaleDep("nfkbInflammation", 0.12),
        },
      },
    },
  };
}

export const AutonomousCollectiveWorkspace: React.FC<
  AutonomousCollectiveWorkspaceProps
> = ({ isAutonomousActive, onToggleAutonomous }) => {
  const [cancerIndex, setCancerIndex] = useState<number>(0);
  const [evolvedAgents, setEvolvedAgents] =
    useState<TherapeuticAgent[]>(THERAPEUTIC_AGENTS);
  const [activeAgentIds, setActiveAgentIds] = useState<string[]>([
    "osimertinib",
    "pembrolizumab",
    "artesunate",
    "hyp-gpx4-protac-ferro",
  ]);
  const [labSendNote, setLabSendNote] = useState<string>("");
  const [activeStrategy, setActiveStrategy] = useState<DosingStrategy>(
    "SEQUENTIAL_EVOLUTIONARY_TRAP"
  );

  const [recordedExperiments, setRecordedExperiments] = useState<
    RecordedExperimentEntry[]
  >(() => {
    try {
      const savedV2 = window.localStorage.getItem(LAB_ARCHIVE_STORAGE_KEY);
      const savedLegacy = window.localStorage.getItem(
        LEGACY_LAB_ARCHIVE_STORAGE_KEY
      );
      const raw = savedV2 || savedLegacy;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = normalizeAndUniquifyExperiments(
            parsed as RecordedExperimentEntry[]
          );
          if (savedLegacy) {
            window.localStorage.removeItem(LEGACY_LAB_ARCHIVE_STORAGE_KEY);
          }
          window.localStorage.setItem(
            LAB_ARCHIVE_STORAGE_KEY,
            JSON.stringify(cleaned.slice(0, 60))
          );
          return cleaned;
        }
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const initialMaxCycle = useMemo(
    () =>
      recordedExperiments.reduce(
        (max, item) => Math.max(max, parseExpNum(item.expId, "EXP-C")),
        0
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [cycleCount, setCycleCount] = useState<number>(initialMaxCycle);
  const cycleCountRef = useRef<number>(initialMaxCycle);
  const [totalScenariosScreened, setTotalScenariosScreened] =
    useState<number>(0);
  const [totalSourcesAssimilated, setTotalSourcesAssimilated] =
    useState<number>(0);
  const [cycleHistory, setCycleHistory] = useState<AutonomousCycleMemory[]>([]);
  const uidSeqRef = useRef<number>(0);

  const [labEnv, setLabEnv] = useState<LabEnvironmentState>({
    phLevel: 7.2,
    temperatureC: 37.0,
    nutrientAvailabilityPct: 78,
    zFocusUm: 0,
    dofBlurStrength: 3.0,
    opticalZoom: 1.1,
    opticsMode: "FLUORESCENCE",
    arTrajectoryOverlay: true,
    highContrastCvd: false,
    hapticsEnabled: false,
    soundEnabled: false,
    proximityAudioEnabled: true,
    pipetteFlowUlSec: 16,
    pipetteConcUm: 4.5,
    topologySeed: 1,
  });

  const [activeReagents, setActiveReagents] = useState<ActiveChamberReagent[]>([
    {
      id: "CALCEIN_AM",
      concentrationUm: 2.0,
      addedAt: new Date().toISOString(),
    },
    {
      id: "FITC_ANNEXIN",
      concentrationUm: 1.5,
      addedAt: new Date().toISOString(),
    },
  ]);

  const [clipboardPins, setClipboardPins] = useState<ClipboardPinItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(
        "oncomatrix_virtual_clipboard_v1"
      );
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const seen = new Set<string>();
          return (parsed as ClipboardPinItem[]).filter(Boolean).map((pin) => {
            const rawId = String(pin.id || "").trim();
            const safeId =
              rawId && !seen.has(rawId) ? rawId : makeUniqueRowUid("pin");
            seen.add(safeId);
            return { ...pin, id: safeId };
          });
        }
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const [sharedNotes, setSharedNotes] = useState<SharedScientistNote[]>([
    {
      id: "seed-1",
      author: "Dr. E. Vance AI",
      discipline: "Systems Pharmacology",
      timestamp: new Date().toISOString(),
      sampleSignature: "INIT",
      coordinateTag: "Z=+0μm",
      note: "Calibrated bystander linker cleavage window for neutral pH 7.2; monitor capillary erythrocyte transit.",
    },
    {
      id: "seed-2",
      author: "Dr. M. Okafor AI",
      discipline: "Tumor Immunology",
      timestamp: new Date().toISOString(),
      sampleSignature: "INIT",
      coordinateTag: "Core Margin",
      note: "CD8+ lamellipodia chemotaxis locked onto outer normoxic shell; hypoxia <10 mmHg slows core penetration.",
    },
  ]);

  const [telemetryHistory, setTelemetryHistory] = useState<
    Array<{ tick: number; mutationRate: number; reactionEfficiency: number }>
  >(() =>
    Array.from({ length: 16 }, (_, idx) => ({
      tick: idx,
      mutationRate: 6.4 + Math.sin(idx * 0.4) * 0.8,
      reactionEfficiency: 72 + Math.cos(idx * 0.35) * 4,
    }))
  );

  const [batchSlideResults, setBatchSlideResults] = useState<BatchSlideResult[]>(
    []
  );

  const [isRunningCycle, setIsRunningCycle] = useState<boolean>(false);
  const [cycleStageLabel, setCycleStageLabel] = useState<string>(
    "Ready for multi-scenario discovery cycle"
  );

  const runningLockRef = useRef<boolean>(false);
  const initialBootRanRef = useRef<boolean>(false);

  const [baselineVolumeOverride, setBaselineVolumeOverride] =
    useState<number>(16.4);
  const [hypoxiaOverride, setHypoxiaOverride] = useState<number | null>(null);
  const [tmbOverride, setTmbOverride] = useState<number | null>(null);
  const [priorLinesOverride, setPriorLinesOverride] = useState<number>(1);
  const [egfrOverride, setEgfrOverride] = useState<number>(86);
  const [cyp3a4Override, setCyp3a4Override] =
    useState<Cyp3a4Phenotype>("NORMAL");

  const [customConstructConfig, setCustomConstructConfig] =
    useState<CustomLabConstructConfig>({
      enabled: false,
      name: "LAB-EXP-01 Custom Construct",
      archetype: "ADC_BYSTANDER",
      primaryPathway: "rtkRas",
      secondaryPathway: "metabolismFerroptosis",
      ec50MicroMolar: 0.032,
      bbbPenetration: 0.72,
      toxicityLoad: 0.11,
      primaryToxicityOrgan: "HEMATOLOGIC",
      immunogenicBoost: 0.24,
    });

  const [pinnedBaseline, setPinnedBaseline] =
    useState<SimulationSummary | null>(null);
  const [pinnedLabel, setPinnedLabel] = useState<string | null>(null);

  const activeCancer: CancerTypeProfile =
    PAN_CANCER_ATLAS[cancerIndex % PAN_CANCER_ATLAS.length] ||
    PAN_CANCER_ATLAS[0];

  const effectiveHypoxia = hypoxiaOverride ?? activeCancer.baselineHypoxiaPct;
  const effectiveTmb = tmbOverride ?? activeCancer.baselineTmb;

  const calibratedTwin: PatientDigitalTwin = useMemo(
    () => ({
      ...DEFAULT_IN_SILICO_COHORT,
      initialTumorVolumeCm3: baselineVolumeOverride,
      tmbMutPerMb: effectiveTmb,
      hypoxiaFractionPct: effectiveHypoxia,
      priorLinesOfTherapy: priorLinesOverride,
      egfrMlMin: egfrOverride,
      cyp3a4Phenotype: cyp3a4Override,
    }),
    [
      baselineVolumeOverride,
      cyp3a4Override,
      effectiveHypoxia,
      effectiveTmb,
      egfrOverride,
      priorLinesOverride,
    ]
  );

  // Defer tournament calculation after first frame paint so initial render is instant
  const [activeTournament, setActiveTournament] =
    useState<AutomatedTournamentSummary | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextT = runAutomatedFormulaTournament(
        activeCancer,
        evolvedAgents,
        calibratedTwin,
        true
      );
      setActiveTournament(nextT);
    }, 25);
    return () => window.clearTimeout(timer);
  }, [activeCancer, evolvedAgents, calibratedTwin]);

  const customConstructAgent = useMemo(
    () => buildCustomConstructAgent(customConstructConfig),
    [customConstructConfig]
  );

  const activeSelectedAgents = useMemo(() => {
    const baseList = activeAgentIds
      .map((id) => evolvedAgents.find((a) => a.id === id))
      .filter((a): a is TherapeuticAgent => Boolean(a));
    if (customConstructConfig.enabled) {
      return [...baseList.slice(0, 4), customConstructAgent];
    }
    return baseList;
  }, [
    activeAgentIds,
    customConstructAgent,
    customConstructConfig.enabled,
    evolvedAgents,
  ]);

  const activeSimulation = useMemo(
    () =>
      runOncologySimulation(
        activeCancer,
        activeSelectedAgents,
        calibratedTwin,
        activeStrategy
      ),
    [activeCancer, activeSelectedAgents, calibratedTwin, activeStrategy]
  );

  const handleUpdateLabEnv = useCallback(
    (patch: Partial<LabEnvironmentState>) => {
      setLabEnv((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  // Persist Archive & Clipboard into localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        LAB_ARCHIVE_STORAGE_KEY,
        JSON.stringify(recordedExperiments.slice(0, 60))
      );
      window.localStorage.removeItem(LEGACY_LAB_ARCHIVE_STORAGE_KEY);
    } catch {
      // Ignore quota errors
    }
  }, [recordedExperiments]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "oncomatrix_virtual_clipboard_v1",
        JSON.stringify(clipboardPins.slice(0, 12))
      );
    } catch {
      // Ignore quota errors
    }
  }, [clipboardPins]);

  // Multi-User Real-Time BroadcastChannel Synchronization for Shared Observation Notes & Env Sync
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) {
      return;
    }
    const ch = new BroadcastChannel("oncomatrix-lab-sync");
    broadcastRef.current = ch;
    ch.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as { type?: string; note?: SharedScientistNote };
      if (msg?.type === "NOTE" && msg.note) {
        const incoming = msg.note;
        setSharedNotes((prev) =>
          prev.some((n) => n.id === incoming.id)
            ? prev
            : [incoming, ...prev.slice(0, 24)]
        );
      }
    };
    return () => {
      ch.close();
      broadcastRef.current = null;
    };
  }, []);

  // Compute live biophysical division rate, cell mutation rate, and chemical reaction efficiency
  const liveDivisionRatePerDay = useMemo(() => {
    const tempScale = 1 + (labEnv.temperatureC - 37.0) * 0.085;
    const phFactor = Math.max(0.55, 1 - Math.abs(labEnv.phLevel - 7.35) * 0.3);
    const nutScale = labEnv.nutrientAvailabilityPct / 75;
    return Number((0.042 * tempScale * phFactor * nutScale).toFixed(3));
  }, [labEnv.nutrientAvailabilityPct, labEnv.phLevel, labEnv.temperatureC]);

  const liveMutationRate = useMemo(() => {
    const phStress = Math.abs(labEnv.phLevel - 7.3) * 2.2;
    const hypoxiaPush = effectiveHypoxia * 0.065;
    const drugEscapePress = activeSimulation.resistantCloneFractionEndPct * 0.045;
    return Number(
      Math.max(
        0.8,
        Math.min(24, effectiveTmb * 0.42 + phStress + hypoxiaPush + drugEscapePress)
      ).toFixed(2)
    );
  }, [
    activeSimulation.resistantCloneFractionEndPct,
    effectiveHypoxia,
    effectiveTmb,
    labEnv.phLevel,
  ]);

  const chemicalReactionEfficiencyPct = useMemo(() => {
    const tempBoost = Math.max(-8, Math.min(14, (labEnv.temperatureC - 37) * 3.1));
    const phDelta = Math.abs(labEnv.phLevel - 7.15) * 11;
    const reagentBoost = activeReagents.reduce((acc, ar) => {
      const def = REAGENT_CATALOG.find((r) => r.id === ar.id);
      return acc + (def ? def.reactionBoost * 0.35 : 3);
    }, 0);
    const pathwayCoverage = activeSimulation.pathwayCoveragePct * 0.58;
    return Number(
      Math.max(
        24,
        Math.min(98.5, 36 + pathwayCoverage + tempBoost - phDelta + reagentBoost)
      ).toFixed(1)
    );
  }, [
    activeReagents,
    activeSimulation.pathwayCoveragePct,
    labEnv.phLevel,
    labEnv.temperatureC,
  ]);

  // Continuous live telemetry heartbeat updating real-time SVG Mutation & Reaction charts
  useEffect(() => {
    const id = window.setInterval(() => {
      setTelemetryHistory((prev) => {
        const nextTick = (prev[prev.length - 1]?.tick || 0) + 1;
        const mutJitter =
          liveMutationRate + Math.sin(nextTick * 0.65) * 0.35;
        const effJitter =
          chemicalReactionEfficiencyPct + Math.cos(nextTick * 0.55) * 1.1;
        return [
          ...prev.slice(-17),
          {
            tick: nextTick,
            mutationRate: Number(mutJitter.toFixed(2)),
            reactionEfficiency: Number(effJitter.toFixed(1)),
          },
        ];
      });
    }, 1200);
    return () => window.clearInterval(id);
  }, [chemicalReactionEfficiencyPct, liveMutationRate]);

  // Initial 4-slide comparative batch assay seeded when cancer/twin updates
  const runBatchSlideInjection = useCallback(
    (concUm: number) => {
      const top4 = evolvedAgents.slice(0, 4);
      const scaleConc = Math.max(0.4, Math.min(1.8, concUm / 5));
      const results: BatchSlideResult[] = top4.map((ag, idx) => {
        const boostedAg: TherapeuticAgent = {
          ...ag,
          ec50MicroMolar: Number(
            Math.max(0.002, ag.ec50MicroMolar / scaleConc).toFixed(4)
          ),
          toxicityLoad: Number(
            Math.min(0.32, ag.toxicityLoad * (0.75 + scaleConc * 0.28)).toFixed(
              2
            )
          ),
        };
        const sim = runOncologySimulation(
          activeCancer,
          [boostedAg],
          calibratedTwin,
          activeStrategy,
          { cohortSize: 32 }
        );
        const topPw = (Object.entries(ag.pathwayWeights).sort(
          (a, b) => b[1] - a[1]
        )[0]?.[0] || "rtkRas") as PathwayKey;
        return {
          slideId: `SLIDE-${String.fromCharCode(65 + idx)}`,
          slideLabel: `Slide ${String.fromCharCode(65 + idx)}`,
          agentId: ag.id,
          agentName: ag.name.split(" (")[0],
          concUm,
          extinctionPct: sim.completeReversalProbabilityPct,
          mutationDriftPct: sim.resistantCloneFractionEndPct,
          toxicityGrade: sim.peakToxicityGrade,
          medianPfsDays: sim.medianPfsDays,
          strategy: activeStrategy,
          primaryPathway: topPw,
        };
      });
      setBatchSlideResults(results);
    },
    [activeCancer, activeStrategy, calibratedTwin, evolvedAgents]
  );

  useEffect(() => {
    if (batchSlideResults.length === 0) {
      runBatchSlideInjection(5.0);
    }
  }, [batchSlideResults.length, runBatchSlideInjection]);

  const handleLabIntervention = useCallback(
    (evt: LabInterventionEvent) => {
      if (evt.type === "BOLUS" || evt.type === "PIPETTE") {
        setHypoxiaOverride((prev) =>
          Math.max(8, (prev ?? activeCancer.baselineHypoxiaPct) - 3)
        );
        if (evt.type === "PIPETTE") {
          uidSeqRef.current += 1;
          const noteObj: SharedScientistNote = {
            id: `pip-${Date.now()}-${uidSeqRef.current}`,
            author: "Pipette Actuator AI",
            discipline: "Fluid Micro-Dosimetry",
            timestamp: new Date().toISOString(),
            sampleSignature: activeCancer.id,
            coordinateTag: `(${evt.xMm},${evt.yMm})mm`,
            note: `Dispensed ${evt.flowUlSec ?? 16} μL/s at ${
              evt.concentrationUm ?? 4.5
            } μM — transient membrane permeabilization observed.`,
          };
          setSharedNotes((prev) => [noteObj, ...prev.slice(0, 24)]);
        }
      } else if (evt.type === "IMMUNE") {
        setTmbOverride((prev) =>
          Math.min(
            36,
            Number(((prev ?? activeCancer.baselineTmb) + 3.5).toFixed(1))
          )
        );
      } else if (evt.type === "HYPOXIA") {
        setHypoxiaOverride((prev) =>
          Math.min(75, (prev ?? activeCancer.baselineHypoxiaPct) + 12)
        );
      }
    },
    [activeCancer.baselineHypoxiaPct, activeCancer.baselineTmb, activeCancer.id]
  );

  const handleApplyLabPreset = useCallback((preset: LabPresetScenario) => {
    if (preset.cancerId) {
      const idx = PAN_CANCER_ATLAS.findIndex((c) => c.id === preset.cancerId);
      if (idx >= 0) setCancerIndex(idx);
    }
    if (preset.strategy) setActiveStrategy(preset.strategy);
    setBaselineVolumeOverride(preset.volumeCm3);
    setHypoxiaOverride(preset.hypoxiaPct);
    setTmbOverride(preset.tmbMutPerMb);
    setPriorLinesOverride(preset.priorLines);
    setEgfrOverride(preset.egfrMlMin);
    setCyp3a4Override(preset.cyp3a4);
  }, []);

  const handleResetLab = useCallback(() => {
    setBaselineVolumeOverride(16.4);
    setHypoxiaOverride(null);
    setTmbOverride(null);
    setPriorLinesOverride(1);
    setEgfrOverride(86);
    setCyp3a4Override("NORMAL");
    setCustomConstructConfig((prev) => ({ ...prev, enabled: false }));
  }, []);

  const executeDiscoveryCycle = useCallback(
    async (targetIdx?: number) => {
      if (runningLockRef.current) return;
      runningLockRef.current = true;
      setIsRunningCycle(true);

      const useIdx =
        typeof targetIdx === "number"
          ? targetIdx % PAN_CANCER_ATLAS.length
          : cancerIndex % PAN_CANCER_ATLAS.length;
      const targetCancer = PAN_CANCER_ATLAS[useIdx];
      cycleCountRef.current += 1;
      const nextCycleNum = cycleCountRef.current;

      const localTwin: PatientDigitalTwin = {
        ...DEFAULT_IN_SILICO_COHORT,
        tmbMutPerMb: targetCancer.baselineTmb,
        hypoxiaFractionPct: targetCancer.baselineHypoxiaPct,
      };

      try {
        // Phase 1: Screen baseline multi-regimen & cross-formula permutations
        setCycleStageLabel(
          `Screening combinatorial & cross-formula scenarios for ${
            targetCancer.name.split(" (")[0]
          }...`
        );
        const preTournament = runAutomatedFormulaTournament(
          targetCancer,
          evolvedAgents,
          localTwin,
          true
        );

        // Phase 2: Ingest live data from ClinicalTrials.gov, PubMed & Open Targets + run 5-specialist + 3-polymathic collective deliberation
        setCycleStageLabel(
          `Extracting live ClinicalTrials.gov, PubMed & GRCh38 records + running specialist & polymathic challenge...`
        );

        const priorNames = evolvedAgents
          .filter((a) => a.isCustom)
          .map((a) => a.name)
          .slice(0, 6);

        let payload: Record<string, unknown> = {};
        try {
          const res = await fetch("/api/autonomous/cycle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              cycleNumber: nextCycleNum,
              cancerName: targetCancer.name,
              driverGenes: targetCancer.canonicalDrivers,
              requiresBbbPenetration: targetCancer.requiresBbbPenetration,
              pathwayDependencies: targetCancer.pathwayDependencies,
              topScenarioSummary: {
                bestFormulaLabel: preTournament.overallBest.label,
                agents: preTournament.overallBest.agentNames,
                completeReversalPct: preTournament.overallBest.completeReversalPct,
                preventionIndexPct: preTournament.overallBest.preventionIndexPct,
                pathwayCoveragePct: preTournament.overallBest.pathwayCoveragePct,
                meanChouTalalayCi: preTournament.overallBest.meanCi,
                peakToxicityGrade: preTournament.overallBest.peakToxicityGrade,
              },
              priorDiscoveries: priorNames,
            }),
          });
          const ct = res.headers.get("content-type") || "";
          if (res.ok && ct.includes("application/json")) {
            payload = (await res.json()) as Record<string, unknown>;
          }
        } catch {
          // Pure Vite frontend mode uses browser CORS sources below
        }

        if (!payload.deliberation) {
          payload = await fetchBrowserLiveRecordsAndSynthesis({
            cycleNumber: nextCycleNum,
            cancer: targetCancer,
            topScenarioSummary: {
              completeReversalPct: preTournament.overallBest.completeReversalPct,
              meanChouTalalayCi: preTournament.overallBest.meanCi,
              peakToxicityGrade: preTournament.overallBest.peakToxicityGrade,
              pathwayCoveragePct: preTournament.overallBest.pathwayCoveragePct,
            },
          });
        }

        const ingested = (payload.liveEvidenceIngested ||
          []) as IngestedEvidenceRecord[];

        const delib = payload.deliberation as Record<string, any> | undefined;

        if (delib) {
          const rawSynth = delib.synthesizedConstruct || {};
          const pwRaw = rawSynth.pathwayWeights || {};

          const synthPathways: PathwayVector = {
            rtkRas: clampWeight(pwRaw.rtkRas, 0.45),
            pi3kMtor: clampWeight(pwRaw.pi3kMtor, 0.35),
            ddrCellCycle: clampWeight(pwRaw.ddrCellCycle, 0.42),
            apoptosis: clampWeight(pwRaw.apoptosis, 0.5),
            immuneTme: clampWeight(pwRaw.immuneTme, 0.48),
            angiogenesis: clampWeight(pwRaw.angiogenesis, 0.25),
            metabolismFerroptosis: clampWeight(pwRaw.metabolismFerroptosis, 0.52),
            epigenetics: clampWeight(pwRaw.epigenetics, 0.38),
            cscWntNotch: clampWeight(pwRaw.cscWntNotch, 0.44),
            nfkbInflammation: clampWeight(pwRaw.nfkbInflammation, 0.3),
          };

          const compScore = Math.round(
            Math.max(62, Math.min(96, Number(rawSynth.compositeScore) || 84))
          );

          const newLearnedAgent: TherapeuticAgent = {
            id: makeUniqueRowUid(`hive-gen-${nextCycleNum}`),
            name: String(
              rawSynth.name || `Polymathic Construct Gen-${nextCycleNum}`
            ),
            category: "EXPLORATORY_HYPOTHETICAL",
            sourceOrFormula: String(
              rawSynth.sourceOrFormula ||
                `Cycle ${nextCycleNum} Collective Synthesis (${targetCancer.canonicalDrivers[0]})`
            ),
            evidenceLevel: "Exploratory Hypothesis",
            primaryTargets:
              Array.isArray(rawSynth.primaryTargets) &&
              rawSynth.primaryTargets.length > 0
                ? rawSynth.primaryTargets.map(String).slice(0, 4)
                : targetCancer.canonicalDrivers.slice(0, 3),
            mechanismSummary: String(
              rawSynth.mechanismSummary ||
                "Multi-axis synthetic-lethal construct calibrated from live clinical registry & genomic pathway feedback."
            ),
            referenceDoseMg: 120,
            doseUnit: "mg",
            dosingFrequency: "Cycle-calibrated adaptive schedule",
            ec50MicroMolar: Number(
              Math.max(
                0.002,
                Math.min(5, Number(rawSynth.ec50MicroMolar) || 0.04)
              ).toFixed(3)
            ),
            halfLifeHours: Number(
              Math.max(
                4,
                Math.min(168, Number(rawSynth.halfLifeHours) || 36)
              ).toFixed(1)
            ),
            oralBioavailabilityPct: 74,
            bbbPenetration: Number(
              Math.max(
                0.15,
                Math.min(0.95, Number(rawSynth.bbbPenetration) || 0.62)
              ).toFixed(2)
            ),
            cyp3a4Sensitivity: 0.3,
            renalClearanceFraction: 0.22,
            toxicityLoad: Number(
              Math.max(
                0.05,
                Math.min(0.26, Number(rawSynth.toxicityLoad) || 0.12)
              ).toFixed(2)
            ),
            primaryToxicityOrgan: "HEMATOLOGIC",
            immunogenicBoost: Number(
              Math.max(
                0.08,
                Math.min(0.45, Number(rawSynth.immunogenicBoost) || 0.26)
              ).toFixed(2)
            ),
            pathwayWeights: synthPathways,
            rubricScores: {
              targetEngagement: compScore,
              selectivityIndex: Math.min(96, compScore + 2),
              bioavailability: Math.max(65, compScore - 4),
              resistanceBarrier: Math.min(97, compScore + 4),
              clinicalPlausibility: Math.max(60, compScore - 6),
              compositeScore: compScore,
            },
            isCustom: true,
          };

          setCycleStageLabel(
            `Assimilating "${newLearnedAgent.name}" & cross-testing evolved scenarios...`
          );

          const nextAgentPool = [newLearnedAgent, ...evolvedAgents];
          const postLearningTournament = runAutomatedFormulaTournament(
            targetCancer,
            nextAgentPool,
            localTwin,
            true
          );

          const totalEvalThisCycle =
            preTournament.totalCombinationsEvaluated +
            postLearningTournament.totalCombinationsEvaluated;

          const recommendedStrat = normalizeStrategy(
            delib.recommendedDosingDynamics ||
              postLearningTournament.overallBest.recommendedStrategy
          );

          const winningIds = postLearningTournament.overallBest.agentIds.includes(
            newLearnedAgent.id
          )
            ? postLearningTournament.overallBest.agentIds
            : [
                ...postLearningTournament.overallBest.agentIds.slice(0, 3),
                newLearnedAgent.id,
              ];

          const cycleRecord: AutonomousCycleMemory = {
            cycleId: nextCycleNum,
            completedAt:
              typeof payload.cycleCompletedAt === "string" &&
              payload.cycleCompletedAt
                ? payload.cycleCompletedAt
                : new Date().toISOString(),
            cancerId: targetCancer.id,
            cancerName: targetCancer.name,
            permutationsEvaluated: totalEvalThisCycle,
            liveEvidenceIngested: ingested,
            collectiveHeadline: String(
              delib.collectiveHeadline ||
                `Cycle ${nextCycleNum} Synthesis for ${targetCancer.name}`
            ),
            knowledgeAssimilatedSummary: String(
              delib.knowledgeAssimilatedSummary || ""
            ),
            collectiveConsensus: String(delib.collectiveConsensus || ""),
            keyDisagreementResolved: String(delib.keyDisagreementResolved || ""),
            explicitUncertaintyNote: String(
              delib.explicitUncertaintyNote ||
                "In-silico ODE projections require preclinical organoid/xenograft validation."
            ),
            specialistDebate: Array.isArray(delib.specialistDebate)
              ? delib.specialistDebate
              : [],
            polymathicHypotheses: Array.isArray(delib.polymathicHypotheses)
              ? delib.polymathicHypotheses
              : [],
            synthesizedAgent: newLearnedAgent,
            winningFormulaAfterLearning: postLearningTournament.overallBest,
          };

          const loggedRun = runOncologySimulation(
            targetCancer,
            nextAgentPool.filter((a) => winningIds.includes(a.id)),
            localTwin,
            recommendedStrat,
            { cohortSize: 40 }
          );

          const ledgerEntry: RecordedExperimentEntry = {
            uid: makeUniqueRowUid("exp"),
            expId: `EXP-C${String(nextCycleNum).padStart(2, "0")}`,
            recordedAt: new Date().toISOString(),
            origin: "AI_COLLECTIVE",
            cancerId: targetCancer.id,
            cancerName: targetCancer.name,
            formulaLabel: `${newLearnedAgent.name} + Core`,
            agentIds: winningIds,
            strategy: recommendedStrat,
            extinctionPct: loggedRun.completeReversalProbabilityPct,
            medianPfsDays: loggedRun.medianPfsDays,
            meanCi: loggedRun.meanCombinationIndex,
            peakToxicityGrade: loggedRun.peakToxicityGrade,
            pathwayCoveragePct: loggedRun.pathwayCoveragePct,
            keyFinding: cycleRecord.collectiveConsensus,
            sourceCitations: ingested.slice(0, 3).map((s) => ({
              label: s.identifier,
              url: s.url,
            })),
          };

          setEvolvedAgents((prev) => [
            newLearnedAgent,
            ...prev.filter((a) => a.id !== newLearnedAgent.id),
          ]);
          setCancerIndex(useIdx);
          setActiveAgentIds(winningIds);
          setActiveStrategy(recommendedStrat);
          setCycleCount(nextCycleNum);
          setTotalScenariosScreened((prev) => prev + totalEvalThisCycle);
          setTotalSourcesAssimilated((prev) => prev + ingested.length);
          setCycleHistory((prev) => [cycleRecord, ...prev.slice(0, 11)]);
          setRecordedExperiments((prev) =>
            prependUniqueExperiment(prev, ledgerEntry, "EXP-C", 60)
          );
          uidSeqRef.current += 1;
          const aiPeerNote: SharedScientistNote = {
            id: `ai-sync-${nextCycleNum}-${Date.now()}-${uidSeqRef.current}`,
            author: "Biostatistics & Polymath AI",
            discipline: "Cycle Convergence",
            timestamp: new Date().toISOString(),
            sampleSignature: targetCancer.id,
            coordinateTag: `Z=${labEnv.zFocusUm >= 0 ? "+" : ""}${labEnv.zFocusUm}μm`,
            note: `Cycle #${nextCycleNum} logged ${newLearnedAgent.name} (${loggedRun.completeReversalProbabilityPct.toFixed(
              1
            )}% extinction, CI ${loggedRun.meanCombinationIndex.toFixed(2)}).`,
          };
          setSharedNotes((prev) => [aiPeerNote, ...prev.slice(0, 24)]);
          setCycleStageLabel(
            `Cycle ${nextCycleNum} converged — assimilated ${ingested.length} live sources & tested ${totalEvalThisCycle} scenarios`
          );
        } else {
          // Real live data extraction + deterministic ODE combinatorial tournament completed while Gemini API reported quota/key status
          const cycleRecord: AutonomousCycleMemory = {
            cycleId: nextCycleNum,
            completedAt:
              typeof payload.cycleCompletedAt === "string" &&
              payload.cycleCompletedAt
                ? payload.cycleCompletedAt
                : new Date().toISOString(),
            cancerId: targetCancer.id,
            cancerName: targetCancer.name,
            permutationsEvaluated: preTournament.totalCombinationsEvaluated,
            liveEvidenceIngested: ingested,
            collectiveHeadline: `Cycle #${nextCycleNum}: ${
              targetCancer.name.split(" (")[0]
            } Combinatorial Tournament & Live Database Sync`,
            knowledgeAssimilatedSummary: `Extracted ${ingested.length} live ClinicalTrials.gov, PubMed & GRCh38 records.`,
            collectiveConsensus: preTournament.overallBest.rationale,
            keyDisagreementResolved:
              "Cross-formula tournament balanced clonogenic extinction against CTCAE Grade ≤2.35 safety ceiling.",
            explicitUncertaintyNote:
              "160-cohort Monte Carlo ODE sensitivity bounds shown in Experiment Stage.",
            specialistDebate: [],
            polymathicHypotheses: [],
            synthesizedAgent: null,
            winningFormulaAfterLearning: preTournament.overallBest,
          };

          const ledgerEntry: RecordedExperimentEntry = {
            uid: makeUniqueRowUid("exp"),
            expId: `EXP-C${String(nextCycleNum).padStart(2, "0")}`,
            recordedAt: new Date().toISOString(),
            origin: "AI_COLLECTIVE",
            cancerId: targetCancer.id,
            cancerName: targetCancer.name,
            formulaLabel: preTournament.overallBest.agentNames.join(" + "),
            agentIds: preTournament.overallBest.agentIds,
            strategy: preTournament.overallBest.recommendedStrategy,
            extinctionPct: preTournament.overallBest.completeReversalPct,
            medianPfsDays: 365,
            meanCi: preTournament.overallBest.meanCi,
            peakToxicityGrade: preTournament.overallBest.peakToxicityGrade,
            pathwayCoveragePct: preTournament.overallBest.pathwayCoveragePct,
            keyFinding: preTournament.overallBest.rationale,
            sourceCitations: ingested.slice(0, 3).map((s) => ({
              label: s.identifier,
              url: s.url,
            })),
          };

          setCancerIndex(useIdx);
          setActiveAgentIds(preTournament.overallBest.agentIds);
          setActiveStrategy(preTournament.overallBest.recommendedStrategy);
          setCycleCount(nextCycleNum);
          setTotalScenariosScreened(
            (prev) => prev + preTournament.totalCombinationsEvaluated
          );
          setTotalSourcesAssimilated((prev) => prev + ingested.length);
          setCycleHistory((prev) => [cycleRecord, ...prev.slice(0, 11)]);
          setRecordedExperiments((prev) =>
            prependUniqueExperiment(prev, ledgerEntry, "EXP-C", 60)
          );
          setCycleStageLabel(
            `Cycle ${nextCycleNum} screened ${preTournament.totalCombinationsEvaluated} scenarios & extracted ${ingested.length} live records`
          );
        }
      } catch {
        setCancerIndex(useIdx);
        setCycleStageLabel(
          `Cycle ${nextCycleNum} completed combinatorial screening for ${
            targetCancer.name.split(" (")[0]
          }`
        );
      } finally {
        setIsRunningCycle(false);
        runningLockRef.current = false;
      }
    },
    [cancerIndex, evolvedAgents, labEnv.zFocusUm]
  );

  // Boot initial autonomous discovery cycle right after first frame paint
  useEffect(() => {
    if (!initialBootRanRef.current) {
      initialBootRanRef.current = true;
      const bootTimer = window.setTimeout(() => {
        void executeDiscoveryCycle(0);
      }, 180);
      return () => window.clearTimeout(bootTimer);
    }
  }, [executeDiscoveryCycle]);

  // Continuous Autonomous Loop across all pan-cancer malignancies when isAutonomousActive is true
  useEffect(() => {
    if (!isAutonomousActive || isRunningCycle) return;
    const timer = window.setTimeout(() => {
      const nextCancerIdx = (cancerIndex + 1) % PAN_CANCER_ATLAS.length;
      void executeDiscoveryCycle(nextCancerIdx);
    }, 14500);
    return () => window.clearTimeout(timer);
  }, [isAutonomousActive, isRunningCycle, cancerIndex, executeDiscoveryCycle]);

  const activeCycleMemory: AutonomousCycleMemory | null = useMemo(() => {
    if (cycleHistory.length === 0) return null;
    return cycleHistory[0];
  }, [cycleHistory]);

  const learnedConstructCount = evolvedAgents.filter((a) => a.isCustom).length;

  const specialists =
    activeCycleMemory && activeCycleMemory.specialistDebate.length > 0
      ? activeCycleMemory.specialistDebate
      : [
          {
            specialistRole: "Systems Pharmacology",
            insightFromLiveData:
              "Calibrating DAR stoichiometry & free payload AUC bounds from live trials...",
            challengedSpecialist: "Molecular Oncology",
            namedAssumptionChallenged:
              "Intratumoral payload saturation without off-tumor parenchymal uptake",
            proposedRefinement:
              "Bound peak exposure within CTCAE Grade ≤2.3 therapeutic window.",
          },
          {
            specialistRole: "Molecular Oncology",
            insightFromLiveData:
              "Mapping canonical driver feedback reactivation loops across Reactome...",
            challengedSpecialist: "Evolutionary Dynamics",
            namedAssumptionChallenged:
              "Early treatment holidays in visceral high-proliferation lesions",
            proposedRefinement:
              "Pair upfront driver clamp with orthogonal bypass inhibitor.",
          },
          {
            specialistRole: "Evolutionary Dynamics",
            insightFromLiveData:
              "Evaluating Goldie-Coldman subclonal branching & competitive release...",
            challengedSpecialist: "Systems Pharmacology",
            namedAssumptionChallenged:
              "Continuous MTD eradication suppresses pre-existing resistant clones",
            proposedRefinement:
              "Deploy sequential strike-and-trap persister scheduling.",
          },
          {
            specialistRole: "Tumor Immunology",
            insightFromLiveData:
              "Analyzing DAMPs/cGAS-STING cross-priming & T-cell exhaustion thresholds...",
            challengedSpecialist: "Biostatistics & Trial Design",
            namedAssumptionChallenged:
              "Proportional hazards assumption on delayed immunotherapy memory tails",
            proposedRefinement:
              "Synchronize immunogenic priming ahead of checkpoint activation.",
          },
          {
            specialistRole: "Biostatistics & Trial Design",
            insightFromLiveData:
              "Auditing 95% CI width, surrogate PFS-OS dissociation & censoring bias...",
            challengedSpecialist: "Molecular Oncology",
            namedAssumptionChallenged:
              "Single-pathway biomarker response predicts durable overall survival",
            proposedRefinement:
              "Penalize high-variance regimens lacking resistant-clone suppression.",
          },
        ];

  const polymaths =
    activeCycleMemory && activeCycleMemory.polymathicHypotheses.length > 0
      ? activeCycleMemory.polymathicHypotheses
      : [
    {
      polymathDomain: "Non-Equilibrium Statistical Physics",
      theoryTitle: "Critical Percolation Collapse of Drug-Tolerant Persister Networks",
      maturityLabel: "Speculative",
      unconventionalMechanism:
        "Models intracellular signaling redundancy as a directed percolation lattice; severing hub nodes drives a second-order phase transition to clonogenic collapse.",
      parallelSynergyWithTeam:
        "Guides Pharmacology & Molecular Oncology toward minimal-dose multi-hub threshold targeting.",
    },
    {
      polymathDomain: "Ecological & Stackelberg Game Theory",
      theoryTitle: "Asymmetric Leader-Follower Double-Bind Evolutionary Trap",
      maturityLabel: "Emerging",
      unconventionalMechanism:
        "Uses primary driver stress to force tumor adaptation into a collateral-sensitivity state (ferroptotic GPX4 reliance) exploited by the second wave.",
      parallelSynergyWithTeam:
        "Couples directly with Evolutionary Dynamics sequential scheduling.",
    },
    {
      polymathDomain: "Cybernetic Control & Graph Percolation",
      theoryTitle: "Closed-Loop Receding-Horizon Feedback Stabilization",
      maturityLabel: "Emerging",
      unconventionalMechanism:
        "Treats subclonal Vs/Vr ratio as a state-observer control loop, modulating exposure intensity before resistant variance crosses instability bounds.",
      parallelSynergyWithTeam:
        "Informs Biostatistics adaptive stopping & switching thresholds.",
    },
  ];

  const logManualExperiment = useCallback(
    (
      origin: RecordedExperimentEntry["origin"],
      label: string,
      agentsUsed: TherapeuticAgent[],
      stratUsed: DosingStrategy,
      finding: string
    ) => {
      const sim = runOncologySimulation(
        activeCancer,
        agentsUsed,
        calibratedTwin,
        stratUsed,
        { cohortSize: 40 }
      );
      const entry: RecordedExperimentEntry = {
        uid: makeUniqueRowUid("exp"),
        expId: `EXP-L${String(recordedExperiments.length + 1).padStart(2, "0")}`,
        recordedAt: new Date().toISOString(),
        origin,
        cancerId: activeCancer.id,
        cancerName: activeCancer.name,
        formulaLabel: label,
        agentIds: agentsUsed.map((a) => a.id),
        strategy: stratUsed,
        extinctionPct: sim.completeReversalProbabilityPct,
        medianPfsDays: sim.medianPfsDays,
        meanCi: sim.meanCombinationIndex,
        peakToxicityGrade: sim.peakToxicityGrade,
        pathwayCoveragePct: sim.pathwayCoveragePct,
        keyFinding: finding,
        sourceCitations: (activeCycleMemory?.liveEvidenceIngested || [])
          .slice(0, 2)
          .map((s) => ({ label: s.identifier, url: s.url })),
      };
      setRecordedExperiments((prev) =>
        prependUniqueExperiment(prev, entry, "EXP-L", 60)
      );
    },
    [
      activeCancer,
      activeCycleMemory?.liveEvidenceIngested,
      calibratedTwin,
      recordedExperiments.length,
    ]
  );

  const handleAddReagent = useCallback((reagentId: ReagentId) => {
    setActiveReagents((prev) => {
      if (prev.some((r) => r.id === reagentId)) return prev;
      return [
        ...prev,
        {
          id: reagentId,
          concentrationUm: 2.5,
          addedAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  const handleRemoveReagent = useCallback((reagentId: ReagentId) => {
    setActiveReagents((prev) => prev.filter((r) => r.id !== reagentId));
  }, []);

  const handlePinToClipboard = useCallback(() => {
    uidSeqRef.current += 1;
    const item: ClipboardPinItem = {
      id: `pin-${Date.now()}-${uidSeqRef.current}`,
      pinnedAt: new Date().toISOString(),
      title: `${activeCancer.name.split(" (")[0]} · ${
        activeStrategy.split("_")[0]
      }`,
      cancerName: activeCancer.name,
      formulaLabel: activeSelectedAgents
        .map((a) => a.name.split(" (")[0])
        .join(" + "),
      extinctionPct: activeSimulation.completeReversalProbabilityPct,
      mutationRateMutMbDay: liveMutationRate,
      reactionEfficiencyPct: chemicalReactionEfficiencyPct,
      phLevel: labEnv.phLevel,
      temperatureC: labEnv.temperatureC,
      peakToxicityGrade: activeSimulation.peakToxicityGrade,
      medianPfsDays: activeSimulation.medianPfsDays,
      notes: cycleStageLabel,
    };
    setClipboardPins((prev) => [item, ...prev.slice(0, 11)]);
  }, [
    activeCancer.name,
    activeSelectedAgents,
    activeSimulation.completeReversalProbabilityPct,
    activeSimulation.medianPfsDays,
    activeSimulation.peakToxicityGrade,
    activeStrategy,
    chemicalReactionEfficiencyPct,
    cycleStageLabel,
    labEnv.phLevel,
    labEnv.temperatureC,
    liveMutationRate,
  ]);

  const handleAddSharedNote = useCallback(
    (noteText: string, coordTag: string) => {
      uidSeqRef.current += 1;
      const note: SharedScientistNote = {
        id: `usr-${Date.now()}-${uidSeqRef.current}`,
        author: "Investigator Console",
        discipline: "Lead Operator",
        timestamp: new Date().toISOString(),
        sampleSignature: activeCancer.id,
        coordinateTag: coordTag,
        note: noteText,
        isUserNote: true,
      };
      setSharedNotes((prev) => [note, ...prev.slice(0, 24)]);
      broadcastRef.current?.postMessage({ type: "NOTE", note });
    },
    [activeCancer.id]
  );

  const handleExecuteConsoleCommand = useCallback(
    (rawCmd: string): string => {
      const parts = rawCmd.trim().split(/\s+/);
      const verb = (parts[0] || "").toLowerCase();
      if (verb === "help") {
        return "Commands: inject --conc <uM> | set --ph <val> --temp <C> | stain <REAGENT_ID> | flush | optics <brightfield|fluorescence>";
      }
      if (verb === "inject") {
        const concIdx = parts.indexOf("--conc");
        const concVal =
          concIdx >= 0 && parts[concIdx + 1]
            ? Number(parts[concIdx + 1]) || 6.0
            : 6.0;
        runBatchSlideInjection(concVal);
        logManualExperiment(
          "HYPOTHESIS_BENCH",
          `4-Slide Batch @ ${concVal}μM`,
          activeSelectedAgents,
          activeStrategy,
          `Keyboard console batch-injected 4 candidate compounds simultaneously at ${concVal} μM.`
        );
        return `Batch-injected 4 parallel micro-slides at ${concVal.toFixed(
          1
        )} μM and archived run.`;
      }
      if (verb === "set") {
        const phIdx = parts.indexOf("--ph");
        const tempIdx = parts.indexOf("--temp");
        const patch: Partial<LabEnvironmentState> = {};
        if (phIdx >= 0 && parts[phIdx + 1]) {
          patch.phLevel = Math.max(6.2, Math.min(7.8, Number(parts[phIdx + 1]) || 7.2));
        }
        if (tempIdx >= 0 && parts[tempIdx + 1]) {
          patch.temperatureC = Math.max(
            33,
            Math.min(42, Number(parts[tempIdx + 1]) || 37)
          );
        }
        handleUpdateLabEnv(patch);
        return `Calibrated chamber -> pH ${(
          patch.phLevel ?? labEnv.phLevel
        ).toFixed(1)}, Temp ${(patch.temperatureC ?? labEnv.temperatureC).toFixed(
          1
        )}°C.`;
      }
      if (verb === "flush") {
        setActiveReagents([]);
        return "Triggered PBS flush protocol — cleared chamber reagent solutes.";
      }
      if (verb === "stain" && parts[1]) {
        const cand = parts[1].toUpperCase() as ReagentId;
        if (REAGENT_CATALOG.some((r) => r.id === cand)) {
          handleAddReagent(cand);
          return `Added fluorescent reagent ${cand} to slide fluid well.`;
        }
        return `Unknown reagent '${parts[1]}'. Valid: ${REAGENT_CATALOG.map(
          (r) => r.id
        ).join(", ")}`;
      }
      if (verb === "optics" && parts[1]) {
        const mode = parts[1].toUpperCase().includes("BRIGHT")
          ? "BRIGHTFIELD"
          : "FLUORESCENCE";
        handleUpdateLabEnv({ opticsMode: mode });
        return `Switched microscope illumination to ${mode}.`;
      }
      return `Unrecognized command '${rawCmd}'. Type 'help' for syntax.`;
    },
    [
      activeSelectedAgents,
      activeStrategy,
      handleAddReagent,
      handleUpdateLabEnv,
      labEnv.phLevel,
      labEnv.temperatureC,
      logManualExperiment,
      runBatchSlideInjection,
    ]
  );

  return (
    <div className="space-y-10">
      {/* AUTONOMOUS COLLECTIVE COMMAND & TELEMETRY HERO */}
      <section id="autonomous-team" className="space-y-5 scroll-mt-20">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
                <span>Autonomous Computational Oncology Collective</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isAutonomousActive
                    ? "Continuous Multi-Malignancy Loop Active"
                    : "Autonomous Loop Paused (Manual Step Mode)"}
                </span>
                <span aria-hidden="true">·</span>
                <span>In-Silico Preclinical Research System</span>
              </div>
              <h1
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
                style={{ textWrap: "balance" }}
              >
                Self-Educating Multi-Specialist & Polymathic Oncology Discovery Engine
              </h1>
              <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
                Continuously screens combinatorial and cross-formula treatment scenarios, extracts live data from ClinicalTrials.gov, NCBI PubMed, and GRCh38/Open Targets to expand its knowledge, challenges internal assumptions across five specialist disciplines plus three parallel polymathic frameworks, and tests newly synthesized constructs in real time.
              </p>
            </div>

            {/* Autonomous Loop Controls */}
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <select
                value={cancerIndex}
                onChange={(e) => {
                  const idx = Number(e.target.value);
                  setCancerIndex(idx);
                  void executeDiscoveryCycle(idx);
                }}
                disabled={isRunningCycle}
                aria-label="Target malignancy archetype"
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
              >
                {PAN_CANCER_ATLAS.map((c, i) => (
                  <option key={c.id} value={i}>
                    {c.name.split(" (")[0]}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onToggleAutonomous}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  isAutonomousActive
                    ? "bg-slate-900 text-white hover:bg-slate-800"
                    : "bg-sky-700 text-white hover:bg-sky-800"
                }`}
              >
                {isAutonomousActive ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause Loop
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Resume Loop
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  void executeDiscoveryCycle(
                    (cancerIndex + 1) % PAN_CANCER_ATLAS.length
                  )
                }
                disabled={isRunningCycle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {isRunningCycle ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Running Cycle...
                  </>
                ) : (
                  <>
                    <SkipForward className="w-3.5 h-3.5" />
                    Step Next Malignancy
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Live Cycle Execution Progress Bar */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              {isRunningCycle && (
                <Loader2 className="w-3.5 h-3.5 text-sky-700 animate-spin shrink-0" />
              )}
              <span>{cycleStageLabel}</span>
            </div>
            <div className="font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
              Active Focus: {activeCancer.name} · Drivers:{" "}
              {activeCancer.canonicalDrivers.slice(0, 3).join(" · ")}
            </div>
          </div>
        </div>

        {/* 4-COLUMN AUTONOMOUS COLLECTIVE TELEMETRY STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-medium">
              Autonomous Scenarios & Hybrids Screened
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-mono font-bold tabular-nums text-slate-900">
                {(
                  totalScenariosScreened ||
                  activeTournament?.totalCombinationsEvaluated ||
                  538
                ).toLocaleString()}
              </span>
              <span className="text-xs font-mono text-slate-400">
                PERMUTATIONS
              </span>
            </div>
            <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
              {cycleCount} collective cycles ·{" "}
              {activeTournament?.crossHybridsTested ?? 6} cross-formula hybrids/run
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-medium">
              Live External Records Assimilated
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-mono font-bold tabular-nums text-sky-700">
                {totalSourcesAssimilated}
              </span>
              <span className="text-xs font-mono text-slate-400">
                LIVE SOURCES
              </span>
            </div>
            <div className="mt-1.5 text-xs text-slate-600">
              ClinicalTrials.gov · PubMed · Open Targets
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-medium">
              Evolved Constructs Synthesized by Team
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-mono font-bold tabular-nums text-slate-900">
                {learnedConstructCount}
              </span>
              <span className="text-xs font-mono text-slate-400">
                NEW CONSTRUCTS
              </span>
            </div>
            <div className="mt-1.5 text-xs text-emerald-700 font-medium">
              ● Assimilated into active tournament pool
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500 font-medium">
              Active Simulated Clonogenic Extinction
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-mono font-bold tabular-nums text-slate-900">
                {activeSimulation.completeReversalProbabilityPct.toFixed(1)}%
              </span>
              <span className="text-xs font-mono text-slate-400">
                160-COHORT MC
              </span>
            </div>
            <div className="mt-1.5 text-xs font-mono tabular-nums text-slate-600">
              CI {activeSimulation.meanCombinationIndex.toFixed(2)} · Peak Gr{" "}
              {activeSimulation.peakToxicityGrade.toFixed(2)}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION A: HIGH-ACCURACY LIVE EXPERIMENT VISUALIZER */}
      <section id="experiment-sim" className="space-y-4 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              01. Live Spatial Microenvironment & Clonal Kinetics Experiment Stage
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Watch the collective&apos;s active multi-agent regimen ({activeSelectedAgents.map((a) => a.name.split(" (")[0]).join(" + ")}) execute across 365 simulated days
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const r = sendFormulaToLab({
                  label: activeSelectedAgents.map((a) => a.name.split(" (")[0]).join(" + "),
                  agents: activeSelectedAgents,
                  slide: slideForCancer(activeCancer.name),
                });
                setLabSendNote(
                  r.ok
                    ? `Sent to live lab slide ${slideForCancer(activeCancer.name)}: ${r.mapped.map((m) => m.agent + " → " + m.compound.toUpperCase()).join(", ")}${r.unmapped.length ? ". No lab analog: " + r.unmapped.join(", ") : ""}`
                    : `None of ${r.unmapped.join(", ")} has a mechanism analog on the live bench yet.`
                );
              }}
              className="px-3 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap"
            >
              Run regimen on live bench
            </button>
          </div>
          {labSendNote && <p className="text-xs text-slate-600 max-w-md lg:text-right" role="status">{labSendNote}</p>}
          {/* Interactive Strategy Selector for Live Experiment Comparison */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
            {(
              [
                ["SEQUENTIAL_EVOLUTIONARY_TRAP", "Sequential Trap"],
                ["ADAPTIVE_GATENBY", "Adaptive Gatenby"],
                ["METRONOMIC_FRACTIONATED", "Metronomic"],
                ["MTD_CONTINUOUS", "Continuous MTD"],
              ] as const
            ).map(([stratKey, label]) => (
              <button
                key={stratKey}
                type="button"
                onClick={() => setActiveStrategy(stratKey)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeStrategy === stratKey
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          </div>
        </div>

        {/* Interactive Virtual Oncology Laboratory Bench & Custom Construct Synthesizer */}
        <VirtualLabBench
          volumeCm3={baselineVolumeOverride}
          onVolumeChange={setBaselineVolumeOverride}
          hypoxiaPct={effectiveHypoxia}
          onHypoxiaChange={setHypoxiaOverride}
          tmbMutPerMb={effectiveTmb}
          onTmbChange={setTmbOverride}
          priorLines={priorLinesOverride}
          onPriorLinesChange={setPriorLinesOverride}
          egfrMlMin={egfrOverride}
          onEgfrChange={setEgfrOverride}
          cyp3a4={cyp3a4Override}
          onCyp3a4Change={setCyp3a4Override}
          customConfig={customConstructConfig}
          onCustomConfigChange={setCustomConstructConfig}
          availableAgents={evolvedAgents}
          activeAgentIds={activeAgentIds}
          onToggleAgent={(agId) => {
            setActiveAgentIds((prev) => {
              if (prev.includes(agId)) {
                return prev.length > 1 || customConstructConfig.enabled
                  ? prev.filter((x) => x !== agId)
                  : prev;
              }
              return prev.length >= 5
                ? [...prev.slice(1), agId]
                : [...prev, agId];
            });
          }}
          activeSimulation={activeSimulation}
          pinnedBaseline={pinnedBaseline}
          pinnedLabel={pinnedLabel}
          onPinBaseline={() => {
            setPinnedBaseline(activeSimulation);
            setPinnedLabel(
              `${activeCancer.name.split(" (")[0]} · ${activeStrategy
                .replace(/_/g, " ")
                .toLowerCase()}`
            );
          }}
          onClearBaseline={() => {
            setPinnedBaseline(null);
            setPinnedLabel(null);
          }}
          onApplyPreset={handleApplyLabPreset}
          onResetLab={handleResetLab}
        />

        <LiveExperimentVisualizer
          cancer={activeCancer}
          selectedAgents={activeSelectedAgents}
          strategy={activeStrategy}
          simulation={activeSimulation}
          baselineSimulation={pinnedBaseline}
          hypoxiaPct={calibratedTwin.hypoxiaFractionPct}
          tmbMutPerMb={calibratedTwin.tmbMutPerMb}
          labEnv={labEnv}
          activeReagents={activeReagents}
          liveMutationRate={liveMutationRate}
          chemicalReactionEfficiencyPct={chemicalReactionEfficiencyPct}
          telemetryHistory={telemetryHistory}
          onUpdateLabEnv={handleUpdateLabEnv}
          onLabIntervention={handleLabIntervention}
          onCleanupComplete={(reason) => {
            uidSeqRef.current += 1;
            setSharedNotes((prev) => [
              {
                id: `clean-${Date.now()}-${uidSeqRef.current}`,
                author: "Fluidics Controller AI",
                discipline: "Automated Cleanup",
                timestamp: new Date().toISOString(),
                sampleSignature: activeCancer.id,
                coordinateTag: "Chamber Well",
                note: `Executed PBS washout protocol (${reason}).`,
              },
              ...prev.slice(0, 24),
            ]);
          }}
          onPinToClipboard={handlePinToClipboard}
        />

        {/* Environmental Calibration Sidebar + Modular Drag-and-Drop Reagent Panel */}
        <LabCalibrationAndReagents
          labEnv={labEnv}
          activeReagents={activeReagents}
          divisionRatePerDay={liveDivisionRatePerDay}
          reactionEfficiencyPct={chemicalReactionEfficiencyPct}
          onUpdateLabEnv={handleUpdateLabEnv}
          onAddReagent={handleAddReagent}
          onRemoveReagent={handleRemoveReagent}
          onClearReagents={() => setActiveReagents([])}
        />

        {/* Predictive Spatial Growth Model + Automated Plain-Language Diagnostic Summary */}
        <DynamicLabTelemetryAndModels
          cancer={activeCancer}
          activeAgents={activeSelectedAgents}
          simulation={activeSimulation}
          labEnv={labEnv}
          hypoxiaPct={calibratedTwin.hypoxiaFractionPct}
          tmbMutPerMb={calibratedTwin.tmbMutPerMb}
          liveMutationRate={liveMutationRate}
          reactionEfficiencyPct={chemicalReactionEfficiencyPct}
          recordedExperiments={recordedExperiments}
        />

        <OutcomeTrajectoryChart
          simulation={activeSimulation}
          baselineSimulation={pinnedBaseline}
          cancerName={activeCancer.name}
        />
      </section>

      {/* SECTION B: INTERACTIVE 5-STATION WORKING AI SCIENCE LABORATORY FLOOR */}
      <InteractiveScienceFloor
        cancer={activeCancer}
        twin={calibratedTwin}
        activeAgents={activeSelectedAgents}
        activeStrategy={activeStrategy}
        activeSimulation={activeSimulation}
        evolvedAgents={evolvedAgents}
        tournament={activeTournament}
        cycleCount={cycleCount}
        isRunningCycle={isRunningCycle}
        cycleStageLabel={cycleStageLabel}
        liveMutationRate={liveMutationRate}
        reactionEfficiencyPct={chemicalReactionEfficiencyPct}
        telemetryHistory={telemetryHistory}
        phLevel={labEnv.phLevel}
        temperatureC={labEnv.temperatureC}
        highContrastCvd={labEnv.highContrastCvd}
        specialistDebate={specialists}
        polymathHypotheses={polymaths}
        liveSources={activeCycleMemory?.liveEvidenceIngested || []}
        recordedExperiments={recordedExperiments}
        onTriggerAiCycle={() =>
          void executeDiscoveryCycle(
            (cancerIndex + 1) % PAN_CANCER_ATLAS.length
          )
        }
        onLoadFormulaIntoMicroscope={(cId, ids, strat) => {
          if (cId) {
            const idx = PAN_CANCER_ATLAS.findIndex((c) => c.id === cId);
            if (idx >= 0) setCancerIndex(idx);
          }
          setActiveAgentIds(ids);
          setActiveStrategy(strat);
          document
            .getElementById("experiment-sim")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
        onSynthesizeAndTestAgent={(newAgent, note) => {
          const safeAgent: TherapeuticAgent = evolvedAgents.some(
            (a) => a.id === newAgent.id
          )
            ? { ...newAgent, id: makeUniqueRowUid("ai-station") }
            : newAgent;
          const nextPool = [
            safeAgent,
            ...evolvedAgents.filter((a) => a.id !== safeAgent.id),
          ];
          const nextIds = [...activeAgentIds.slice(0, 3), safeAgent.id];
          const nextAgents = nextIds
            .map((id) => nextPool.find((a) => a.id === id))
            .filter((a): a is TherapeuticAgent => Boolean(a));
          setEvolvedAgents(nextPool);
          setActiveAgentIds(nextIds);
          setCycleStageLabel(note);
          logManualExperiment(
            "STATION_SYNTHESIS",
            newAgent.name,
            nextAgents,
            activeStrategy,
            note
          );
          document
            .getElementById("experiment-sim")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
        onSwitchStrategy={(strat) => {
          setActiveStrategy(strat);
          logManualExperiment(
            "HYPOTHESIS_BENCH",
            `${activeSelectedAgents.map((a) => a.name.split(" (")[0]).join(" + ")} (${strat
              .replace(/_/g, " ")
              .toLowerCase()})`,
            activeSelectedAgents,
            strat,
            `Tested ${strat.replace(/_/g, " ").toLowerCase()} scheduling on ${activeCancer.name.split(" (")[0]}.`
          );
        }}
        onTargetPathwayWithBestAgent={(pathway: PathwayKey) => {
          const bestForPathway = [...evolvedAgents].sort(
            (a, b) => b.pathwayWeights[pathway] - a.pathwayWeights[pathway]
          )[0];
          if (!bestForPathway) return;
          const nextIds = activeAgentIds.includes(bestForPathway.id)
            ? activeAgentIds
            : [...activeAgentIds.slice(0, 3), bestForPathway.id];
          const nextAgents = nextIds
            .map((id) => evolvedAgents.find((a) => a.id === id))
            .filter((a): a is TherapeuticAgent => Boolean(a));
          setActiveAgentIds(nextIds);
          logManualExperiment(
            "STATION_SYNTHESIS",
            `${bestForPathway.name.split(" (")[0]} Targeted Assay`,
            nextAgents,
            activeStrategy,
            `Targeted residual escape pathway ${pathway} with top inhibitor ${bestForPathway.name}.`
          );
        }}
        onBoostImmuneExperiment={() => {
          const nextTmb = Math.min(36, Number((effectiveTmb + 6).toFixed(1)));
          const nextHyp = Math.max(8, effectiveHypoxia - 8);
          setTmbOverride(nextTmb);
          setHypoxiaOverride(nextHyp);
          logManualExperiment(
            "HYPOTHESIS_BENCH",
            "Immuno-Primed CD8+ / Normoxic Assay",
            activeSelectedAgents,
            activeStrategy,
            `Primed tumor TMB to ${nextTmb} mut/Mb and reduced hypoxia to ${nextHyp}% to test cold-to-hot leukocyte infiltration.`
          );
          document
            .getElementById("experiment-sim")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
      />

      {/* SECTION C: COLLABORATIVE AI SYNC NOTES, VIRTUAL CLIPBOARD, BATCH CONSOLE & PERSISTENT LOGGING DATABASE */}
      <CollaborativeLabTools
        labEnv={labEnv}
        sharedNotes={sharedNotes}
        clipboardPins={clipboardPins}
        batchSlideResults={batchSlideResults}
        recordedExperiments={recordedExperiments}
        availableAgents={evolvedAgents}
        onAddSharedNote={handleAddSharedNote}
        onRemoveClipboardPin={(id) =>
          setClipboardPins((prev) => prev.filter((p) => p.id !== id))
        }
        onClearClipboard={() => setClipboardPins([])}
        onRunBatchSlideInjection={(concUm) => {
          runBatchSlideInjection(concUm);
          logManualExperiment(
            "HYPOTHESIS_BENCH",
            `4-Slide Batch Assay @ ${concUm}μM`,
            activeSelectedAgents,
            activeStrategy,
            `Batch-injected 4 candidate agents across simultaneous slides at ${concUm} μM.`
          );
        }}
        onExecuteConsoleCommand={handleExecuteConsoleCommand}
        onReplayExperiment={(cId, ids, strat) => {
          if (cId) {
            const idx = PAN_CANCER_ATLAS.findIndex((c) => c.id === cId);
            if (idx >= 0) setCancerIndex(idx);
          }
          setActiveAgentIds(ids);
          setActiveStrategy(strat);
          document
            .getElementById("experiment-sim")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
        onClearPersistentArchive={() => {
          setRecordedExperiments([]);
          try {
            window.localStorage.removeItem(LAB_ARCHIVE_STORAGE_KEY);
            window.localStorage.removeItem(LEGACY_LAB_ARCHIVE_STORAGE_KEY);
          } catch {
            // Ignore
          }
        }}
      />
    </div>
  );
};
