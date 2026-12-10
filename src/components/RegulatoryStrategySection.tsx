import React, { useMemo, useState } from "react";
import { REGULATORY_DISCREPANCY_CASES } from "../data/oncologyAtlas";
import { evaluateEsmoMcbsAndWithdrawalRisk } from "../engine/tumorSimulator";

interface RegulatoryStrategySectionProps {
  onSimulateRegulatoryCase: (
    cancerId: string,
    agentIds: string[],
    notice: string
  ) => void;
}

const HARMONIZATION_DIRECTIVES = [
  {
    index: "01",
    title: "Explicit Justification Protocols in Guideline Updates",
    body: "When an indication undergoes post-marketing withdrawal in one major regulatory jurisdiction (e.g., US FDA), specialized academic societies (JSCO, JSH, JLCS, JBCS) should publish transparent subgroup and toxicity rationales whenever retaining GRADE A–C clinical preference.",
  },
  {
    index: "02",
    title: "Universal ESMO-MCBS Benefit Stratification",
    body: "Embed standardized ESMO-Magnitude of Clinical Benefit Scale thresholds (Curative A–B / Non-Curative 4–5 = Substantial Benefit; C / ≤2 = Low Benefit) into accelerated pathway reviews to flag fragile single-arm surrogate approvals early.",
  },
  {
    index: "03",
    title: "Pre-Approval Confirmatory Trial Enrollment Mandates",
    body: "Require randomized confirmatory trials powered for Overall Survival (OS) and Quality of Life (QoL) to be actively accruing prior to granting conditional or accelerated marketing authorization.",
  },
  {
    index: "04",
    title: "Regulatory, Guideline & NHI Reimbursement Alignment",
    body: "Bridge the structural separation between PMDA regulatory licensing, Japanese National Health Insurance (NHI) reimbursement, and academic society guidelines to prevent prolonged clinical exposure to unconfirmed regimens.",
  },
];

export const RegulatoryStrategySection: React.FC<
  RegulatoryStrategySectionProps
