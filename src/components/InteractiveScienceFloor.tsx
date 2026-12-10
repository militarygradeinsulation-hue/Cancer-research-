import React, { useMemo, useState } from "react";
import {
  Activity,
  Cpu,
  Download,
  ExternalLink,
  FlaskConical,
  GitBranch,
  Microscope,
  Play,
  ShieldCheck,
} from "lucide-react";
import { PATHWAY_NODES } from "../data/oncologyAtlas";
import { runOncologySimulation } from "../engine/tumorSimulator";
import {
  AutomatedTournamentSummary,
  CancerTypeProfile,
  DosingStrategy,
  PathwayKey,
  PathwayVector,
  PatientDigitalTwin,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";

export interface RecordedExperimentEntry {
  uid?: string;
  expId: string;
  recordedAt: string;
  origin: "AI_COLLECTIVE" | "STATION_SYNTHESIS" | "HYPOTHESIS_BENCH";
  cancerId: string;
  cancerName: string;
  formulaLabel: string;
  agentIds: string[];
  strategy: DosingStrategy;
  extinctionPct: number;
  medianPfsDays: number;
  meanCi: number;
  peakToxicityGrade: number;
  pathwayCoveragePct: number;
  keyFinding: string;
  sourceCitations: Array<{ label: string; url: string }>;
}

interface InteractiveScienceFloorProps {
  cancer: CancerTypeProfile;
  twin: PatientDigitalTwin;
  activeAgents: TherapeuticAgent[];
  activeStrategy: DosingStrategy;
  activeSimulation: SimulationSummary;
  evolvedAgents: TherapeuticAgent[];
  tournament: AutomatedTournamentSummary | null;
  cycleCount: number;
  isRunningCycle: boolean;
  cycleStageLabel: string;
  liveMutationRate: number;
  reactionEfficiencyPct: number;
  telemetryHistory: Array<{
    tick: number;
    mutationRate: number;
    reactionEfficiency: number;
  }>;
  phLevel: number;
  temperatureC: number;
  highContrastCvd: boolean;
  specialistDebate: Array<{
    specialistRole: string;
    insightFromLiveData: string;
    challengedSpecialist: string;
    namedAssumptionChallenged: string;
    proposedRefinement: string;
  }>;
  polymathHypotheses: Array<{
    polymathDomain: string;
    theoryTitle: string;
    maturityLabel: string;
    unconventionalMechanism: string;
    parallelSynergyWithTeam: string;
  }>;
  liveSources: Array<{
    sourceType: string;
    identifier: string;
    title: string;
    detail: string;
    url: string;
  }>;
  recordedExperiments: RecordedExperimentEntry[];
  onTriggerAiCycle: () => void;
  onLoadFormulaIntoMicroscope: (
    cancerId: string,
    agentIds: string[],
    strategy: DosingStrategy
  ) => void;
  onSynthesizeAndTestAgent: (agent: TherapeuticAgent, note: string) => void;
  onSwitchStrategy: (strat: DosingStrategy) => void;
  onTargetPathwayWithBestAgent: (pathway: PathwayKey) => void;
  onBoostImmuneExperiment: () => void;
}

type StationId = "SYNTHESIS" | "GENOMICS" | "EVOLUTION" | "IMMUNE" | "RECORDER";

const STATIONS: Array<{
  id: StationId;
  code: string;
  title: string;
  aiLead: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: "SYNTHESIS",
    code: "Station 01",
    title: "ADC & Drug Synthesis",
    aiLead: "Systems Pharmacology AI",
    icon: FlaskConical,
  },
  {
    id: "GENOMICS",
    code: "Station 02",
    title: "10-Hallmark Signal Circuit",
    aiLead: "Molecular Oncology AI",
    icon: GitBranch,
  },
  {
    id: "EVOLUTION",
    code: "Station 03",
    title: "Clonal Competition Assay",
    aiLead: "Evolutionary Dynamics AI",
    icon: Activity,
  },
  {
    id: "IMMUNE",
    code: "Station 04",
    title: "Leukocyte & Cytokine Bench",
    aiLead: "Tumor Immunology AI",
    icon: ShieldCheck,
  },
  {
    id: "RECORDER",
    code: "Station 05",
    title: "Polymath & Lab Notebook",
    aiLead: "Biostatistics + Polymath AI",
    icon: Cpu,
  },
];

