import React, { useState } from "react";
import { Download } from "lucide-react";
import {
  Cyp3a4Phenotype,
  DosingStrategy,
  PairwiseSynergyCell,
  PatientDigitalTwin,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";
import { CATEGORY_LABELS } from "../data/oncologyAtlas";
import { computeBodySurfaceArea } from "../engine/tumorSimulator";

interface SynergyAndDosingPanelProps {
  selectedAgents: TherapeuticAgent[];
  simulation: SimulationSummary;
  patient: PatientDigitalTwin;
  onUpdatePatient: (next: PatientDigitalTwin) => void;
  strategy: DosingStrategy;
  onChangeStrategy: (next: DosingStrategy) => void;
}

const STRATEGY_META: Array<{
  id: DosingStrategy;
  label: string;
  summary: string;
}> = [
  {
    id: "SEQUENTIAL_EVOLUTIONARY_TRAP",
    label: "Sequential Pulse Trap",
    summary:
      "Primary driver strike Days 1–10 followed by persister/ferroptotic trap Days 8–18 to eliminate resistant subclones.",
  },
  {
    id: "ADAPTIVE_GATENBY",
    label: "Adaptive Threshold",
    summary:
      "Pauses dosing below 42% tumor volume so drug-sensitive cells competitively suppress resistant clones.",
  },
  {
    id: "METRONOMIC_FRACTIONATED",
    label: "Metronomic Daily",
    summary:
      "Low-dose continuous daily fraction minimizing Grade 3+ CTCAE organ toxicity while pruning neovasculature.",
  },
  {
    id: "MTD_CONTINUOUS",
    label: "Standard MTD Cycle",
    summary:
      "Maximum tolerated dose for 17 days of a 21-day cycle; rapid initial cytoreduction with higher clonal selection pressure.",
  },
];

export const SynergyAndDosingPanel: React.FC<SynergyAndDosingPanelProps> = ({
  selectedAgents,
  simulation,
  patient,
  onUpdatePatient,
  strategy,
  onChangeStrategy,
}) => {
  const [inspectedCell, setInspectedCell] = useState<PairwiseSynergyCell | null>(
    null
  );

  const bsa = computeBodySurfaceArea(patient.weightKg, patient.heightCm);

  const getCellForPair = (aId: string, bId: string) =>
    simulation.pairwiseSynergies.find(
      (c) => c.agentAId === aId && c.agentBId === bId
    );

  const getCiCellColor = (ci: number, isSelf: boolean) => {
    if (isSelf) return "bg-slate-100 text-slate-400";
    if (ci <= 0.72) return "bg-sky-700 text-white font-semibold";
    if (ci <= 0.88) return "bg-sky-100 text-sky-900 font-semibold";
    if (ci <= 1.04) return "bg-slate-50 text-slate-700";
    return "bg-rose-100 text-rose-900 font-medium";
  };

  const handleDownloadCsv = () => {
    const headers = [
      "Agent",
      "Category",
      "Reference_Dose",
      "Personalized_Dose",
      "Unit",
      "Schedule",
      "PK_Adjustment_Factor",
      "Effective_Tumor_Exposure_Pct",
      "Adjustment_Rationale",
    ];
    const rows = simulation.personalizedRegimen.map((r) => [
      `"${r.agentName}"`,
      `"${CATEGORY_LABELS[r.category]}"`,
      `"${r.referenceDose}"`,
      r.personalizedDoseMg,
      `"${r.doseUnit}"`,
      `"${r.scheduleInstruction}"`,
      r.adjustmentFactor,
      r.effectiveTumorExposurePct,
      `"${r.adjustmentReason}"`,
    ]);

    const csv = [headers.join(","), ...rows.map((row) => row.join(","))].join(
      "\n"
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `oncomatrix_personalized_regimen_${strategy.toLowerCase()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeInspection =
    inspectedCell ||
    simulation.pairwiseSynergies.find((c) => c.agentAId !== c.agentBId) ||
    null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: ML Pairwise Combination Index (CI) & Bliss Excess Heatmap */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                ML Pathway Synergy Matrix (Chou-Talalay CI)
              </h3>
              <span className="font-mono text-xs tabular-nums text-sky-700 font-semibold">
                Mean CI: {simulation.meanCombinationIndex.toFixed(2)}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              CI &lt; 0.85 denotes supra-additive synthetic lethality; CI ≈ 1.00 additive; CI &gt; 1.08 antagonistic or shared organ DLT
            </p>

            {selectedAgents.length < 2 ? (
              <div className="my-8 p-6 border border-dashed border-slate-200 rounded-lg text-center text-xs text-slate-500">
                Select at least 2 agents in the regimen to compute pairwise Bliss independence and Chou-Talalay synergy tensors.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className="p-1.5 text-left font-mono text-[10px] text-slate-400">
                        AGENT PAIR
                      </th>
                      {selectedAgents.map((col, idx) => (
                        <th
                          key={col.id}
                          className="p-1.5 text-center font-mono text-[10px] text-slate-600"
                          title={col.name}
                        >
                          A{idx + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selectedAgents.map((row, rIdx) => (
                      <tr key={row.id}>
                        <td
                          className="p-1.5 pr-2 font-medium text-slate-700 truncate max-w-[140px]"
                          title={row.name}
                        >
                          <span className="font-mono text-[10px] text-slate-400 mr-1">
                            A{rIdx + 1}
                          </span>
                          {row.name.split(" (")[0]}
                        </td>
                        {selectedAgents.map((col) => {
                          const cell = getCellForPair(row.id, col.id);
                          const isSelf = row.id === col.id;
                          const ci = cell?.combinationIndex ?? 1.0;
                          return (
                            <td key={col.id} className="p-0.5">
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => cell && setInspectedCell(cell)}
                                onMouseEnter={() =>
                                  !isSelf && cell && setInspectedCell(cell)
                                }
                                className={`w-full py-2.5 px-2 rounded font-mono text-xs tabular-nums transition-colors ${getCiCellColor(
                                  ci,
                                  isSelf
                                )} ${
                                  !isSelf
                                    ? "cursor-pointer hover:ring-1 hover:ring-slate-900"
                                    : "cursor-default"
                                }`}
                              >
                                {isSelf ? "—" : ci.toFixed(2)}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Color Ramp Legend + Selected Pair Mechanistic Explanation */}
          <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
              <span>≤0.72 Strong Synergy</span>
              <span>·</span>
              <span>0.73–0.88 Synergy</span>
              <span>·</span>
              <span>~1.00 Additive</span>
              <span>·</span>
              <span>&gt;1.05 Shared DLT</span>
            </div>

            {activeInspection && selectedAgents.length >= 2 && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2 font-medium text-slate-900">
                  <span className="truncate">
                    {activeInspection.agentAName.split(" (")[0]} +{" "}
                    {activeInspection.agentBName.split(" (")[0]}
                  </span>
                  <span className="font-mono tabular-nums text-sky-700 shrink-0">
                    CI {activeInspection.combinationIndex.toFixed(2)} (Bliss{" "}
                    {activeInspection.blissExcessPct >= 0 ? "+" : ""}
                    {activeInspection.blissExcessPct}%)
                  </span>
                </div>
                <p className="text-slate-600">{activeInspection.rationale}</p>
                {activeInspection.sharedToxicityWarning && (
                  <p className="text-amber-700 font-medium">
                    ▲ Overlapping organ toxicity detected — personalized dose automatically scaled for safety.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Digital Twin Physiological Calibration & Dosing Strategy */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Patient Digital Twin & Temporal Dosing Regimen
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pharmacokinetic calibration across Mosteller BSA ({bsa.toFixed(2)} m²), renal eGFR, and CYP3A4 genotype
                  {patient.syncedGenomicSymbol
                    ? ` · Genomic Driver Synced: ${patient.syncedGenomicSymbol}`
                    : ""}
                </p>
              </div>
            </div>

            {/* Strategy Segmented Selector */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {STRATEGY_META.map((item) => {
                const active = strategy === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeStrategy(item.id)}
                    className={`text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? "border-sky-600 bg-sky-50/60"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900">
                      {item.label}
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                      {item.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Physiological Parameter Sliders */}
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Initial Tumor Burden</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {patient.initialTumorVolumeCm3.toFixed(1)} cm³
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={120}
                  step={0.5}
                  value={patient.initialTumorVolumeCm3}
                  onChange={(e) =>
                    onUpdatePatient({
                      ...patient,
                      initialTumorVolumeCm3: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Body Weight</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {patient.weightKg} kg
                  </span>
                </div>
                <input
                  type="range"
                  min={42}
                  max={130}
                  step={1}
                  value={patient.weightKg}
                  onChange={(e) =>
                    onUpdatePatient({
                      ...patient,
                      weightKg: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Renal eGFR</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {patient.egfrMlMin} mL/min
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={120}
                  step={1}
                  value={patient.egfrMlMin}
                  onChange={(e) =>
                    onUpdatePatient({
                      ...patient,
                      egfrMlMin: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>Mutational Burden (TMB)</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {patient.tmbMutPerMb.toFixed(1)} mut/Mb
                  </span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={35}
                  step={0.5}
                  value={patient.tmbMutPerMb}
                  onChange={(e) =>
                    onUpdatePatient({
                      ...patient,
                      tmbMutPerMb: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-slate-600 mb-1">
                  <span>TME Hypoxia Fraction</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {patient.hypoxiaFractionPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={85}
                  step={1}
                  value={patient.hypoxiaFractionPct}
                  onChange={(e) =>
                    onUpdatePatient({
                      ...patient,
                      hypoxiaFractionPct: Number(e.target.value),
                    })
                  }
                  className="w-full accent-sky-600"
                />
              </div>

              <div>
                <label className="block text-slate-600 mb-1">
                  CYP3A4 Hepatic Phenotype
                </label>
                <select
                  value={patient.cyp3a4Phenotype}
                  onChange={(e) =>
                    onUpdatePatient({
                      ...patient,
                      cyp3a4Phenotype: e.target.value as Cyp3a4Phenotype,
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-600"
                >
                  <option value="NORMAL">Normal (*1/*1)</option>
                  <option value="INTERMEDIATE">Intermediate (*1/*22)</option>
                  <option value="POOR">Poor Metabolizer (*22/*22)</option>
                  <option value="ULTRA_RAPID">Ultra-Rapid Inducer</option>
                </select>
              </div>
            </div>
          </div>

          {/* Personalized Dosing Regimen Table */}
          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h4 className="text-xs font-semibold text-slate-900">
                Computed Personalized Regimen Schedule
              </h4>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={simulation.personalizedRegimen.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Download CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-mono text-[10px]">
                    <th className="py-2 pr-3">COMPOUND</th>
                    <th className="py-2 pr-3">REF DOSE</th>
                    <th className="py-2 pr-3">PERSONALIZED</th>
                    <th className="py-2 pr-3">TUMOR EXPOSURE</th>
                    <th className="py-2">CHRONO-SCHEDULE & RATIONALE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {simulation.personalizedRegimen.map((row) => (
                    <tr key={row.agentId}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">
                        <div>{row.agentName.split(" (")[0]}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {CATEGORY_LABELS[row.category]}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {row.referenceDose}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums font-semibold text-sky-800 whitespace-nowrap">
                        {row.personalizedDoseMg} {row.doseUnit}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {row.effectiveTumorExposurePct}%
                      </td>
                      <td className="py-2.5 text-slate-600">
                        <div className="text-slate-800">{row.scheduleInstruction}</div>
                        <div className="text-[11px] text-slate-500">
                          {row.adjustmentReason}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {simulation.personalizedRegimen.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-6 text-center text-slate-400"
                      >
                        No therapeutic agents currently selected.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