> = ({ onSimulateRegulatoryCase }) => {
  // Interactive ESMO-MCBS & Accelerated Approval Durability Parameters
  const [setting, setSetting] = useState<"NON_CURATIVE" | "CURATIVE_ADJUVANT">(
    "NON_CURATIVE"
  );
  const [endpointType, setEndpointType] = useState<
    "SINGLE_ARM_ORR" | "RANDOMIZED_PFS" | "RANDOMIZED_OS"
  >("RANDOMIZED_PFS");
  const [hazardRatio, setHazardRatio] = useState<number>(0.64);
  const [orrPct, setOrrPct] = useState<number>(41);
  const [severeOrganToxicityFlag, setSevereOrganToxicityFlag] =
    useState<boolean>(false);
  const [confirmatoryPreInitiated, setConfirmatoryPreInitiated] =
    useState<boolean>(true);
  const [biomarkerEnrichedSubgroup, setBiomarkerEnrichedSubgroup] =
    useState<boolean>(true);

  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    REGULATORY_DISCREPANCY_CASES[0].id
  );

  const evaluation = useMemo(
    () =>
      evaluateEsmoMcbsAndWithdrawalRisk({
        setting,
        endpointType,
        hazardRatio,
        orrPct,
        severeOrganToxicityFlag,
        confirmatoryPreInitiated,
        biomarkerEnrichedSubgroup,
      }),
    [
      setting,
      endpointType,
      hazardRatio,
      orrPct,
      severeOrganToxicityFlag,
      confirmatoryPreInitiated,
      biomarkerEnrichedSubgroup,
    ]
  );

  const activeCase =
    REGULATORY_DISCREPANCY_CASES.find((c) => c.id === selectedCaseId) ||
    REGULATORY_DISCREPANCY_CASES[0];

  const benefitTone =
    evaluation.magnitudeLabel === "Substantial Clinical Benefit"
      ? "text-emerald-700"
      : evaluation.magnitudeLabel === "Moderate Benefit"
      ? "text-amber-700"
      : "text-rose-700";

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 5 Cols: ESMO-MCBS & Confirmatory Survival Durability Calculator */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <div className="text-xs font-mono text-slate-500">
                1992–2022 Empirical Accelerated Approval Cohort Model
              </div>
              <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                ESMO-MCBS & Post-Marketing Durability Evaluator
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Clinical Setting
                  </label>
                  <select
                    value={setting}
                    onChange={(e) =>
                      setSetting(
                        e.target.value as "NON_CURATIVE" | "CURATIVE_ADJUVANT"
                      )
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  >
                    <option value="NON_CURATIVE">
                      Non-Curative / Metastatic (1–5)
                    </option>
                    <option value="CURATIVE_ADJUVANT">
                      Curative / Adjuvant (A–C)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Primary Approval Endpoint
                  </label>
                  <select
                    value={endpointType}
                    onChange={(e) =>
                      setEndpointType(
                        e.target.value as
                          | "SINGLE_ARM_ORR"
                          | "RANDOMIZED_PFS"
                          | "RANDOMIZED_OS"
                      )
                    }
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                  >
                    <option value="SINGLE_ARM_ORR">
                      Single-Arm Surrogate ORR
                    </option>
                    <option value="RANDOMIZED_PFS">
                      Randomized Surrogate PFS / IDFS
                    </option>
                    <option value="RANDOMIZED_OS">
                      Randomized Overall Survival (OS)
                    </option>
                  </select>
                </div>
              </div>

              {endpointType !== "SINGLE_ARM_ORR" ? (
                <div>
                  <div className="flex justify-between text-slate-700 mb-1">
                    <span className="font-medium">
                      Confirmatory Hazard Ratio (HR)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      HR {hazardRatio.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.38}
                    max={1.15}
                    step={0.01}
                    value={hazardRatio}
                    onChange={(e) => setHazardRatio(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </div>
              ) : (
                <div>
                  <div className="flex justify-between text-slate-700 mb-1">
                    <span className="font-medium">
                      Single-Arm Objective Response Rate (ORR)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {orrPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={80}
                    step={1}
                    value={orrPct}
                    onChange={(e) => setOrrPct(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </div>
              )}

              {/* Binary Regulatory Predictors */}
              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200/80 rounded-lg cursor-pointer">
                  <span className="text-slate-700">
                    Confirmatory Phase III Pre-Initiated Before Approval
                  </span>
                  <input
                    type="checkbox"
                    checked={confirmatoryPreInitiated}
                    onChange={(e) =>
                      setConfirmatoryPreInitiated(e.target.checked)
                    }
                    className="accent-sky-600 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200/80 rounded-lg cursor-pointer">
                  <span className="text-slate-700">
                    Late Organ DLT Signal (e.g., Hepatic VOD 8.7× or Severe ILD)
                  </span>
                  <input
                    type="checkbox"
                    checked={severeOrganToxicityFlag}
                    onChange={(e) =>
                      setSevereOrganToxicityFlag(e.target.checked)
                    }
                    className="accent-sky-600 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200/80 rounded-lg cursor-pointer">
                  <span className="text-slate-700">
                    Enriched Regional Driver Subgroup (e.g., Asian EGFR+ Cohort)
                  </span>
                  <input
                    type="checkbox"
                    checked={biomarkerEnrichedSubgroup}
                    onChange={(e) =>
                      setBiomarkerEnrichedSubgroup(e.target.checked)
                    }
                    className="accent-sky-600 w-4 h-4"
                  />
                </label>
              </div>
            </div>

            {/* Computed ESMO-MCBS & Regional Retention Readouts */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                <div className="text-[11px] text-slate-500">ESMO-MCBS</div>
                <div className="text-lg font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                  Grade {evaluation.esmoGrade}
                </div>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                <div className="text-[11px] text-slate-500">
                  US Withdrawal Risk
                </div>
                <div className="text-lg font-mono font-bold tabular-nums text-rose-700 mt-0.5">
                  {evaluation.usWithdrawalRiskPct}%
                </div>
              </div>

              <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                <div className="text-[11px] text-slate-500">
                  JP Guideline Retain
                </div>
                <div className="text-lg font-mono font-bold tabular-nums text-sky-700 mt-0.5">
                  {evaluation.japanGuidelineRetentionProbPct}%
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-xs space-y-1">
            <div className={`font-semibold ${benefitTone}`}>
              ● {evaluation.magnitudeLabel}
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {evaluation.policySummary}
            </p>
          </div>
        </div>

        {/* Right 7 Cols: US FDA / NCCN vs. Japanese PMDA & Specialized Society (JSH, JLCS, JBCS, JSCO) Discrepancy Matrix */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  57% (4 of 7) US-Withdrawn Indications Retained in Japanese GRADE Guidelines
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  US FDA / NCCN vs. Japan PMDA & Society Guideline Discrepancy Cases
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-500">
                JSH · JLCS · JBCS · PMDA Sakigake
              </span>
            </div>

            {/* Interactive Case Selector Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {REGULATORY_DISCREPANCY_CASES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedCaseId(item.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    selectedCaseId === item.id
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {item.agentOrRegimen.split(" (")[0]} ({item.japaneseSociety})
                </button>
              ))}
            </div>

            {/* Selected Discrepancy Case Detailed Inspection */}
            <div className="p-4 border border-slate-200 rounded-lg space-y-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-slate-500">
                    {activeCase.modalityAndTarget} · {activeCase.indication}
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {activeCase.agentOrRegimen}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSimulateRegulatoryCase(
                      activeCase.cancerArchetypeId,
                      activeCase.linkedAgentIds,
                      `Loaded ${activeCase.agentOrRegimen} regulatory benchmark into ${activeCase.indication} Digital Twin.`
                    )
                  }
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Simulate Regimen in Twin
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-1">
                  <div className="font-semibold text-slate-900">
                    Initial Surrogate Basis
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {activeCase.initialSurrogateEndpoint}
                  </p>
                </div>

                <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg space-y-1">
                  <div className="font-semibold text-slate-900">
                    Confirmatory Trial Readout
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {activeCase.confirmatoryTrialResult}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 border border-rose-200 bg-rose-50/40 rounded-lg space-y-1">
                  <div className="font-semibold text-rose-900">
                    US FDA & NCCN Alignment
                  </div>
                  <p className="text-[11px] text-rose-950/80 leading-relaxed">
                    {activeCase.usFdaAndNccnStatus}
                  </p>
                </div>

                <div className="p-3 border border-sky-200 bg-sky-50/40 rounded-lg space-y-1">
                  <div className="font-semibold text-sky-900">
                    Japan ({activeCase.japaneseSociety}) & PMDA / NHI Status
                  </div>
                  <p className="text-[11px] text-sky-950/80 leading-relaxed">
                    {activeCase.japaneseGuidelineGrade}
                  </p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1">
                <div className="text-[11px] font-mono text-slate-600">
                  <strong>ESMO-MCBS Tier:</strong>{" "}
                  {activeCase.esmoMcbsClassification}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">
                    Structural Divergence Analysis:
                  </strong>{" "}
                  {activeCase.regulatoryDivergenceAnalysis}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
            In the United States, FDA accelerated withdrawal rapidly triggers NCCN delisting and payer coverage updates; in Japan, PMDA regulatory licensing, National Health Insurance (NHI) pricing, and academic society GRADE (A–D) recommendations operate via independent review cycles.
          </div>
        </div>
      </div>

      {/* 4 Strategic International Harmonization Directives */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono text-slate-500">
              Evidence-Based Regulatory Science Recommendations
            </div>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              Strategic Harmonization Directives for Post-Marketing Oncology Governance
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {HARMONIZATION_DIRECTIVES.map((item) => (
            <div
              key={item.index}
              className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg space-y-1.5 text-xs"
            >
              <div className="font-mono text-[11px] font-semibold text-sky-700">
                Directive {item.index}
              </div>
              <div className="font-semibold text-slate-900 leading-snug">
                {item.title}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