export const InteractiveScienceFloor: React.FC<InteractiveScienceFloorProps> = ({
  cancer,
  twin,
  activeAgents,
  activeStrategy,
  activeSimulation,
  evolvedAgents,
  tournament,
  cycleCount,
  isRunningCycle,
  cycleStageLabel,
  liveMutationRate,
  reactionEfficiencyPct,
  telemetryHistory,
  phLevel,
  temperatureC,
  highContrastCvd,
  specialistDebate,
  polymathHypotheses,
  liveSources,
  recordedExperiments,
  onTriggerAiCycle,
  onLoadFormulaIntoMicroscope,
  onSynthesizeAndTestAgent,
  onSwitchStrategy,
  onTargetPathwayWithBestAgent,
  onBoostImmuneExperiment,
}) => {
  const [activeStation, setActiveStation] = useState<StationId>("SYNTHESIS");

  // Station 01 interactive wet-bench synthesis state
  const [benchDar, setBenchDar] = useState<number>(6);
  const [benchLinkerCleavable, setBenchLinkerCleavable] =
    useState<boolean>(true);
  const [benchBbbShuttle, setBenchBbbShuttle] = useState<boolean>(
    cancer.requiresBbbPenetration
  );
  const [benchPrimaryAxis, setBenchPrimaryAxis] =
    useState<PathwayKey>("rtkRas");
  const [benchSecondaryAxis, setBenchSecondaryAxis] = useState<PathwayKey>(
    "metabolismFerroptosis"
  );

  // Station 02 selected pathway node
  const [selectedPathwayKey, setSelectedPathwayKey] =
    useState<PathwayKey>("rtkRas");

  // Station 03 live head-to-head comparison across all 4 evolutionary dosing strategies
  const strategyComparison = useMemo(() => {
    const strats: Array<{ key: DosingStrategy; label: string }> = [
      { key: "SEQUENTIAL_EVOLUTIONARY_TRAP", label: "Sequential Trap" },
      { key: "ADAPTIVE_GATENBY", label: "Adaptive Gatenby" },
      { key: "METRONOMIC_FRACTIONATED", label: "Metronomic" },
      { key: "MTD_CONTINUOUS", label: "Continuous MTD" },
    ];
    return strats.map((s) => ({
      ...s,
      sim: runOncologySimulation(cancer, activeAgents, twin, s.key, {
        cohortSize: 40,
      }),
    }));
  }, [activeAgents, cancer, twin]);

  // Station 04 calculated cytokine/synapse metrics
  const immuneAssayMetrics = useMemo(() => {
    const lastPt =
      activeSimulation.trajectory[activeSimulation.trajectory.length - 1];
    const peakImm = Math.max(
      ...activeSimulation.trajectory.map((p) => p.immuneEffectorIndex)
    );
    const ifnGamma = Math.min(
      98,
      Math.round(
        peakImm * 0.72 +
          (1 - activeSimulation.postTreatmentPathways.immuneTme) * 28
      )
    );
    const damps = Math.min(
      96,
      Math.round(
        activeAgents.reduce((acc, a) => acc + a.immunogenicBoost, 0) * 95 +
          (100 - twin.hypoxiaFractionPct) * 0.25
      )
    );
    const exhaustionBrake = Math.min(
      92,
      Math.round(
        twin.hypoxiaFractionPct * 0.85 +
          activeSimulation.postTreatmentPathways.immuneTme * 35
      )
    );
    return {
      endImm: lastPt?.immuneEffectorIndex ?? 12,
      peakImm,
      ifnGamma,
      damps,
      exhaustionBrake,
    };
  }, [activeAgents, activeSimulation, twin.hypoxiaFractionPct]);

  // Station 01: Synthesize a live DAR-calibrated formula and push straight into ODE + 3D Microscope
  const handleRunStation01Synthesis = () => {
    const potencyGain = Math.min(0.28, benchDar * 0.032 + (benchLinkerCleavable ? 0.08 : 0.02));
    const dep = cancer.pathwayDependencies;
    const weights: PathwayVector = {
      rtkRas: Number((dep.rtkRas * 0.65).toFixed(2)),
      pi3kMtor: Number((dep.pi3kMtor * 0.6).toFixed(2)),
      ddrCellCycle: Number((dep.ddrCellCycle * 0.62).toFixed(2)),
      apoptosis: Number(Math.min(0.88, dep.apoptosis * 0.75 + 0.16).toFixed(2)),
      immuneTme: Number((dep.immuneTme * 0.65).toFixed(2)),
      angiogenesis: Number((dep.angiogenesis * 0.55).toFixed(2)),
      metabolismFerroptosis: Number((dep.metabolismFerroptosis * 0.65).toFixed(2)),
      epigenetics: Number((dep.epigenetics * 0.55).toFixed(2)),
      cscWntNotch: Number((dep.cscWntNotch * 0.6).toFixed(2)),
      nfkbInflammation: Number((dep.nfkbInflammation * 0.5).toFixed(2)),
    };
    weights[benchPrimaryAxis] = Number(
      Math.min(0.93, 0.66 + potencyGain).toFixed(2)
    );
    weights[benchSecondaryAxis] = Number(
      Math.min(0.89, 0.58 + potencyGain * 0.8).toFixed(2)
    );

    const synthId = `ai-station-dar${benchDar}-${Date.now()}`;
    const newAgent: TherapeuticAgent = {
      id: synthId,
      name: `OMX-DAR${benchDar} ${
        benchPrimaryAxis === "rtkRas" ? "Kinase" : benchPrimaryAxis.toUpperCase()
      }-${benchLinkerCleavable ? "Cleavable" : "Locked"} Construct`,
      category: "EXPLORATORY_HYPOTHETICAL",
      sourceOrFormula: `Station 01 Synthesized · DAR ${benchDar} · ${
        benchBbbShuttle ? "TfR1-BBB Shuttle" : "IgG1 Bystander"
      }`,
      evidenceLevel: "Exploratory Hypothesis",
      primaryTargets: [
        ...cancer.canonicalDrivers.slice(0, 2),
        benchPrimaryAxis,
        benchSecondaryAxis,
      ],
      mechanismSummary: `Station-01 synthesized DAR-${benchDar} ${
        benchLinkerCleavable ? "cathepsin-cleavable bystander" : "non-cleavable"
      } conjugate targeting ${benchPrimaryAxis} & ${benchSecondaryAxis}.`,
      referenceDoseMg: 115,
      doseUnit: "mg",
      dosingFrequency: "Q21D Adaptive Schedule",
      ec50MicroMolar: Number(Math.max(0.006, 0.08 - benchDar * 0.008).toFixed(3)),
      halfLifeHours: benchLinkerCleavable ? 44 : 68,
      oralBioavailabilityPct: 88,
      bbbPenetration: benchBbbShuttle ? 0.86 : 0.48,
      cyp3a4Sensitivity: 0.22,
      renalClearanceFraction: 0.18,
      toxicityLoad: Number(
        (0.07 + benchDar * 0.014 + (benchLinkerCleavable ? 0.02 : 0)).toFixed(2)
      ),
      primaryToxicityOrgan: "HEMATOLOGIC",
      immunogenicBoost: benchLinkerCleavable ? 0.26 : 0.15,
      pathwayWeights: weights,
      rubricScores: {
        targetEngagement: 90,
        selectivityIndex: Math.round(90 - benchDar * 2),
        bioavailability: benchBbbShuttle ? 88 : 74,
        resistanceBarrier: 86,
        clinicalPlausibility: 80,
        compositeScore: 87,
      },
      isCustom: true,
    };

    onSynthesizeAndTestAgent(
      newAgent,
      `Station 01 synthesized DAR-${benchDar} ${
        benchLinkerCleavable ? "cleavable" : "non-cleavable"
      } construct (${benchPrimaryAxis} + ${benchSecondaryAxis}) and loaded into 3D Microscope.`
    );
  };

  const handleExportLedgerJson = () => {
    const blob = new Blob([JSON.stringify(recordedExperiments, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oncomatrix-lab-ledger-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedPathwayMeta =
    PATHWAY_NODES.find((p) => p.key === selectedPathwayKey) || PATHWAY_NODES[0];

  return (
    <section id="polymathic-lab" className="space-y-5 scroll-mt-20">
      {/* Lab Floor Header + Active Autonomous Cycle Trigger */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            02. Active Multi-Station AI Science Laboratory & Research Recorder
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Five autonomous specialist stations synthesize constructs, perturb live tumor pathways, test clonal schedules in parallel, and log verified experimental outcomes
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-xs font-mono text-slate-500">
            Cycle #{cycleCount || 1} · {isRunningCycle ? "Executing Station Loop" : "Standby"}
          </span>
          <button
            type="button"
            onClick={onTriggerAiCycle}
            disabled={isRunningCycle}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            {isRunningCycle ? "AI Scientists Running..." : "Run AI Science Cycle"}
          </button>
        </div>
      </div>

      {/* Live Visual Station Selector Floor (Interactive Multi-Station Workstations) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {STATIONS.map((st, idx) => {
            const Icon = st.icon;
            const isSel = activeStation === st.id;
            const stepActive = isRunningCycle && (cycleCount + idx) % 5 === 0;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveStation(st.id)}
                className={`p-3 rounded-lg border text-left transition-colors flex flex-col justify-between gap-2 ${
                  isSel
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-900 border-slate-200 hover:border-sky-400"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-mono font-semibold ${
                      isSel ? "text-sky-300" : "text-slate-500"
                    }`}
                  >
                    {st.code}
                  </span>
                  <Icon
                    className={`w-4 h-4 ${
                      stepActive
                        ? "text-amber-400 animate-spin"
                        : isSel
                        ? "text-sky-300"
                        : "text-sky-700"
                    }`}
                  />
                </div>
                <div>
                  <div className="text-xs font-bold leading-snug">{st.title}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isSel ? "text-slate-300" : "text-slate-500"
                    }`}
                  >
                    {st.aiLead}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Live AI Scientist Status Ribbon + Adjacent Station SVG Telemetry (Mutation Rate & Reaction Efficiency) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-6 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-600">
            <span className="truncate">
              Station Live ({evolvedAgents.length} Agents): {cycleStageLabel}
            </span>
            <span>
              Logged:{" "}
              <strong className="text-slate-900 tabular-nums">
                {recordedExperiments.length}
              </strong>
            </span>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-2.5">
            <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">Station Mutation Rate</div>
                <div className="font-mono font-bold tabular-nums text-rose-700">
                  {liveMutationRate.toFixed(2)} mut/Mb·d
                </div>
              </div>
              <svg viewBox="0 0 90 28" className="w-20 h-7 shrink-0">
                <path
                  d={telemetryHistory
                    .map((pt, i) => {
                      const x =
                        (i / Math.max(1, telemetryHistory.length - 1)) * 90;
                      const y =
                        24 -
                        (Math.min(24, Math.max(0.2, pt.mutationRate)) / 24) *
                          20;
                      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(
                        1
                      )}`;
                    })
                    .join(" ")}
                  fill="none"
                  stroke={highContrastCvd ? "#D55E00" : "#E11D48"}
                  strokeWidth="1.8"
                />
              </svg>
            </div>

            <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">
                  Reaction Eff (pH {phLevel.toFixed(1)} / {temperatureC.toFixed(1)}°C)
                </div>
                <div className="font-mono font-bold tabular-nums text-sky-700">
                  {reactionEfficiencyPct.toFixed(1)}%
                </div>
              </div>
              <svg viewBox="0 0 90 28" className="w-20 h-7 shrink-0">
                <path
                  d={telemetryHistory
                    .map((pt, i) => {
                      const x =
                        (i / Math.max(1, telemetryHistory.length - 1)) * 90;
                      const y =
                        24 -
                        ((Math.min(100, Math.max(20, pt.reactionEfficiency)) -
                          20) /
                          80) *
                          20;
                      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(
                        1
                      )}`;
                    })
                    .join(" ")}
                  fill="none"
                  stroke={highContrastCvd ? "#0072B2" : "#0284C7"}
                  strokeWidth="1.8"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* STATION 01: WET-BENCH ADC & MOLECULAR SYNTHESIS WORKBENCH             */}
        {/* ===================================================================== */}
        {activeStation === "SYNTHESIS" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch pt-1">
            {/* Left 6 Cols: Live Animated Molecular Antibody-Linker-Payload Assembly Diagram */}
            <div className="lg:col-span-6 dk bg-[#070C15] border border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                <span>MOLECULAR STOICHIOMETRY BENCH</span>
                <span className="text-sky-400">
                  DAR {benchDar}.0 · {benchLinkerCleavable ? "Val-Cit Cleavable" : "Stable Thioether"}
                </span>
              </div>

              <svg viewBox="0 0 420 215" className="w-full h-auto">
                {/* Y-shaped IgG1 Monoclonal Antibody Backbone */}
                <path
                  d="M 210 185 L 210 118 M 210 118 L 148 56 M 210 118 L 272 56"
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.85}
                />
                <path
                  d="M 210 185 L 210 118 M 210 118 L 148 56 M 210 118 L 272 56"
                  fill="none"
                  stroke="#BAE6FD"
                  strokeWidth="3"
                  strokeLinecap="round"
                />

                {/* Animated Cytotoxic Payloads Conjugated at Hinge Cysteine Sites (count = benchDar) */}
                {Array.from({ length: benchDar }, (_, idx) => {
                  const leftSide = idx % 2 === 0;
                  const slot = Math.floor(idx / 2);
                  const anchorX = leftSide ? 176 - slot * 14 : 244 + slot * 14;
                  const anchorY = 86 - slot * 15;
                  const warheadX = leftSide ? anchorX - 42 : anchorX + 42;
                  const warheadY = anchorY - 8;
                  return (
                    <g key={idx}>
                      <line
                        x1={anchorX}
                        y1={anchorY}
                        x2={warheadX}
                        y2={warheadY}
                        stroke={benchLinkerCleavable ? "#FBBF24" : "#94A3B8"}
                        strokeWidth="2.5"
                        strokeDasharray={benchLinkerCleavable ? "4 2" : undefined}
                      />
                      <circle
                        cx={warheadX}
                        cy={warheadY}
                        r={8}
                        fill="#F43F5E"
                        stroke="#FDE047"
                        strokeWidth="1.5"
                      />
                      <text
                        x={warheadX}
                        y={warheadY + 3}
                        textAnchor="middle"
                        className="fill-white text-[8px] font-mono font-bold"
                      >
                        P{idx + 1}
                      </text>
                    </g>
                  );
                })}

                {/* BBB Shuttle Receptor Tag if enabled */}
                {benchBbbShuttle && (
                  <g>
                    <circle
                      cx={210}
                      cy={192}
                      r={11}
                      fill="#10B981"
                      stroke="#6EE7B7"
                      strokeWidth="1.5"
                    />
                    <text
                      x={230}
                      y={196}
                      className="fill-emerald-300 text-[10px] font-mono"
                    >
                      TfR1 BBB Shuttle Domain
                    </text>
                  </g>
                )}

                <text
                  x={16}
                  y={202}
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  Est. EC₅₀ {(0.08 - benchDar * 0.008).toFixed(3)} μM · Payload Load{" "}
                  {(0.07 + benchDar * 0.014).toFixed(2)}
                </text>
              </svg>
            </div>

            {/* Right 6 Cols: Interactive Wet-Bench Synthesis Controls */}
            <div className="lg:col-span-6 p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-4 text-xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Systems Pharmacology AI Synthesis Bench
                  </h3>
                  <span className="font-mono text-sky-700 font-semibold">
                    {cancer.name.split(" (")[0]}
                  </span>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between font-medium text-slate-700">
                    <span>Drug-to-Antibody Ratio (DAR Stoichiometry)</span>
                    <span className="font-mono font-bold tabular-nums text-sky-700">
                      DAR {benchDar}.0
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={2}
                    value={benchDar}
                    onChange={(e) => setBenchDar(Number(e.target.value))}
                    className="w-full accent-sky-700 cursor-pointer"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700">
                      Primary Hallmark Target
                    </span>
                    <select
                      value={benchPrimaryAxis}
                      onChange={(e) =>
                        setBenchPrimaryAxis(e.target.value as PathwayKey)
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-900"
                    >
                      {PATHWAY_NODES.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.shortLabel}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 block">
                    <span className="font-medium text-slate-700">
                      Secondary Synthetic-Lethal Target
                    </span>
                    <select
                      value={benchSecondaryAxis}
                      onChange={(e) =>
                        setBenchSecondaryAxis(e.target.value as PathwayKey)
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-slate-900"
                    >
                      {PATHWAY_NODES.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.shortLabel}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setBenchLinkerCleavable((v) => !v)}
                    className={`px-3 py-1.5 rounded-md border font-medium transition-colors ${
                      benchLinkerCleavable
                        ? "bg-amber-50 border-amber-300 text-amber-900"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    {benchLinkerCleavable
                      ? "Linker: Cleavable Bystander"
                      : "Linker: Non-Cleavable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBenchBbbShuttle((v) => !v)}
                    className={`px-3 py-1.5 rounded-md border font-medium transition-colors ${
                      benchBbbShuttle
                        ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                        : "bg-white border-slate-200 text-slate-700"
                    }`}
                  >
                    {benchBbbShuttle
                      ? "Shuttle: TfR1 BBB-Active"
                      : "Shuttle: Standard IgG1"}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {specialistDebate[0] && (
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-600">
                    <strong className="text-slate-900">
                      AI Assumption Challenge ({specialistDebate[0].challengedSpecialist}):
                    </strong>{" "}
                    {specialistDebate[0].namedAssumptionChallenged}
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleRunStation01Synthesis}
                  className="w-full py-2.5 px-4 bg-sky-700 hover:bg-sky-800 text-white font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2"
                >
                  <Microscope className="w-4 h-4" />
                  Synthesize & Test New Formula Against Cancer Cells
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* STATION 02: INTERACTIVE 10-HALLMARK SIGNALING CIRCUIT                 */}
        {/* ===================================================================== */}
        {activeStation === "GENOMICS" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch pt-1">
            <div className="lg:col-span-7 dk bg-[#070C15] border border-slate-800 rounded-xl p-4">
              <svg viewBox="0 0 600 320" className="w-full h-auto select-none">
                {/* Causal Signaling Edges */}
                {PATHWAY_NODES.map((node) =>
                  node.connections.map((targetKey) => {
                    const target = PATHWAY_NODES.find((n) => n.key === targetKey);
                    if (!target) return null;
                    const x1 = node.x * 5.6 + 20;
                    const y1 = node.y * 2.9 + 14;
                    const x2 = target.x * 5.6 + 20;
                    const y2 = target.y * 2.9 + 14;
                    const flux =
                      activeSimulation.postTreatmentPathways[node.key];
                    return (
                      <line
                        key={`${node.key}-${targetKey}`}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={flux > 0.35 ? "#F43F5E" : "#0EA5E9"}
                        strokeOpacity={0.3 + flux * 0.55}
                        strokeWidth={1.2 + flux * 2}
                      />
                    );
                  })
                )}

                {/* Clickable Hallmark Pathway Nodes */}
                {PATHWAY_NODES.map((node) => {
                  const nx = node.x * 5.6 + 20;
                  const ny = node.y * 2.9 + 14;
                  const baseDep = cancer.pathwayDependencies[node.key];
                  const residual =
                    activeSimulation.postTreatmentPathways[node.key];
                  const isSel = selectedPathwayKey === node.key;
                  const suppressed = residual < baseDep * 0.45;
                  return (
                    <g
                      key={node.key}
                      onClick={() => setSelectedPathwayKey(node.key)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={nx}
                        cy={ny}
                        r={12 + baseDep * 10}
                        fill={suppressed ? "#0369A1" : "#9F1239"}
                        fillOpacity={0.85}
                        stroke={isSel ? "#FDE047" : "#94A3B8"}
                        strokeWidth={isSel ? 2.6 : 1.2}
                      />
                      <text
                        x={nx}
                        y={ny + 3}
                        textAnchor="middle"
                        className="fill-white text-[9px] font-mono font-bold"
                      >
                        {Math.round(residual * 100)}%
                      </text>
                      <text
                        x={nx}
                        y={ny + 28}
                        textAnchor="middle"
                        className="fill-slate-300 text-[9.5px] font-medium"
                      >
                        {node.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="lg:col-span-5 p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-4 text-xs">
              <div className="space-y-2.5">
                <div className="text-[11px] font-mono text-sky-700 font-semibold">
                  ACTIVE NODE · {selectedPathwayMeta.hallmark}
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {selectedPathwayMeta.label}
                </h3>
                <div className="grid grid-cols-2 gap-2 font-mono">
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <div className="text-[10px] text-slate-500">
                      Baseline Tumor Flux
                    </div>
                    <div className="text-lg font-bold text-slate-900 tabular-nums">
                      {Math.round(
                        cancer.pathwayDependencies[selectedPathwayMeta.key] * 100
                      )}
                      %
                    </div>
                  </div>
                  <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                    <div className="text-[10px] text-slate-500">
                      Residual Escape Flux
                    </div>
                    <div className="text-lg font-bold text-rose-700 tabular-nums">
                      {Math.round(
                        activeSimulation.postTreatmentPathways[
                          selectedPathwayMeta.key
                        ] * 100
                      )}
                      %
                    </div>
                  </div>
                </div>
                <div className="text-slate-600">
                  <strong className="text-slate-900">Key Driver Genes:</strong>{" "}
                  <span className="font-mono">
                    {selectedPathwayMeta.keyGenes.join(" · ")}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onTargetPathwayWithBestAgent(selectedPathwayMeta.key)
                }
                className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg transition-colors"
              >
                Auto-Select Top Agent Blocking {selectedPathwayMeta.shortLabel}
              </button>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* STATION 03: LIVE 4-STRATEGY EVOLUTIONARY CLONAL COMPETITION BENCH     */}
        {/* ===================================================================== */}
        {activeStation === "EVOLUTION" && (
          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {strategyComparison.map(({ key, label, sim }) => {
                const isActive = key === activeStrategy;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSwitchStrategy(key)}
                    className={`p-4 rounded-xl border text-left transition-colors space-y-2 ${
                      isActive
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-slate-50 text-slate-900 border-slate-200 hover:border-sky-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{label}</span>
                      <span
                        className={`font-mono text-[11px] ${
                          isActive ? "text-sky-300" : "text-sky-700"
                        }`}
                      >
                        {isActive ? "ACTIVE" : "Click to Test"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
                      <div>
                        <div
                          className={`text-[10px] ${
                            isActive ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          Extinction %
                        </div>
                        <div className="text-base font-bold">
                          {sim.completeReversalProbabilityPct.toFixed(1)}%
                        </div>
                      </div>
                      <div>
                        <div
                          className={`text-[10px] ${
                            isActive ? "text-slate-400" : "text-slate-500"
                          }`}
                        >
                          Peak Toxicity
                        </div>
                        <div className="text-base font-bold">
                          Gr {sim.peakToxicityGrade.toFixed(2)}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`text-[11px] font-mono tabular-nums ${
                        isActive ? "text-slate-300" : "text-slate-600"
                      }`}
                    >
                      Median PFS: {sim.medianPfsDays}d · Vr End:{" "}
                      {sim.resistantCloneFractionEndPct.toFixed(1)}%
                    </div>
                  </button>
                );
              })}
            </div>

            {tournament && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                {tournament.crossTestedWinners.slice(0, 3).map((cand) => (
                  <div
                    key={cand.id}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex justify-between font-mono text-[11px] text-sky-700 font-semibold">
                        <span>Rank #{cand.rank} Hybrid</span>
                        <span>Utility {cand.compositeUtilityScore}/100</span>
                      </div>
                      <div className="font-bold text-slate-900 mt-1">
                        {cand.agentNames.join(" + ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onLoadFormulaIntoMicroscope(
                          cancer.id,
                          cand.agentIds,
                          cand.recommendedStrategy
                        )
                      }
                      className="w-full py-1.5 px-3 bg-white hover:bg-sky-50 border border-slate-300 text-slate-900 font-semibold rounded-md transition-colors"
                    >
                      Load Formula in 3D Microscope
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* STATION 04: LEUKOCYTE & CYTOKINE IMMUNO-ONCOLOGY BENCH                */}
        {/* ===================================================================== */}
        {activeStation === "IMMUNE" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch pt-1 text-xs">
            <div className="lg:col-span-7 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
              <h3 className="text-sm font-bold text-slate-900">
                Real-Time CD8+ T-Cell, Neutrophil & Cytokine Flux Readouts
              </h3>
              {[
                {
                  label: "Peak CD8+ / NK Effector Infiltration",
                  val: immuneAssayMetrics.peakImm,
                  color: "bg-emerald-600",
                },
                {
                  label: "IFN-γ & Perforin/Granzyme Synapse Signal",
                  val: immuneAssayMetrics.ifnGamma,
                  color: "bg-sky-600",
                },
                {
                  label: "Immunogenic Cell Death (DAMPs / cGAS-STING)",
                  val: immuneAssayMetrics.damps,
                  color: "bg-cyan-600",
                },
                {
                  label: "Hypoxic & PD-L1 Exhaustion Suppression Brake",
                  val: immuneAssayMetrics.exhaustionBrake,
                  color: "bg-amber-600",
                },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between font-medium text-slate-700">
                    <span>{bar.label}</span>
                    <span className="font-mono font-bold tabular-nums">
                      {bar.val.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${bar.color}`}
                      style={{ width: `${Math.min(100, bar.val)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-5 p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Cold-to-Hot Tumor Priming Intervention
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  Infuse neoantigen-primed leukocytes and evaluate whether elevated DAMPs + checkpoint blockade overcome hypoxic exclusion on the active 3D cancer spheroid.
                </p>
                <div className="font-mono text-slate-700">
                  Active TMB: <strong>{twin.tmbMutPerMb.toFixed(1)} mut/Mb</strong> · Hypoxia:{" "}
                  <strong>{twin.hypoxiaFractionPct}%</strong>
                </div>
              </div>
              <button
                type="button"
                onClick={onBoostImmuneExperiment}
                className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg transition-colors"
              >
                Trigger Immune Priming & Re-Simulate
              </button>
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* STATION 05: POLYMATH CROSS-DISCIPLINE & RECORDED LAB FINDINGS LEDGER  */}
        {/* ===================================================================== */}
        {activeStation === "RECORDER" && (
          <div className="space-y-4 pt-1 text-xs">
            {/* Live Polymath Cross-Discipline Checkers */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {polymathHypotheses.map((pm, idx) => (
                <div
                  key={`${pm.polymathDomain}-${idx}`}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="font-semibold text-sky-700">
                      {pm.polymathDomain}
                    </span>
                    <span className="text-amber-700 font-bold">
                      {pm.maturityLabel}
                    </span>
                  </div>
                  <div className="font-bold text-slate-900">{pm.theoryTitle}</div>
                  <p className="text-slate-600 leading-relaxed">
                    {pm.unconventionalMechanism}
                  </p>
                </div>
              ))}
            </div>

            {/* Automated Experimental Findings Lab Notebook */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Recorded Laboratory Research Ledger (Auto-Logged Experiments)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Every AI scientist cycle and interactive bench test records exact biophysical outcomes and external citations
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportLedgerJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:border-slate-500 rounded-lg font-semibold text-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Ledger JSON
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-mono text-slate-500">
                      <th className="py-2.5 px-3">Exp ID</th>
                      <th className="py-2.5 px-3">Malignancy & Formula</th>
                      <th className="py-2.5 px-3 text-right">Extinction</th>
                      <th className="py-2.5 px-3 text-right">CI</th>
                      <th className="py-2.5 px-3 text-right">CTCAE</th>
                      <th className="py-2.5 px-3">Evidence Links</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recordedExperiments.map((rec, rowIdx) => (
                      <tr
                        key={rec.uid || `${rec.expId}-${rec.recordedAt}-${rowIdx}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                          {rec.expId}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">
                            {rec.cancerName.split(" (")[0]} · {rec.formulaLabel}
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-1">
                            {rec.keyFinding}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-sky-700 whitespace-nowrap">
                          {rec.extinctionPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {rec.meanCi.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          Gr {rec.peakToxicityGrade.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-wrap gap-2">
                            {rec.sourceCitations.slice(0, 2).map((src, srcIdx) => (
                              <a
                                key={`${rec.uid || rec.expId}-${src.label}-${srcIdx}`}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-sky-700 hover:underline font-mono text-[11px]"
                              >
                                {src.label}
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ))}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              onLoadFormulaIntoMicroscope(
                                rec.cancerId,
                                rec.agentIds,
                                rec.strategy
                              )
                            }
                            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-medium"
                          >
                            Replay 3D
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live External Sources Strip Below Lab Floor */}
      {liveSources.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          {liveSources.slice(0, 3).map((src, idx) => (
            <a
              key={`${src.identifier}-${idx}`}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-3.5 bg-white border border-slate-200 hover:border-sky-400 rounded-xl flex flex-col justify-between gap-1.5 transition-colors"
            >
              <div className="flex items-center justify-between font-mono text-[11px] text-sky-700 font-semibold">
                <span>
                  {src.sourceType} · {src.identifier}
                </span>
                <ExternalLink className="w-3 h-3" />
              </div>
              <div className="font-semibold text-slate-900 line-clamp-2">
                {src.title}
              </div>
            </a>
          ))}
        </div>
      )}
    </section>
  );
};
