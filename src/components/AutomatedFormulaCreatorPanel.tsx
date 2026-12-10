import React, { useMemo, useState } from "react";
import { Layers, Play, Shuffle } from "lucide-react";
import {
  AutomatedFormulaCandidate,
  AutomatedTournamentSummary,
  CancerTypeProfile,
  DosingStrategy,
  PatientDigitalTwin,
  TherapeuticAgent,
} from "../types/oncology";
import {
  runAutomatedFormulaTournament,
  runOncologySimulation,
} from "../engine/tumorSimulator";

interface SavedFormulaInput {
  id: string;
  label: string;
  agentIds: string[];
}

interface AutomatedFormulaCreatorPanelProps {
  cancer: CancerTypeProfile;
  allAgents: TherapeuticAgent[];
  patient: PatientDigitalTwin;
  savedFormulas: SavedFormulaInput[];
  onApplyCandidate: (agentIds: string[], strategy: DosingStrategy, label: string) => void;
}

export const AutomatedFormulaCreatorPanel: React.FC<
  AutomatedFormulaCreatorPanelProps
> = ({ cancer, allAgents, patient, savedFormulas, onApplyCandidate }) => {
  const [includeExploratory, setIncludeExploratory] = useState<boolean>(true);
  const [tournament, setTournament] =
    useState<AutomatedTournamentSummary | null>(null);
  const [customCrossResult, setCustomCrossResult] =
    useState<AutomatedFormulaCandidate | null>(null);

  // Precompute an initial baseline tournament or run on demand cleanly
  const activeTournament = useMemo(() => {
    if (tournament) return tournament;
    return runAutomatedFormulaTournament(
      cancer,
      allAgents,
      patient,
      includeExploratory
    );
  }, [tournament, cancer, allAgents, patient, includeExploratory]);

  const handleExecuteAutomatedSearch = () => {
    const res = runAutomatedFormulaTournament(
      cancer,
      allAgents,
      patient,
      includeExploratory
    );
    setTournament(res);
    onApplyCandidate(
      res.overallBest.agentIds,
      res.overallBest.recommendedStrategy,
      res.overallBest.label
    );
  };

  const handleCrossTestSavedFormulas = () => {
    if (savedFormulas.length < 2) return;
    const f1 = savedFormulas[0];
    const f2 = savedFormulas[1];
    const mergedIds = Array.from(
      new Set([...f1.agentIds, ...f2.agentIds])
    ).slice(0, 5);
    const mergedAgents = mergedIds
      .map((id) => allAgents.find((a) => a.id === id))
      .filter((a): a is TherapeuticAgent => Boolean(a));

    if (mergedAgents.length === 0) return;

    const strategies: DosingStrategy[] = [
      "SEQUENTIAL_EVOLUTIONARY_TRAP",
      "ADAPTIVE_GATENBY",
      "METRONOMIC_FRACTIONATED",
    ];

    let bestStrat: DosingStrategy = "SEQUENTIAL_EVOLUTIONARY_TRAP";
    let bestSim = runOncologySimulation(
      cancer,
      mergedAgents,
      patient,
      bestStrat
    );

    for (const st of strategies.slice(1)) {
      const sim = runOncologySimulation(cancer, mergedAgents, patient, st);
      if (
        sim.completeReversalProbabilityPct -
          Math.max(0, sim.peakToxicityGrade - 2.3) * 20 >
        bestSim.completeReversalProbabilityPct -
          Math.max(0, bestSim.peakToxicityGrade - 2.3) * 20
      ) {
        bestSim = sim;
        bestStrat = st;
      }
    }

    const immSupp =
      1 -
      bestSim.postTreatmentPathways.immuneTme /
        Math.max(0.1, cancer.pathwayDependencies.immuneTme);
    const cscSupp =
      1 -
      bestSim.postTreatmentPathways.cscWntNotch /
        Math.max(0.1, cancer.pathwayDependencies.cscWntNotch);
    const preventionPct = Number(
      Math.min(99, Math.max(10, (immSupp * 0.5 + cscSupp * 0.5) * 100)).toFixed(
        1
      )
    );

    const candidate: AutomatedFormulaCandidate = {
      id: `saved-cross-${Date.now()}`,
      rank: 1,
      tier: "CROSS_FORMULA_HYBRID",
      parentFormulaLabels: [f1.label, f2.label],
      label: `Saved Cross-Synthesis (${mergedAgents.length} Agents)`,
      agentIds: mergedIds,
      agentNames: mergedAgents.map((a) => a.name.split(" (")[0]),
      recommendedStrategy: bestStrat,
      completeReversalPct: bestSim.completeReversalProbabilityPct,
      objectiveResponsePct: bestSim.objectiveResponseRatePct,
      preventionIndexPct: preventionPct,
      pathwayCoveragePct: bestSim.pathwayCoveragePct,
      meanCi: bestSim.meanCombinationIndex,
      peakToxicityGrade: bestSim.peakToxicityGrade,
      compositeUtilityScore: bestSim.therapeuticIndexScore,
      rationale: `Merged top saved benchmarks (${f1.label} + ${f2.label}) under ${bestStrat
        .replace(/_/g, " ")
        .toLowerCase()}.`,
    };

    setCustomCrossResult(candidate);
    onApplyCandidate(mergedIds, bestStrat, candidate.label);
  };

  const best = activeTournament.overallBest;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
      {/* Header & Execution Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <span>Combinatorial Multi-Regimen Tournament</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {activeTournament.totalCombinationsEvaluated} Regimen Permutations Screened
            </span>
          </div>
          <h3 className="text-base font-semibold text-slate-900 mt-0.5">
            Automated Formula Creator & Cross-Regimen Synthesis Engine
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Discovers top independent formulas across targeted, ADC, botanical, and next-gen classes, then cross-tests winning formulas together for maximum reversal and recurrence prevention
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => {
                setIncludeExploratory(true);
                setTournament(null);
              }}
              className={`px-2.5 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap ${
                includeExploratory
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              All + Next-Gen
            </button>
            <button
              type="button"
              onClick={() => {
                setIncludeExploratory(false);
                setTournament(null);
              }}
              className={`px-2.5 py-1.5 font-medium rounded-md transition-colors whitespace-nowrap ${
                !includeExploratory
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Approved + Botanical
            </button>
          </div>

          {savedFormulas.length >= 2 && (
            <button
              type="button"
              onClick={handleCrossTestSavedFormulas}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" />
              Cross-Test Saved Runs
            </button>
          )}

          <button
            type="button"
            onClick={handleExecuteAutomatedSearch}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            Auto-Create & Cross-Test Formulas
          </button>
        </div>
      </div>

      {/* Top Overall Synthesized Winner Banner */}
      <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <span className="text-sky-800 font-semibold">
              Highest Composite Outcome
            </span>
            <span aria-hidden="true">·</span>
            <span>{best.label}</span>
            <span aria-hidden="true">·</span>
            <span>
              Schedule: {best.recommendedStrategy.replace(/_/g, " ")}
            </span>
          </div>
          <div className="text-sm font-semibold text-slate-900">
            {best.agentNames.join(" + ")}
          </div>
          <p className="text-xs text-slate-600">{best.rationale}</p>
        </div>

        <div className="flex flex-wrap items-center gap-5 shrink-0">
          <div className="grid grid-cols-3 gap-4 text-right font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-500">Reversal</div>
              <div className="text-sm font-bold text-emerald-700">
                {best.completeReversalPct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Prevention</div>
              <div className="text-sm font-bold text-sky-700">
                {best.preventionIndexPct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Synergy / Tox</div>
              <div className="text-sm font-semibold text-slate-900">
                CI {best.meanCi.toFixed(2)} · Gr {best.peakToxicityGrade.toFixed(1)}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onApplyCandidate(
                best.agentIds,
                best.recommendedStrategy,
                best.label
              )
            }
            className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
          >
            Apply Optimal Regimen
          </button>
        </div>
      </div>

      {customCrossResult && (
        <div className="p-3.5 bg-sky-50/60 border border-sky-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-slate-900">
              {customCrossResult.label}:{" "}
            </span>
            <span className="text-slate-700">
              {customCrossResult.agentNames.join(" + ")}
            </span>
            <span className="font-mono text-slate-500 ml-2">
              Reversal {customCrossResult.completeReversalPct}% · Prevention{" "}
              {customCrossResult.preventionIndexPct}% · CI{" "}
              {customCrossResult.meanCi.toFixed(2)}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              onApplyCandidate(
                customCrossResult.agentIds,
                customCrossResult.recommendedStrategy,
                customCrossResult.label
              )
            }
            className="px-3 py-1.5 font-medium text-sky-900 bg-white border border-sky-200 rounded-md hover:bg-sky-100 whitespace-nowrap shrink-0"
          >
            Load Merged Saved Formula
          </button>
        </div>
      )}

      {/* Two-Stage Tournament Breakdown Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* Stage 1: Independent Modality Winners */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900">
              Stage 1. Top Independent Archetype Formulas (3-Agent Optima)
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              4 Domains
            </span>
          </div>

          <div className="space-y-2.5">
            {activeTournament.primaryWinners.map((cand) => (
              <div
                key={cand.id}
                className="p-3.5 border border-slate-200 rounded-lg flex flex-col justify-between gap-2 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      {cand.label}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {cand.agentNames.join(" + ")}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onApplyCandidate(
                        cand.agentIds,
                        cand.recommendedStrategy,
                        cand.label
                      )
                    }
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap shrink-0"
                  >
                    Simulate
                  </button>
                </div>

                <div className="pt-1.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                  <span className="text-emerald-700 font-semibold">
                    Rev {cand.completeReversalPct.toFixed(1)}%
                  </span>
                  <span>·</span>
                  <span className="text-sky-700">
                    Prev {cand.preventionIndexPct.toFixed(1)}%
                  </span>
                  <span>·</span>
                  <span>CI {cand.meanCi.toFixed(2)}</span>
                  <span>·</span>
                  <span>Gr {cand.peakToxicityGrade.toFixed(2)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Stage 2: Cross-Tested Hybrid Recombinations (Formula X * Formula Y) */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-sky-700" />
              Stage 2. Cross-Tested Multi-Formula Hybrids (Pairwise Recombination)
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              Sorted by Utility Score
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-mono text-[10px] text-slate-500">
                  <th className="py-2.5 px-3">CROSS-HYBRID FORMULA</th>
                  <th className="py-2.5 px-2 text-right">REVERSAL</th>
                  <th className="py-2.5 px-2 text-right">PREVENTION</th>
                  <th className="py-2.5 px-2 text-right">CI</th>
                  <th className="py-2.5 px-2 text-right">PEAK TOX</th>
                  <th className="py-2.5 px-3 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTournament.crossTestedWinners.map((hyb) => (
                  <tr key={hyb.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">
                        {hyb.label}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        {hyb.agentNames.join(" + ")}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {hyb.recommendedStrategy.replace(/_/g, " ")} · Blockade{" "}
                        {hyb.pathwayCoveragePct.toFixed(1)}%
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {hyb.completeReversalPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sky-700 whitespace-nowrap">
                      {hyb.preventionIndexPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {hyb.meanCi.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      Gr {hyb.peakToxicityGrade.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onApplyCandidate(
                            hyb.agentIds,
                            hyb.recommendedStrategy,
                            hyb.label
                          )
                        }
                        className="px-2.5 py-1 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded transition-colors whitespace-nowrap"
                      >
                        Load Hybrid
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
