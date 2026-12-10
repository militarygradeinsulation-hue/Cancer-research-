import React, { useState } from "react";
import { FlaskConical, Plus, Loader2 } from "lucide-react";
import {
  CancerTypeProfile,
  HypothesisRubricScores,
  PathwayVector,
  TherapeuticAgent,
} from "../types/oncology";

interface HypothesisLabSectionProps {
  exploratoryAgents: TherapeuticAgent[];
  selectedIds: string[];
  cancer: CancerTypeProfile;
  onToggleAgent: (id: string) => void;
  onUpdateAgentRubric: (id: string, rubric: HypothesisRubricScores) => void;
  onAddCustomHypothesis: (agent: TherapeuticAgent) => void;
  onRunHighProbabilitySolver: (includeExploratory: boolean) => void;
}

interface GeminiHypothesisEvalResponse {
  evaluation?: {
    targetEngagementScore: number;
    selectivityIndexScore: number;
    bioavailabilityScore: number;
    resistanceBarrierScore: number;
    clinicalPlausibilityScore: number;
    overallCompositeScore: number;
    estimatedEc50MicroMolar: number;
    halfLifeHours: number;
    toxicityWeight: number;
    bbbPenetration: number;
    mechanisticCritique: string;
    keyBottlenecks: string[];
    recommendedSynergyPartners: string[];
    pathwayWeights: PathwayVector;
  };
  error?: string;
}

