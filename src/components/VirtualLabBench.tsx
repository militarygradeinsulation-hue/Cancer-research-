import React from "react";
import { Beaker, Bookmark, RotateCcw, Sparkles, X } from "lucide-react";
import { PATHWAY_NODES } from "../data/oncologyAtlas";
import {
  AgentCategory,
  Cyp3a4Phenotype,
  DosingStrategy,
  OrganToxicityAxis,
  PathwayKey,
  PathwayVector,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";

export interface CustomLabConstructConfig {
  enabled: boolean;
  name: string;
  archetype:
    | "ADC_BYSTANDER"
    | "ALLOSTERIC_KINASE"
    | "BITE_CHECKPOINT"
    | "FERROPTOSIS_PROTAC"
    | "BOTANICAL_NANO";
  primaryPathway: PathwayKey;
  secondaryPathway: PathwayKey;
  ec50MicroMolar: number;
  bbbPenetration: number;
  toxicityLoad: number;
  primaryToxicityOrgan: OrganToxicityAxis;
  immunogenicBoost: number;
}

export interface LabPresetScenario {
  id: string;
  label: string;
  summary: string;
  cancerId?: string;
  strategy?: DosingStrategy;
  volumeCm3: number;
  hypoxiaPct: number;
  tmbMutPerMb: number;
  priorLines: number;
  egfrMlMin: number;
  cyp3a4: Cyp3a4Phenotype;
}

export const LAB_CHALLENGE_PRESETS: LabPresetScenario[] = [
  {
    id: "gatenby-adaptive",
    label: "Gatenby Adaptive Release",
    summary: "High prior-line resistant seed (Vr) tested with adaptive containment",
    strategy: "ADAPTIVE_GATENBY",
    volumeCm3: 24.5,
    hypoxiaPct: 38,
    tmbMutPerMb: 9.0,
    priorLines: 3,
    egfrMlMin: 82,
    cyp3a4: "NORMAL",
  },
  {
    id: "bbb-cns-barrier",
    label: "Blood-Brain Barrier Test",
    summary: "CNS Glioblastoma archetype challenging Kp,uu penetration > 0.75",
    cancerId: "gbm-mgmt-unmeth",
    strategy: "SEQUENTIAL_EVOLUTIONARY_TRAP",
    volumeCm3: 18.0,
    hypoxiaPct: 44,
    tmbMutPerMb: 6.5,
    priorLines: 1,
    egfrMlMin: 90,
    cyp3a4: "NORMAL",
  },
  {
    id: "hypoxic-cold-tumor",
    label: "Hypoxic Cold-Tumor Prime",
    summary: "Severe hypoxia (58%) & low TMB (3.2) requiring ferroptosis + ICD",
    strategy: "SEQUENTIAL_EVOLUTIONARY_TRAP",
    volumeCm3: 28.0,
    hypoxiaPct: 58,
    tmbMutPerMb: 3.2,
    priorLines: 2,
    egfrMlMin: 78,
    cyp3a4: "NORMAL",
  },
  {
    id: "organ-pk-audit",
    label: "Organ Impairment PK",
    summary: "Moderate renal drop (eGFR 34) + Poor CYP3A4 testing CTCAE safety ceiling",
    strategy: "METRONOMIC_FRACTIONATED",
    volumeCm3: 14.0,
    hypoxiaPct: 28,
    tmbMutPerMb: 11.5,
    priorLines: 1,
    egfrMlMin: 34,
    cyp3a4: "POOR",
  },
];

export function buildCustomConstructAgent(
  cfg: CustomLabConstructConfig
): TherapeuticAgent {
  const categoryMap: Record<CustomLabConstructConfig["archetype"], AgentCategory> = {
    ADC_BYSTANDER: "IMMUNOTHERAPY_BIOLOGIC",
    ALLOSTERIC_KINASE: "TARGETED_SMALL_MOLECULE",
    BITE_CHECKPOINT: "IMMUNOTHERAPY_BIOLOGIC",
    FERROPTOSIS_PROTAC: "EXPLORATORY_HYPOTHETICAL",
    BOTANICAL_NANO: "PHYTOCHEMICAL_BOTANICAL",
  };

  const weights: PathwayVector = {
    rtkRas: 0.14,
    pi3kMtor: 0.14,
    ddrCellCycle: 0.14,
    apoptosis: 0.18,
    immuneTme: cfg.archetype === "BITE_CHECKPOINT" ? 0.65 : 0.16,
    angiogenesis: 0.12,
    metabolismFerroptosis: cfg.archetype === "FERROPTOSIS_PROTAC" ? 0.68 : 0.15,
    epigenetics: 0.14,
    cscWntNotch: 0.16,
    nfkbInflammation: 0.12,
  };

  // Potency modifier boosts weight realistically without breaking physiological ceiling
  const potencyBonus = Math.max(
    0,
    Math.min(0.2, (0.5 - Math.log10(Math.max(0.004, cfg.ec50MicroMolar)) * 0.12) * 0.15)
  );
  weights[cfg.primaryPathway] = Number(
    Math.min(0.92, Math.max(weights[cfg.primaryPathway], 0.72 + potencyBonus)).toFixed(2)
  );
  if (cfg.secondaryPathway !== cfg.primaryPathway) {
    weights[cfg.secondaryPathway] = Number(
      Math.min(0.84, Math.max(weights[cfg.secondaryPathway], 0.56 + potencyBonus * 0.6)).toFixed(2)
    );
  }

  return {
    id: "lab-custom-construct",
    name: cfg.name.trim() || "LAB-EXP-01 Custom Construct",
    category: categoryMap[cfg.archetype],
    sourceOrFormula: `Virtual Bench Synthesized (${cfg.archetype.replace(/_/g, " ")})`,
    evidenceLevel: "Exploratory Hypothesis",
    primaryTargets: [cfg.primaryPathway, cfg.secondaryPathway],
    mechanismSummary:
      "User-engineered experimental construct tested live in the Virtual Laboratory against coupled ODE kinetics & toxicity limits.",
    referenceDoseMg: 120,
    doseUnit: "mg",
    dosingFrequency: "Virtual bench protocol",
    ec50MicroMolar: cfg.ec50MicroMolar,
    halfLifeHours: cfg.archetype === "ADC_BYSTANDER" ? 96 : 36,
    oralBioavailabilityPct: cfg.archetype === "ADC_BYSTANDER" ? 94 : 78,
    bbbPenetration: cfg.bbbPenetration,
    cyp3a4Sensitivity: cfg.archetype === "ALLOSTERIC_KINASE" ? 0.55 : 0.25,
    renalClearanceFraction: cfg.primaryToxicityOrgan === "RENAL" ? 0.48 : 0.2,
    toxicityLoad: cfg.toxicityLoad,
    primaryToxicityOrgan: cfg.primaryToxicityOrgan,
    immunogenicBoost: cfg.immunogenicBoost,
    pathwayWeights: weights,
    rubricScores: {
      targetEngagement: 88,
      selectivityIndex: Math.round(92 - cfg.toxicityLoad * 85),
      bioavailability: Math.round(cfg.bbbPenetration * 100),
      resistanceBarrier: 84,
      clinicalPlausibility: 78,
      compositeScore: 86,
    },
    isCustom: true,
  };
}

interface VirtualLabBenchProps {
  // Tumor & Host parameters
  volumeCm3: number;
  onVolumeChange: (v: number) => void;
  hypoxiaPct: number;
  onHypoxiaChange: (v: number) => void;
  tmbMutPerMb: number;
  onTmbChange: (v: number) => void;
  priorLines: number;
  onPriorLinesChange: (v: number) => void;
  egfrMlMin: number;
  onEgfrChange: (v: number) => void;
  cyp3a4: Cyp3a4Phenotype;
  onCyp3a4Change: (v: Cyp3a4Phenotype) => void;

  // Custom Construct Synthesizer
  customConfig: CustomLabConstructConfig;
  onCustomConfigChange: (next: CustomLabConstructConfig) => void;

  // Active Regimen Selection
  availableAgents: TherapeuticAgent[];
  activeAgentIds: string[];
  onToggleAgent: (id: string) => void;

  // Baseline Pinning & Presets
  activeSimulation: SimulationSummary;
  pinnedBaseline: SimulationSummary | null;
  pinnedLabel: string | null;
  onPinBaseline: () => void;
  onClearBaseline: () => void;
  onApplyPreset: (preset: LabPresetScenario) => void;
  onResetLab: () => void;
}

export const VirtualLabBench: React.FC<VirtualLabBenchProps> = ({
  volumeCm3,
  onVolumeChange,
  hypoxiaPct,
  onHypoxiaChange,
  tmbMutPerMb,
  onTmbChange,
  priorLines,
  onPriorLinesChange,
  egfrMlMin,
  onEgfrChange,
  cyp3a4,
  onCyp3a4Change,
  customConfig,
  onCustomConfigChange,
  availableAgents,
  activeAgentIds,
  onToggleAgent,
  activeSimulation,
  pinnedBaseline,
  pinnedLabel,
  onPinBaseline,
  onClearBaseline,
  onApplyPreset,
  onResetLab,
}) => {
  // Ellipsoid caliper equivalence: V_mm3 = 0.52 * a * b^2, assuming b = 0.85 * a
  const volMm3 = volumeCm3 * 1000;
  const caliperLongMm = Math.cbrt(volMm3 / (0.52 * 0.85 * 0.85));
  const caliperShortMm = caliperLongMm * 0.85;
  const estimatedCorePo2 = Math.max(2.5, 42 * (1 - hypoxiaPct / 100)).toFixed(1);

  const renderDelta = (curr: number, base: number, unit = "", higherIsBetter = true) => {
    const diff = curr - base;
    if (Math.abs(diff) < 0.01) {
      return <span className="font-mono text-slate-500">0.0{unit} vs base</span>;
    }
    const improved = higherIsBetter ? diff > 0 : diff < 0;
    const sign = diff > 0 ? "+" : "";
    return (
      <span
        className={`font-mono font-semibold ${
          improved ? "text-emerald-700" : "text-rose-700"
        }`}
      >
        {sign}
        {diff.toFixed(diff % 1 === 0 ? 0 : 2)}
        {unit} {improved ? "(Improved)" : "(Worse)"}
      </span>
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      {/* Top Bench Toolbar: Quick Hypothesis Stress Tests + Pin Baseline */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-700 mr-1 inline-flex items-center gap-1.5">
            <Beaker className="w-3.5 h-3.5 text-sky-700" />
            Lab Stress Experiments:
          </span>
          {LAB_CHALLENGE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.summary}
              onClick={() => onApplyPreset(preset)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-sky-50 hover:text-sky-800 hover:border-sky-300 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onPinBaseline}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Bookmark className="w-3.5 h-3.5" />
            {pinnedBaseline ? "Update Pinned Baseline" : "Pin Run as Baseline"}
          </button>

          {pinnedBaseline && (
            <button
              type="button"
              onClick={onClearBaseline}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              Clear Baseline
            </button>
          )}

          <button
            type="button"
            onClick={onResetLab}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Lab
          </button>
        </div>
      </div>

      {/* Live A/B Baseline Delta Comparison Strip (Visible whenever Baseline is pinned) */}
      {pinnedBaseline && (
        <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <div className="text-[11px] text-slate-500">
              Clonogenic Extinction vs {pinnedLabel || "Baseline"}
            </div>
            <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              {activeSimulation.completeReversalProbabilityPct.toFixed(1)}%{" "}
              <span className="text-[11px] font-normal">
                (Base {pinnedBaseline.completeReversalProbabilityPct.toFixed(1)}%)
              </span>
            </div>
            <div className="text-[11px]">
              {renderDelta(
                activeSimulation.completeReversalProbabilityPct,
                pinnedBaseline.completeReversalProbabilityPct,
                "%",
                true
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">
              Median Non-Progression (PFS)
            </div>
            <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              {activeSimulation.medianPfsDays}d{" "}
              <span className="text-[11px] font-normal">
                (Base {pinnedBaseline.medianPfsDays}d)
              </span>
            </div>
            <div className="text-[11px]">
              {renderDelta(
                activeSimulation.medianPfsDays,
                pinnedBaseline.medianPfsDays,
                "d",
                true
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">
              Chou-Talalay Synergy (CI &lt; 1)
            </div>
            <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              CI {activeSimulation.meanCombinationIndex.toFixed(2)}{" "}
              <span className="text-[11px] font-normal">
                (Base {pinnedBaseline.meanCombinationIndex.toFixed(2)})
              </span>
            </div>
            <div className="text-[11px]">
              {renderDelta(
                activeSimulation.meanCombinationIndex,
                pinnedBaseline.meanCombinationIndex,
                "",
                false
              )}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-500">
              Peak CTCAE Toxicity Grade
            </div>
            <div className="mt-0.5 font-mono font-bold tabular-nums text-slate-900">
              Gr {activeSimulation.peakToxicityGrade.toFixed(2)}{" "}
              <span className="text-[11px] font-normal">
                (Base {pinnedBaseline.peakToxicityGrade.toFixed(2)})
              </span>
            </div>
            <div className="text-[11px]">
              {renderDelta(
                activeSimulation.peakToxicityGrade,
                pinnedBaseline.peakToxicityGrade,
                " Gr",
                false
              )}
            </div>
          </div>
        </div>
      )}

      {/* Split Bench Controls: Left Host & Tumor Microenvironment Matrix | Right Custom Drug Synthesizer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left 6 Cols: Tumor & Host PK/PD Conditions */}
        <div className="xl:col-span-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-900">
              Tumor Microenvironment & Host PK Conditions
            </h4>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              Caliper ≈ {caliperLongMm.toFixed(1)} × {caliperShortMm.toFixed(1)} mm (0.52·a·b²)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <label className="space-y-1 block">
              <div className="flex items-center justify-between font-medium text-slate-700">
                <span>Initial Tumor Burden (V₀)</span>
                <span className="font-mono font-bold tabular-nums text-sky-700">
                  {volumeCm3.toFixed(1)} cm³
                </span>
              </div>
              <input
                type="range"
                min={1.5}
                max={55}
                step={0.5}
                value={volumeCm3}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="w-full accent-sky-700 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex items-center justify-between font-medium text-slate-700">
                <span>Hypoxic Core ({estimatedCorePo2} mmHg)</span>
                <span className="font-mono font-bold tabular-nums text-amber-700">
                  {hypoxiaPct}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={75}
                step={1}
                value={hypoxiaPct}
                onChange={(e) => onHypoxiaChange(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex items-center justify-between font-medium text-slate-700">
                <span>Tumor Mutational Burden</span>
                <span className="font-mono font-bold tabular-nums text-emerald-700">
                  {tmbMutPerMb.toFixed(1)} mut/Mb
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={36}
                step={0.5}
                value={tmbMutPerMb}
                onChange={(e) => onTmbChange(Number(e.target.value))}
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex items-center justify-between font-medium text-slate-700">
                <span>Prior Lines (Vr Clone Seed)</span>
                <span className="font-mono font-bold tabular-nums text-rose-700">
                  {priorLines} line{priorLines === 1 ? "" : "s"}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={1}
                value={priorLines}
                onChange={(e) => onPriorLinesChange(Number(e.target.value))}
                className="w-full accent-rose-600 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex items-center justify-between font-medium text-slate-700">
                <span>Renal Clearance (eGFR)</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {egfrMlMin} mL/min
                </span>
              </div>
              <input
                type="range"
                min={25}
                max={120}
                step={1}
                value={egfrMlMin}
                onChange={(e) => onEgfrChange(Number(e.target.value))}
                className="w-full accent-slate-700 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex items-center justify-between font-medium text-slate-700">
                <span>CYP3A4 Clearance Phenotype</span>
              </div>
              <select
                value={cyp3a4}
                onChange={(e) => onCyp3a4Change(e.target.value as Cyp3a4Phenotype)}
                className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-900"
              >
                <option value="NORMAL">Normal Metabolizer (1.0×)</option>
                <option value="INTERMEDIATE">Intermediate Metabolizer (0.84×)</option>
                <option value="POOR">Poor Metabolizer (0.68× · Higher Exposure)</option>
                <option value="ULTRA_RAPID">Ultra-Rapid Clearance (1.18×)</option>
              </select>
            </label>
          </div>
        </div>

        {/* Right 6 Cols: Custom Compound Synthesizer ("Test a New Experimental Drug") */}
        <div className="xl:col-span-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-sky-700" />
              Synthesize & Test Custom Compound (LAB-EXP-01)
            </h4>
            <button
              type="button"
              onClick={() =>
                onCustomConfigChange({
                  ...customConfig,
                  enabled: !customConfig.enabled,
                })
              }
              className={`px-3 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                customConfig.enabled
                  ? "bg-sky-700 text-white border-sky-700"
                  : "bg-white text-slate-700 border-slate-300 hover:border-sky-600"
              }`}
            >
              {customConfig.enabled
                ? "Active in Experiment (ON)"
                : "Inject into Experiment"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">Modality Class</span>
              <select
                value={customConfig.archetype}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    archetype: e.target.value as CustomLabConstructConfig["archetype"],
                  })
                }
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              >
                <option value="ADC_BYSTANDER">Cleavable Bystander ADC</option>
                <option value="ALLOSTERIC_KINASE">Allosteric Kinase Clamp</option>
                <option value="BITE_CHECKPOINT">PD-L1 × 4-1BB Bispecific</option>
                <option value="FERROPTOSIS_PROTAC">GPX4 Ferroptosis PROTAC</option>
                <option value="BOTANICAL_NANO">Liposomal Botanical Hybrid</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">Primary Target Axis</span>
              <select
                value={customConfig.primaryPathway}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    primaryPathway: e.target.value as PathwayKey,
                  })
                }
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              >
                {PATHWAY_NODES.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="font-medium text-slate-700">Secondary Target Axis</span>
              <select
                value={customConfig.secondaryPathway}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    secondaryPathway: e.target.value as PathwayKey,
                  })
                }
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900"
              >
                {PATHWAY_NODES.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.shortLabel}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1">
            <label className="space-y-1 block">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Potency EC₅₀</span>
                <span className="font-mono font-bold tabular-nums text-sky-700">
                  {customConfig.ec50MicroMolar.toFixed(3)} μM
                </span>
              </div>
              <input
                type="range"
                min={0.004}
                max={1.5}
                step={0.004}
                value={customConfig.ec50MicroMolar}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    ec50MicroMolar: Number(e.target.value),
                  })
                }
                className="w-full accent-sky-700 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Tissue / BBB Kp,uu</span>
                <span className="font-mono font-bold tabular-nums text-emerald-700">
                  {customConfig.bbbPenetration.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.15}
                max={0.96}
                step={0.02}
                value={customConfig.bbbPenetration}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    bbbPenetration: Number(e.target.value),
                  })
                }
                className="w-full accent-emerald-700 cursor-pointer"
              />
            </label>

            <label className="space-y-1 block">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Toxicity / DLT Load</span>
                <span className="font-mono font-bold tabular-nums text-rose-700">
                  {customConfig.toxicityLoad.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.04}
                max={0.32}
                step={0.01}
                value={customConfig.toxicityLoad}
                onChange={(e) =>
                  onCustomConfigChange({
                    ...customConfig,
                    toxicityLoad: Number(e.target.value),
                  })
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Active Compounds Bench Selector (1–5 Regimen Pool) */}
      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-medium text-slate-500 mr-1">
          Toggle Regimen Agents ({activeAgentIds.length + (customConfig.enabled ? 1 : 0)}/5):
        </span>
        {availableAgents.slice(0, 12).map((ag) => {
          const active = activeAgentIds.includes(ag.id);
          return (
            <button
              key={ag.id}
              type="button"
              onClick={() => onToggleAgent(ag.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? "bg-sky-700 text-white border-sky-700"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
              }`}
            >
              {ag.name.split(" (")[0]}
            </button>
          );
        })}
      </div>
    </div>
  );
};
