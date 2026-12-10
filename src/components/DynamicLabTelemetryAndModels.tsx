import React from "react";
import { Activity, FileText, TrendingUp } from "lucide-react";
import { LabEnvironmentState } from "../types/labEnvironment";
import {
  CancerTypeProfile,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";
import { RecordedExperimentEntry } from "./InteractiveScienceFloor";

interface DynamicLabTelemetryAndModelsProps {
  cancer: CancerTypeProfile;
  activeAgents: TherapeuticAgent[];
  simulation: SimulationSummary;
  labEnv: LabEnvironmentState;
  hypoxiaPct: number;
  tmbMutPerMb: number;
  liveMutationRate: number;
  reactionEfficiencyPct: number;
  recordedExperiments: RecordedExperimentEntry[];
}

export const DynamicLabTelemetryAndModels: React.FC<
  DynamicLabTelemetryAndModelsProps
> = ({
  cancer,
  activeAgents,
  simulation,
  labEnv,
  hypoxiaPct,
  tmbMutPerMb,
  liveMutationRate,
  reactionEfficiencyPct,
  recordedExperiments,
}) => {
  // Predictive Growth Model calculations driven by Nutrient Availability, pH, Temp & Mutation Drift
  const endPt = simulation.trajectory[simulation.trajectory.length - 1];
  const day90Pt =
    simulation.trajectory[Math.floor(simulation.trajectory.length * 0.25)] ||
    endPt;

  const nutrientScale = labEnv.nutrientAvailabilityPct / 75;
  const mutPressure = 1 + Math.max(0, liveMutationRate - 8) * 0.035;
  const netExpansionFactor = Math.max(
    0.25,
    nutrientScale * mutPressure * (1 - reactionEfficiencyPct / 210)
  );

  const proj30RadiusMm = Math.min(
    32,
    Math.max(
      1.8,
      Math.cbrt((day90Pt.totalVolumeCm3 * 1000 * 3) / (4 * Math.PI)) *
        (0.85 + netExpansionFactor * 0.28)
    )
  );
  const proj180RadiusMm = Math.min(
    35,
    Math.max(
      1.2,
      Math.cbrt((endPt.totalVolumeCm3 * 1000 * 3) / (4 * Math.PI)) *
        (0.8 + netExpansionFactor * 0.35)
    )
  );

  const normoxicShellPct = Math.max(
    12,
    Math.round(
      labEnv.nutrientAvailabilityPct * 0.65 * (1 - hypoxiaPct / 140)
    )
  );
  const hypoxicZonePct = Math.min(68, Math.round(hypoxiaPct * 0.85));
  const necroticEradicatedPct = Math.min(
    98,
    Math.round(
      simulation.completeReversalProbabilityPct * 0.65 +
        (reactionEfficiencyPct > 70 ? 18 : 6)
    )
  );

  // Automated Diagnostic Summary Parser (plain-language non-expert synthesis of research logs & lab run)
  const latestLog = recordedExperiments[0];
  const avgExtinctionFromLogs =
    recordedExperiments.length > 0
      ? recordedExperiments.reduce((a, b) => a + b.extinctionPct, 0) /
        recordedExperiments.length
      : simulation.completeReversalProbabilityPct;

  const diagnosticVerdict =
    simulation.completeReversalProbabilityPct >= 68
      ? "Strong Experimental Suppression"
      : simulation.completeReversalProbabilityPct >= 38
      ? "Partial Suppression with Resistant Persistence"
      : "Resistant Clonal Escape Observed";

  const phCommentary =
    labEnv.phLevel < 6.9
      ? `Acidic tumor microenvironment (pH ${labEnv.phLevel.toFixed(
          1
        )}) elevates pH-sensitive drug release but strains immune T-cell persistence.`
      : labEnv.phLevel > 7.5
      ? `Alkaline medium (pH ${labEnv.phLevel.toFixed(
          1
        )}) slows cleavage efficiency and stresses baseline membrane homeostasis.`
      : `Physiologic pH (${labEnv.phLevel.toFixed(
          1
        )}) supports stable enzymatic receptor turnover and balanced leukocyte homing.`;

  const thermalCommentary =
    labEnv.temperatureC >= 39.2
      ? `Elevated thermal energy (${labEnv.temperatureC.toFixed(
          1
        )}°C) accelerates protein denaturation and sensitizes cell membranes to cytotoxic payload lysis.`
      : `Thermal stage (${labEnv.temperatureC.toFixed(
          1
        )}°C) maintains baseline metabolic kinetics (${reactionEfficiencyPct.toFixed(
          1
        )}% target reaction efficiency).`;

  const shellColor = labEnv.highContrastCvd ? "#0072B2" : "#5cf08a";
  const hypColor = labEnv.highContrastCvd ? "#E69F00" : "#D97706";
  const necColor = labEnv.highContrastCvd ? "#009E73" : "#059669";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Predictive Growth Model Widget (6 Cols) */}
      <div
        className={`lg:col-span-6 p-5 rounded-xl border space-y-4 ${
          labEnv.highContrastCvd
            ? "bg-white border-slate-900"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Predictive Spatial Growth & Expansion Zone Model
            </h3>
          </div>
          <span className="font-mono text-xs tabular-nums text-slate-500">
            TMB {tmbMutPerMb.toFixed(1)} · Nutrients{" "}
            {labEnv.nutrientAvailabilityPct}%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          {/* Concentric Projected Spheroid Zone SVG */}
          <div className="sm:col-span-5 dk bg-[#070C15] border border-slate-800 rounded-lg p-3">
            <svg viewBox="0 0 180 155" className="w-full h-auto">
              {/* Outer Nutrient-Driven Expansion Frontier (180d) */}
              <circle
                cx="90"
                cy="78"
                r={Math.min(68, 22 + proj180RadiusMm * 1.4)}
                fill={shellColor}
                fillOpacity={0.14}
                stroke={shellColor}
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              {/* 30d Normoxic Proliferating Shell */}
              <circle
                cx="90"
                cy="78"
                r={Math.min(54, 16 + proj30RadiusMm * 1.25)}
                fill={shellColor}
                fillOpacity={0.22}
                stroke={shellColor}
                strokeWidth="1.5"
              />
              {/* Hypoxic Quiescent Transition Ring */}
              <circle
                cx="90"
                cy="78"
                r={Math.max(12, Math.min(38, (hypoxicZonePct / 100) * 44))}
                fill={hypColor}
                fillOpacity={0.28}
                stroke={hypColor}
                strokeWidth="1.4"
              />
              {/* Central Necrotic / Eradication Core */}
              <circle
                cx="90"
                cy="78"
                r={Math.max(6, (necroticEradicatedPct / 100) * 20)}
                fill={necColor}
                fillOpacity={0.65}
              />
              <text
                x="90"
                y="148"
                textAnchor="middle"
                className="fill-slate-300 text-[9px] font-mono"
              >
                Projected Envelope r={proj180RadiusMm.toFixed(1)}mm
              </text>
            </svg>
          </div>

          {/* Zone Breakdown Metrics */}
          <div className="sm:col-span-7 space-y-2.5 text-xs">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Proliferating Normoxic Margin</span>
                <span className="font-mono font-bold tabular-nums text-sky-700">
                  {normoxicShellPct}% activity
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Expansion sensitivity driven by {labEnv.nutrientAvailabilityPct}% extracellular nutrients &amp; {liveMutationRate.toFixed(1)} mut/Mb·d drift.
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Hypoxic Quiescent Buffer Ring</span>
                <span className="font-mono font-bold tabular-nums text-amber-700">
                  {hypoxicZonePct}% radius share
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Slow-cycling drug-tolerant persister reservoir under low pO₂.
              </div>
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex justify-between font-medium text-slate-700">
                <span>Projected Core Clearance / Necrosis</span>
                <span className="font-mono font-bold tabular-nums text-emerald-700">
                  {necroticEradicatedPct}% zone index
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                30d horizon r ≈ {proj30RadiusMm.toFixed(1)} mm → 365d r ≈{" "}
                {proj180RadiusMm.toFixed(1)} mm.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Automated Plain-Language Diagnostic Summary Panel (6 Cols) */}
      <div
        className={`lg:col-span-6 p-5 rounded-xl border flex flex-col justify-between gap-3 ${
          labEnv.highContrastCvd
            ? "bg-white border-slate-900"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-sky-700" />
              <h3 className="text-sm font-bold text-slate-900">
                Automated Plain-Language Diagnostic Briefing
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold text-sky-700">
              {diagnosticVerdict}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            In this <strong>{cancer.name.split(" (")[0]}</strong> experiment testing{" "}
            <strong>
              {activeAgents.map((a) => a.name.split(" (")[0]).join(" + ")}
            </strong>
            , the combined regimen achieves a{" "}
            <strong className="font-mono tabular-nums text-slate-900">
              {simulation.completeReversalProbabilityPct.toFixed(1)}%
            </strong>{" "}
            projected extinction score with a median non-progression window of{" "}
            <strong className="font-mono tabular-nums">
              {simulation.medianPfsDays} days
            </strong>
            . {phCommentary} {thermalCommentary}
          </p>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Activity className="w-3.5 h-3.5 text-sky-700" />
              Cross-Run Archive Insight ({recordedExperiments.length} Logged Runs)
            </div>
            <p className="leading-relaxed">
              Across {recordedExperiments.length || 1} archived runs in the persistent laboratory database, average extinction is{" "}
              <strong className="font-mono tabular-nums text-slate-900">
                {avgExtinctionFromLogs.toFixed(1)}%
              </strong>
              .{" "}
              {latestLog
                ? `Latest run (${latestLog.expId}) recorded: "${latestLog.keyFinding}"`
                : "Execute any station test or pipette bolus to stream new plain-language interpretations here."}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
          Observational Research Brief Only · Computed dynamically from in-silico ODE kinetics and persistent local lab logs. Never represents patient treatment or dosing advice.
        </p>
      </div>
    </div>
  );
};