export const HypothesisLabSection: React.FC<HypothesisLabSectionProps> = ({
  exploratoryAgents,
  selectedIds,
  cancer,
  onToggleAgent,
  onUpdateAgentRubric,
  onAddCustomHypothesis,
  onRunHighProbabilitySolver,
}) => {
  const [activeHypId, setActiveHypId] = useState<string>(
    exploratoryAgents[0]?.id || ""
  );
  const [imgFailed, setImgFailed] = useState(false);

  // New Custom Hypothesis Builder State
  const [newName, setNewName] = useState(
    "pH-Gated Artesunate-GPX4 Nanoparticle + Neoantigen STING Construct"
  );
  const [modalityClass, setModalityClass] = useState(
    "Hybrid Phytochemical-PROTAC Nanocarrier"
  );
  const [deliveryVector, setDeliveryVector] = useState(
    "Transferrin-Targeted Acidic-TME Liposome"
  );
  const [mechanismDesc, setMechanismDesc] = useState(
    "Co-delivers endoperoxide artesunate with a catalytic GPX4 degrader and cyclic dinucleotide STING agonist selectively inside pH < 6.6 hypoxic tumor cores, driving synchronized ferroptotic cell death and dendritic CD8+ T-cell cross-priming."
  );
  const [isScoringAi, setIsScoringAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastAiCritique, setLastAiCritique] = useState<{
    critique: string;
    bottlenecks: string[];
    partners: string[];
  } | null>(null);

  const activeAgent =
    exploratoryAgents.find((a) => a.id === activeHypId) || exploratoryAgents[0];

  const handleSliderChange = (
    field: keyof Omit<HypothesisRubricScores, "compositeScore">,
    val: number
  ) => {
    if (!activeAgent) return;
    const next = {
      ...activeAgent.rubricScores,
      [field]: val,
    };
    const composite = Math.round(
      next.targetEngagement * 0.25 +
        next.selectivityIndex * 0.22 +
        next.bioavailability * 0.18 +
        next.resistanceBarrier * 0.20 +
        next.clinicalPlausibility * 0.15
    );
    onUpdateAgentRubric(activeAgent.id, {
      ...next,
      compositeScore: composite,
    });
  };

  const handleCreateAndScoreWithGemini = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !mechanismDesc.trim()) return;

    setIsScoringAi(true);
    setAiError(null);

    try {
      const response = await fetch("/api/ai/score-hypothesis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          modalityClass: modalityClass.trim(),
          deliveryVector: deliveryVector.trim(),
          targetCancer: cancer.name,
          mechanismDescription: mechanismDesc.trim(),
        }),
      });

      const data = (await response.json()) as GeminiHypothesisEvalResponse;
      if (!response.ok || !data.evaluation) {
        throw new Error(
          data.error || `Hypothesis scoring failed with HTTP ${response.status}`
        );
      }

      const ev = data.evaluation;
      const clamp100 = (n: number) => Math.max(10, Math.min(99, Math.round(n)));
      const clampW = (n: number) =>
        Number(Math.max(0.02, Math.min(0.95, n || 0.1)).toFixed(2));

      const id = `hyp-custom-${Date.now()}`;
      const created: TherapeuticAgent = {
        id,
        name: newName.trim(),
        category: "EXPLORATORY_HYPOTHETICAL",
        sourceOrFormula: `${modalityClass.trim()} · ${deliveryVector.trim()}`,
        evidenceLevel: "Exploratory Hypothesis",
        primaryTargets: ["Custom Multi-Hallmark Construct"],
        mechanismSummary: mechanismDesc.trim(),
        referenceDoseMg: 50,
        doseUnit: "mg",
        dosingFrequency: "Weekly targeted pulse (IV)",
        ec50MicroMolar: Number(Math.max(0.0005, ev.estimatedEc50MicroMolar || 0.02).toFixed(4)),
        halfLifeHours: Number(Math.max(2, ev.halfLifeHours || 24).toFixed(1)),
        oralBioavailabilityPct: clamp100(ev.bioavailabilityScore),
        bbbPenetration: Number(Math.max(0.1, Math.min(0.95, ev.bbbPenetration || 0.6)).toFixed(2)),
        cyp3a4Sensitivity: 0.15,
        renalClearanceFraction: 0.15,
        toxicityLoad: Number(Math.max(0.04, Math.min(0.35, ev.toxicityWeight || 0.14)).toFixed(2)),
        primaryToxicityOrgan: "HEPATIC",
        immunogenicBoost: clampW(ev.pathwayWeights.immuneTme * 0.45),
        pathwayWeights: {
          rtkRas: clampW(ev.pathwayWeights.rtkRas),
          pi3kMtor: clampW(ev.pathwayWeights.pi3kMtor),
          ddrCellCycle: clampW(ev.pathwayWeights.ddrCellCycle),
          apoptosis: clampW(ev.pathwayWeights.apoptosis),
          immuneTme: clampW(ev.pathwayWeights.immuneTme),
          angiogenesis: clampW(ev.pathwayWeights.angiogenesis),
          metabolismFerroptosis: clampW(ev.pathwayWeights.metabolismFerroptosis),
          epigenetics: clampW(ev.pathwayWeights.epigenetics),
          cscWntNotch: clampW(ev.pathwayWeights.cscWntNotch),
          nfkbInflammation: clampW(ev.pathwayWeights.nfkbInflammation),
        },
        rubricScores: {
          targetEngagement: clamp100(ev.targetEngagementScore),
          selectivityIndex: clamp100(ev.selectivityIndexScore),
          bioavailability: clamp100(ev.bioavailabilityScore),
          resistanceBarrier: clamp100(ev.resistanceBarrierScore),
          clinicalPlausibility: clamp100(ev.clinicalPlausibilityScore),
          compositeScore: clamp100(ev.overallCompositeScore),
        },
        isCustom: true,
      };

      onAddCustomHypothesis(created);
      setActiveHypId(id);
      setLastAiCritique({
        critique: ev.mechanisticCritique,
        bottlenecks: ev.keyBottlenecks || [],
        partners: ev.recommendedSynergyPartners || [],
      });
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Failed to score hypothesis."
      );
    } finally {
      setIsScoringAi(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Exploratory & Hypothetical Modality Scorer & Sensitivity Bench */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Exploratory & Hypothetical Modality Scoring Bench
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Calibrate biophysical rubric scores (0–100) and inject frontier interventions into high-probability reversal runs
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRunHighProbabilitySolver(true)}
                className="px-3.5 py-2 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Run High-Probability Reversal Solver
              </button>
            </div>

            {/* Selector list of exploratory modalities */}
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {exploratoryAgents.map((agent) => {
                const isSelectedInRegimen = selectedIds.includes(agent.id);
                const isInspected = activeAgent?.id === agent.id;
                return (
                  <div
                    key={agent.id}
                    onClick={() => setActiveHypId(agent.id)}
                    className={`p-3 rounded-lg border cursor-pointer transition-colors flex flex-col justify-between gap-2 ${
                      isInspected
                        ? "border-sky-600 bg-sky-50/40"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 leading-snug">
                          {agent.name}
                        </span>
                        <span className="font-mono text-xs tabular-nums font-bold text-sky-700 shrink-0">
                          {agent.rubricScores.compositeScore}/100
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                        {agent.mechanismSummary}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                      <span className="font-mono text-slate-500">
                        EC50 {agent.ec50MicroMolar} μM · BBB{" "}
                        {Math.round(agent.bbbPenetration * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleAgent(agent.id);
                        }}
                        className={`px-2.5 py-1 rounded font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isSelectedInRegimen
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                        }`}
                      >
                        {isSelectedInRegimen ? "In Active Formula" : "Add to Formula"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Active Hypothesis 5-Axis Rubric Calibration Sliders */}
            {activeAgent && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-900">
                      Rubric Sensitivity Calibration: {activeAgent.name}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Adjusting rubric confidence directly scales simulated target inhibition potency in the ODE solver
                    </p>
                  </div>
                  <div className="font-mono text-sm tabular-nums font-bold text-sky-800">
                    Composite: {activeAgent.rubricScores.compositeScore} / 100
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {(
                    [
                      ["targetEngagement", "Target Engagement"],
                      ["selectivityIndex", "Tumor Selectivity (TI)"],
                      ["bioavailability", "Delivery & Bioavailability"],
                      ["resistanceBarrier", "Resistance Escape Barrier"],
                      ["clinicalPlausibility", "Translational Plausibility"],
                    ] as const
                  ).map(([field, label]) => (
                    <div key={field}>
                      <div className="flex justify-between text-slate-600 mb-1">
                        <span>{label}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {activeAgent.rubricScores[field]}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={99}
                        value={activeAgent.rubricScores[field]}
                        onChange={(e) =>
                          handleSliderChange(field, Number(e.target.value))
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {lastAiCritique && (
            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
              <div className="font-semibold text-slate-900">
                Computational Biophysical Evaluation
              </div>
              <p className="text-slate-700 leading-relaxed">
                {lastAiCritique.critique}
              </p>
              {lastAiCritique.bottlenecks.length > 0 && (
                <p className="text-amber-800">
                  <strong>Delivery / PK Bottlenecks:</strong>{" "}
                  {lastAiCritique.bottlenecks.join(" · ")}
                </p>
              )}
              {lastAiCritique.partners.length > 0 && (
                <p className="text-sky-800">
                  <strong>Predicted Synergy Partners:</strong>{" "}
                  {lastAiCritique.partners.join(" · ")}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right: Design & Score Custom Hypothetical Anti-Cancer Construct */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            {/* High-Fidelity Isometric Molecular Docking Visual with Mandatory Fallback */}
            <div className="relative w-full h-40 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 mb-4">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/phytochemical_molecular_docking_1796858530354.jpg"
                  alt="Isometric phytochemical crystal and kinase pocket molecular docking visualization"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-600 gap-2 text-xs font-mono">
                  <FlaskConical className="w-4 h-4 text-sky-700" />
                  <span>Molecular Docking Structure Stage</span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/25 to-transparent flex items-end p-3.5">
                <div>
                  <p className="text-[11px] font-mono text-sky-200">
                    De Novo & Phytochemical-Hybrid Construct Studio
                  </p>
                  <h4 className="text-sm font-semibold text-white">
                    Synthesize & Score Custom Hypothetical Agent
                  </h4>
                </div>
              </div>
            </div>

            <form onSubmit={handleCreateAndScoreWithGemini} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Hypothetical Construct Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Chemical / Biologic Class
                  </label>
                  <input
                    type="text"
                    value={modalityClass}
                    onChange={(e) => setModalityClass(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Tumor Targeting Vector
                  </label>
                  <input
                    type="text"
                    value={deliveryVector}
                    onChange={(e) => setDeliveryVector(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Proposed Molecular Mechanism & Target Pathways
                </label>
                <textarea
                  rows={4}
                  required
                  value={mechanismDesc}
                  onChange={(e) => setMechanismDesc(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600 leading-relaxed"
                />
              </div>

              {aiError && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-xs">
                  {aiError}
                </div>
              )}

              <button
                type="submit"
                disabled={isScoringAi}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
              >
                {isScoringAi ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Scoring Biophysical Plausibility & Pathways...
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    Score Construct & Inject into Active Simulation
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            Evaluates target engagement, selectivity window, BBB permeability, and 10-hallmark inhibition weights via server-side Gemini scientific schema calibration.
          </p>
        </div>
      </div>
    </div>
  );
};
