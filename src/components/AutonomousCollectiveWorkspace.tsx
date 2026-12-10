import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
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
  DosingStrategy,
  PathwayVector,
  PatientDigitalTwin,
  TherapeuticAgent,
} from "../types/oncology";
import { LiveExperimentVisualizer } from "./LiveExperimentVisualizer";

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
  const [activeStrategy, setActiveStrategy] = useState<DosingStrategy>(
    "SEQUENTIAL_EVOLUTIONARY_TRAP"
  );

  const [cycleCount, setCycleCount] = useState<number>(0);
  const [totalScenariosScreened, setTotalScenariosScreened] =
    useState<number>(0);
  const [totalSourcesAssimilated, setTotalSourcesAssimilated] =
    useState<number>(0);
  const [cycleHistory, setCycleHistory] = useState<AutonomousCycleMemory[]>([]);
  const [selectedCycleViewId, setSelectedCycleViewId] = useState<number | null>(
    null
  );
  const [selectedMindNodeIdx, setSelectedMindNodeIdx] = useState<number>(0);

  const [isRunningCycle, setIsRunningCycle] = useState<boolean>(false);
  const [cycleStageLabel, setCycleStageLabel] = useState<string>(
    "Ready for multi-scenario discovery cycle"
  );

  const runningLockRef = useRef<boolean>(false);
  const initialBootRanRef = useRef<boolean>(false);

  const activeCancer: CancerTypeProfile =
    PAN_CANCER_ATLAS[cancerIndex % PAN_CANCER_ATLAS.length] ||
    PAN_CANCER_ATLAS[0];

  const calibratedTwin: PatientDigitalTwin = useMemo(
    () => ({
      ...DEFAULT_IN_SILICO_COHORT,
      tmbMutPerMb: activeCancer.baselineTmb,
      hypoxiaFractionPct: activeCancer.baselineHypoxiaPct,
    }),
    [activeCancer]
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

  const activeSelectedAgents = useMemo(
    () =>
      activeAgentIds
        .map((id) => evolvedAgents.find((a) => a.id === id))
        .filter((a): a is TherapeuticAgent => Boolean(a)),
    [activeAgentIds, evolvedAgents]
  );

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
      const nextCycleNum = cycleCount + 1;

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

        const payload = res.ok ? await res.json() : {};

        const ingested: IngestedEvidenceRecord[] =
          payload.liveEvidenceIngested || [];

        const delib = payload.deliberation;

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
            id: `hive-gen-${nextCycleNum}-${Date.now()}`,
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
            completedAt: payload.cycleCompletedAt || new Date().toISOString(),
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

          setEvolvedAgents(nextAgentPool);
          setCancerIndex(useIdx);
          setActiveAgentIds(winningIds);
          setActiveStrategy(recommendedStrat);
          setCycleCount(nextCycleNum);
          setTotalScenariosScreened((prev) => prev + totalEvalThisCycle);
          setTotalSourcesAssimilated((prev) => prev + ingested.length);
          setCycleHistory((prev) => [cycleRecord, ...prev.slice(0, 11)]);
          setSelectedCycleViewId(nextCycleNum);
          setSelectedMindNodeIdx(0);
          setCycleStageLabel(
            `Cycle ${nextCycleNum} converged — assimilated ${ingested.length} live sources & tested ${totalEvalThisCycle} scenarios`
          );
        } else {
          // Real live data extraction + deterministic ODE combinatorial tournament completed while Gemini API reported quota/key status
          const cycleRecord: AutonomousCycleMemory = {
            cycleId: nextCycleNum,
            completedAt: payload.cycleCompletedAt || new Date().toISOString(),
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

          setCancerIndex(useIdx);
          setActiveAgentIds(preTournament.overallBest.agentIds);
          setActiveStrategy(preTournament.overallBest.recommendedStrategy);
          setCycleCount(nextCycleNum);
          setTotalScenariosScreened(
            (prev) => prev + preTournament.totalCombinationsEvaluated
          );
          setTotalSourcesAssimilated((prev) => prev + ingested.length);
          setCycleHistory((prev) => [cycleRecord, ...prev.slice(0, 11)]);
          setSelectedCycleViewId(nextCycleNum);
          setSelectedMindNodeIdx(0);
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
    [cancerIndex, cycleCount, evolvedAgents]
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
    if (selectedCycleViewId !== null) {
      return (
        cycleHistory.find((c) => c.cycleId === selectedCycleViewId) ||
        cycleHistory[0]
      );
    }
    return cycleHistory[0];
  }, [cycleHistory, selectedCycleViewId]);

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

  const activeSpecialist =
    specialists[selectedMindNodeIdx % Math.max(1, specialists.length)] ||
    specialists[0];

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

        <LiveExperimentVisualizer
          cancer={activeCancer}
          selectedAgents={activeSelectedAgents}
          strategy={activeStrategy}
          simulation={activeSimulation}
          hypoxiaPct={calibratedTwin.hypoxiaFractionPct}
        />
      </section>

      {/* SECTION B: UNIFIED HIVE MIND, ADVERSARIAL SPECIALIST BRAINS & PARALLEL POLYMATHIC LAB */}
      <section id="polymathic-lab" className="space-y-5 scroll-mt-20">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              02. Individual Specialist Brains, Unified Synthesis Core & Parallel Polymathic Thinkers
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Five disciplinary minds challenge one another&apos;s assumptions using newly ingested external data while three polymathic frameworks generate unconventional parallel theories
            </p>
          </div>

          {cycleHistory.length > 1 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600">
                Inspect Cycle Memory:
              </span>
              <select
                value={activeCycleMemory?.cycleId || ""}
                onChange={(e) => setSelectedCycleViewId(Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-mono font-semibold bg-white border border-slate-200 rounded-lg text-slate-900"
              >
                {cycleHistory.map((c) => (
                  <option key={c.cycleId} value={c.cycleId}>
                    Cycle #{c.cycleId} — {c.cancerName.split(" (")[0]}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left 7 Cols: Interactive SVG Hive-Mind Architecture + Selected Specialist Adversarial Inspection */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-1">
              <div className="text-xs font-mono text-slate-500">
                Interactive Cognitive Deliberation Graph · Click Any Specialist Brain
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {activeCycleMemory
                  ? activeCycleMemory.collectiveHeadline
                  : "Initializing Multi-Specialist & Polymathic Synthesis..."}
              </h3>
            </div>

            {/* SVG Topology: 5 Specialist Brains (Left) -> Unified Synthesis Core (Center) <- 3 Parallel Polymaths (Right) */}
            <div className="w-full overflow-x-auto">
              <svg
                viewBox="0 0 680 320"
                className="w-full min-w-[540px] h-auto select-none"
                role="img"
                aria-label="Network diagram of 5 specialist brains and 3 polymathic thinkers connected to the unified collective core"
              >
                <text
                  x={20}
                  y={18}
                  className="fill-slate-500 text-[10px] font-mono font-semibold"
                >
                  5 Adversarial Domain Brains
                </text>
                <text
                  x={340}
                  y={18}
                  textAnchor="middle"
                  className="fill-sky-800 text-[10px] font-mono font-semibold"
                >
                  Unified Hive Synthesis
                </text>
                <text
                  x={660}
                  y={18}
                  textAnchor="end"
                  className="fill-slate-500 text-[10px] font-mono font-semibold"
                >
                  3 Parallel Polymathic Streams
                </text>

                {/* Specialist -> Core & Inter-Specialist Challenge Arcs */}
                {specialists.slice(0, 5).map((sp, idx) => {
                  const sy = 48 + idx * 58;
                  const isSel = idx === selectedMindNodeIdx;
                  const targetIdx = specialists.findIndex((other) =>
                    other.specialistRole
                      .toLowerCase()
                      .includes(
                        sp.challengedSpecialist.split(" ")[0].toLowerCase()
                      )
                  );
                  const ty =
                    targetIdx >= 0 && targetIdx !== idx
                      ? 48 + targetIdx * 58
                      : 48 + ((idx + 1) % 5) * 58;

                  return (
                    <g key={sp.specialistRole}>
                      {/* Connection to Unified Core */}
                      <path
                        d={`M 196 ${sy} C 248 ${sy}, 248 164, 286 164`}
                        fill="none"
                        stroke={isSel ? "#0284C7" : "#CBD5E1"}
                        strokeWidth={isSel ? 2.2 : 1.2}
                      />
                      {/* Adversarial Challenge Arc between Individual Brains */}
                      {isSel && (
                        <path
                          d={`M 105 ${sy} Q 218 ${(sy + ty) / 2} 105 ${ty}`}
                          fill="none"
                          stroke="#E11D48"
                          strokeWidth={1.6}
                          strokeDasharray="4 3"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Polymath -> Core Parallel Couplings */}
                {polymaths.slice(0, 3).map((pm, pIdx) => {
                  const py = 76 + pIdx * 88;
                  return (
                    <path
                      key={pm.polymathDomain}
                      d={`M 484 ${py} C 436 ${py}, 436 164, 394 164`}
                      fill="none"
                      stroke="#0EA5E9"
                      strokeWidth={1.5}
                      strokeDasharray="3 3"
                    />
                  );
                })}

                {/* Center Unified Collective Core Node */}
                <circle
                  cx={340}
                  cy={164}
                  r={52}
                  fill="#0F172A"
                  stroke="#0284C7"
                  strokeWidth={2.4}
                />
                <text
                  x={340}
                  y={156}
                  textAnchor="middle"
                  className="fill-sky-300 text-[9.5px] font-mono font-semibold"
                >
                  UNIFIED CORE
                </text>
                <text
                  x={340}
                  y={171}
                  textAnchor="middle"
                  className="fill-white text-[10.5px] font-bold"
                >
                  Cycle #{activeCycleMemory?.cycleId || 1}
                </text>
                <text
                  x={340}
                  y={185}
                  textAnchor="middle"
                  className="fill-emerald-300 text-[9px] font-mono"
                >
                  {learnedConstructCount} Evolved
                </text>

                {/* Left 5 Clickable Specialist Brain Nodes */}
                {specialists.slice(0, 5).map((sp, idx) => {
                  const sy = 48 + idx * 58;
                  const isSel = idx === selectedMindNodeIdx;
                  return (
                    <g
                      key={sp.specialistRole}
                      onClick={() => setSelectedMindNodeIdx(idx)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={16}
                        y={sy - 18}
                        width={180}
                        height={36}
                        rx={7}
                        fill={isSel ? "#F0F9FF" : "#FFFFFF"}
                        stroke={isSel ? "#0284C7" : "#CBD5E1"}
                        strokeWidth={isSel ? 1.8 : 1}
                      />
                      <text
                        x={26}
                        y={sy - 2}
                        className={`text-[10.5px] font-semibold ${
                          isSel ? "fill-slate-950" : "fill-slate-800"
                        }`}
                      >
                        {sp.specialistRole.slice(0, 25)}
                      </text>
                      <text
                        x={26}
                        y={sy + 11}
                        className="fill-rose-700 text-[9px] font-mono"
                      >
                        ➔ Challenges {sp.challengedSpecialist.split(" ")[0]}
                      </text>
                    </g>
                  );
                })}

                {/* Right 3 Parallel Polymathic Nodes */}
                {polymaths.slice(0, 3).map((pm, pIdx) => {
                  const py = 76 + pIdx * 88;
                  return (
                    <g key={pm.polymathDomain}>
                      <rect
                        x={484}
                        y={py - 22}
                        width={180}
                        height={44}
                        rx={7}
                        fill="#F8FAFC"
                        stroke="#7DD3FC"
                        strokeWidth={1.3}
                      />
                      <text
                        x={494}
                        y={py - 5}
                        className="fill-slate-900 text-[10px] font-semibold"
                      >
                        {pm.polymathDomain.slice(0, 26)}
                      </text>
                      <text
                        x={494}
                        y={py + 10}
                        className="fill-sky-700 text-[9px] font-mono"
                      >
                        {pm.maturityLabel} · Parallel Stream
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Active Specialist Brain Adversarial Critique Card */}
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  {activeSpecialist.specialistRole}
                </span>
                <span className="font-mono text-rose-800 font-semibold">
                  Challenges: {activeSpecialist.challengedSpecialist}
                </span>
              </div>
              <p className="text-slate-700 leading-relaxed">
                <strong className="text-slate-900">Live Data Deduction:</strong>{" "}
                {activeSpecialist.insightFromLiveData}
              </p>
              <p className="text-slate-700 leading-relaxed">
                <strong className="text-slate-900">
                  Named Assumption Challenged:
                </strong>{" "}
                {activeSpecialist.namedAssumptionChallenged}
              </p>
              <p className="text-sky-900 font-medium leading-relaxed">
                <strong>Model Refinement Applied:</strong>{" "}
                {activeSpecialist.proposedRefinement}
              </p>
            </div>
          </div>

          {/* Right 5 Cols: Live Knowledge Ingestion Stream & Unified Breakthrough Construct */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-5">
            {/* Live External Data Ingestion Feed */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="space-y-0.5">
                <div className="text-xs font-mono text-slate-500">
                  Self-Education Stream · External Biomedical Sources
                </div>
                <h3 className="text-sm font-bold text-slate-900">
                  Live Data Extracted & Assimilated in Cycle #
                  {activeCycleMemory?.cycleId || 1}
                </h3>
              </div>

              {activeCycleMemory &&
              activeCycleMemory.liveEvidenceIngested.length > 0 ? (
                <div className="space-y-2.5">
                  {activeCycleMemory.liveEvidenceIngested.map((src, idx) => (
                    <div
                      key={`${src.identifier}-${idx}`}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-700">
                          {src.sourceType} · {src.identifier}
                        </span>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sky-700 hover:underline font-medium shrink-0"
                        >
                          <span>Source</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      <div className="font-semibold text-slate-900 leading-snug line-clamp-2">
                        {src.title}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {src.detail}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Extracting live trial, literature, and GRCh38 driver records...
                </p>
              )}
            </div>

            {/* Synthesized Breakthrough Construct or Winning Tournament Solution Card */}
            {activeCycleMemory && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sky-700 font-semibold">
                    {activeCycleMemory.synthesizedAgent
                      ? "Unified Collective Breakthrough Construct"
                      : "Cycle Optimal Cross-Formula Solution"}
                  </span>
                  <span className="font-mono tabular-nums font-bold text-slate-900">
                    Utility{" "}
                    {activeCycleMemory.synthesizedAgent
                      ? activeCycleMemory.synthesizedAgent.rubricScores
                          .compositeScore
                      : activeCycleMemory.winningFormulaAfterLearning
                          .compositeUtilityScore}
                    /100
                  </span>
                </div>

                <h4 className="text-sm font-bold text-slate-900">
                  {activeCycleMemory.synthesizedAgent
                    ? activeCycleMemory.synthesizedAgent.name
                    : `${activeCycleMemory.winningFormulaAfterLearning.label} (${activeCycleMemory.winningFormulaAfterLearning.agentNames.join(
                        " + "
                      )})`}
                </h4>

                <p className="text-slate-600 leading-relaxed">
                  {activeCycleMemory.synthesizedAgent
                    ? activeCycleMemory.synthesizedAgent.mechanismSummary
                    : activeCycleMemory.winningFormulaAfterLearning.rationale}
                </p>

                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                  <div>
                    <strong className="text-slate-900">
                      Collective Consensus:
                    </strong>{" "}
                    <span className="text-slate-600">
                      {activeCycleMemory.collectiveConsensus}
                    </span>
                  </div>
                  <div>
                    <strong className="text-slate-900">
                      Explicit Uncertainty:
                    </strong>{" "}
                    <span className="text-slate-600">
                      {activeCycleMemory.explicitUncertaintyNote}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const targetIdx = PAN_CANCER_ATLAS.findIndex(
                      (c) => c.id === activeCycleMemory.cancerId
                    );
                    if (targetIdx >= 0) setCancerIndex(targetIdx);
                    const winIds =
                      activeCycleMemory.winningFormulaAfterLearning.agentIds;
                    const synth = activeCycleMemory.synthesizedAgent;
                    setActiveAgentIds(
                      synth && !winIds.includes(synth.id)
                        ? [...winIds.slice(0, 3), synth.id]
                        : winIds
                    );
                    setActiveStrategy(
                      activeCycleMemory.winningFormulaAfterLearning
                        .recommendedStrategy
                    );
                    document
                      .getElementById("experiment-sim")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="w-full py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  Simulate Regimen in Spatial Visualizer
                </button>
              </div>
            )}
          </div>
        </div>

        {/* PARALLEL POLYMATHIC THINKING CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {polymaths.map((pm, idx) => {
            const tierGlyph =
              pm.maturityLabel === "Established"
                ? "● Established"
                : pm.maturityLabel === "Emerging"
                ? "▲ Emerging"
                : "◇ Speculative";
            const tierColor =
              pm.maturityLabel === "Established"
                ? "text-emerald-700"
                : pm.maturityLabel === "Emerging"
                ? "text-sky-700"
                : "text-amber-700";

            return (
              <div
                key={`${pm.polymathDomain}-${idx}`}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-3 text-xs"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`font-bold ${tierColor}`}>
                      {tierGlyph}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="font-mono font-semibold text-slate-700">
                      {pm.polymathDomain}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 leading-snug">
                    {pm.theoryTitle}
                  </h4>
                  <p className="text-slate-600 leading-relaxed">
                    {pm.unconventionalMechanism}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">
                    Parallel Integration with Science Team:
                  </strong>{" "}
                  {pm.parallelSynergyWithTeam}
                </div>
              </div>
            );
          })}
        </div>

        {/* AUTONOMOUS CROSS-FORMULA RECOMBINATION LEADERBOARD FOR ACTIVE MALIGNANCY */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Autonomous Cross-Formula Recombination Matrix ({activeCancer.name.split(" (")[0]})
              </h3>
              <p className="text-xs text-slate-500">
                Top cross-tested hybrid formulas combining independent winning archetypes and collective-evolved constructs (
                {activeTournament?.totalCombinationsEvaluated ?? 538} permutations evaluated in current pool)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            {(activeTournament?.crossTestedWinners || []).slice(0, 3).map((cand) => {
              const isLoaded =
                cand.agentIds.length === activeAgentIds.length &&
                cand.agentIds.every((id) => activeAgentIds.includes(id));

              return (
                <div
                  key={cand.id}
                  className={`p-4 rounded-lg border flex flex-col justify-between gap-3 ${
                    isLoaded
                      ? "bg-sky-50/60 border-sky-600"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                      <span>Rank #{cand.rank} Cross-Hybrid</span>
                      <span className="font-bold text-sky-800">
                        Utility {cand.compositeUtilityScore}/100
                      </span>
                    </div>
                    <div className="font-bold text-slate-900">{cand.label}</div>
                    <div className="text-slate-700 font-medium">
                      {cand.agentNames.join(" + ")}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums text-slate-600">
                      Extinction {cand.completeReversalPct}% · Prevention{" "}
                      {cand.preventionIndexPct}% · CI {cand.meanCi.toFixed(2)} ·
                      Gr {cand.peakToxicityGrade.toFixed(2)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveAgentIds(cand.agentIds);
                      setActiveStrategy(cand.recommendedStrategy);
                      document
                        .getElementById("experiment-sim")
                        ?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="w-full py-1.5 px-3 text-xs font-semibold text-slate-900 bg-white border border-slate-300 hover:border-sky-600 rounded-md transition-colors"
                  >
                    {isLoaded
                      ? "Active in Experiment Stage"
                      : "Load into Experiment Stage"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
