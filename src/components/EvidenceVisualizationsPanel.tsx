import React, { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { PATHWAY_NODES } from "../data/oncologyAtlas";
import {
  PrimaryEndpointCategory,
  PUBLISHED_EVIDENCE_RECORDS,
  PublishedDrugEvidenceRecord,
  REGULATORY_TIMELINE_EVENTS,
  RegulatoryTimelineMilestone,
} from "../data/publishedEvidenceData";
import { PathwayKey } from "../types/oncology";

interface EvidenceVisualizationsPanelProps {
  selectedDrugId: string;
  onSelectDrugId: (id: string) => void;
}

export const EvidenceVisualizationsPanel: React.FC<
  EvidenceVisualizationsPanelProps
> = ({ selectedDrugId, onSelectDrugId }) => {
  const [endpointFilter, setEndpointFilter] = useState<
    PrimaryEndpointCategory | "ALL"
  >("ALL");
  const [activeTimelineId, setActiveTimelineId] = useState<string>(
    REGULATORY_TIMELINE_EVENTS[REGULATORY_TIMELINE_EVENTS.length - 1].id
  );
  const [agencyFilter, setAgencyFilter] = useState<
    "ALL" | "FDA" | "EMA" | "FDA & EMA"
  >("ALL");
  const [activePathwayKey, setActivePathwayKey] = useState<PathwayKey | null>(
    null
  );

  const filteredMapRecords = useMemo(() => {
    if (endpointFilter === "ALL") return PUBLISHED_EVIDENCE_RECORDS;
    return PUBLISHED_EVIDENCE_RECORDS.filter(
      (r) => r.primaryEndpoint === endpointFilter
    );
  }, [endpointFilter]);

  const activeRecord: PublishedDrugEvidenceRecord = useMemo(() => {
    return (
      PUBLISHED_EVIDENCE_RECORDS.find((r) => r.id === selectedDrugId) ||
      PUBLISHED_EVIDENCE_RECORDS[0]
    );
  }, [selectedDrugId]);

  const filteredTimelineEvents = useMemo(() => {
    if (agencyFilter === "ALL") return REGULATORY_TIMELINE_EVENTS;
    return REGULATORY_TIMELINE_EVENTS.filter((e) =>
      e.agency.includes(agencyFilter === "FDA & EMA" ? "FDA & EMA" : agencyFilter)
    );
  }, [agencyFilter]);

  const activeTimelineEvent: RegulatoryTimelineMilestone = useMemo(() => {
    return (
      filteredTimelineEvents.find((e) => e.id === activeTimelineId) ||
      filteredTimelineEvents[filteredTimelineEvents.length - 1] ||
      REGULATORY_TIMELINE_EVENTS[0]
    );
  }, [filteredTimelineEvents, activeTimelineId]);

  // Active biological pathways referenced across published records
  const activePathwayNodes = useMemo(() => {
    const usedKeys = new Set<PathwayKey>();
    for (const rec of PUBLISHED_EVIDENCE_RECORDS) {
      for (const k of rec.pathwayTargets) {
        usedKeys.add(k);
      }
    }
    return PATHWAY_NODES.filter((node) => usedKeys.has(node.key));
  }, []);

  // SVG Evidence Map Geometry
  const mapLeft = 72;
  const mapRight = 836;
  const mapTop = 28;
  const mapBottom = 356;
  const mapWidth = mapRight - mapLeft;
  const mapHeight = mapBottom - mapTop;

  const xToPx = (valPct: number) => {
    const clamped = Math.max(0, Math.min(68, valPct));
    return mapLeft + (clamped / 68) * mapWidth;
  };

  const yToPx = (score: number) => {
    const clamped = Math.max(20, Math.min(100, score));
    return mapBottom - ((clamped - 20) / 80) * mapHeight;
  };

  return (
    <div className="space-y-8">
      {/* 1. EVIDENCE MAP: EVIDENCE STRENGTH VS PUBLISHED EFFECT MAGNITUDE */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
              <span>Empirical Evidence Map</span>
              <span aria-hidden="true">·</span>
              <span>95% Confidence & Uncertainty Error Bars Shown</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Evidence Strength Score vs. Standardized Effect Magnitude
            </h3>
            <p className="text-xs text-slate-600 max-w-3xl">
              Horizontal bars denote published 95% confidence interval uncertainty; vertical bars denote methodological uncertainty (censoring, open-label design, crossover, or single-arm sample size). Click any point or numeric value to verify its published source.
            </p>
          </div>

          {/* Interactive Endpoint Filter Segmented Control */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                ["ALL", "All Endpoints"],
                ["Overall Survival (OS)", "Overall Survival"],
                ["Progression-Free Survival (PFS)", "PFS"],
                ["Objective Response Rate (ORR)", "ORR"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEndpointFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  endpointFilter === key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Non-Hue-Only Legend */}
        <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 pb-2 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-medium text-emerald-700">
              ● Positive Primary & Confirmatory Outcome
            </span>
            <span className="font-medium text-amber-700">
              ▲ Mixed / Surrogate PFS-OS Dissociation
            </span>
            <span className="font-medium text-rose-700">
              ✖ Negative Confirmatory / Indication Withdrawn
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">
            Crosshairs = ±95% CI & Methodological Uncertainty Bounds
          </span>
        </div>

        {/* SVG Coordinate Viewport */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 404"
            className="w-full min-w-[680px] h-auto select-none cursor-crosshair"
            role="img"
            aria-label="Scatter plot of oncology drug evidence strength against standardized published effect size with 95% confidence error bars"
          >
            {/* Evidentiary Tier Shaded Reference Zones */}
            <rect
              x={mapLeft}
              y={yToPx(100)}
              width={mapWidth}
              height={yToPx(80) - yToPx(100)}
              fill="#F0F9FF"
              opacity="0.55"
            />
            <text
              x={mapRight - 8}
              y={yToPx(97)}
              textAnchor="end"
              className="fill-sky-800 text-[10px] font-mono"
            >
              Randomized OS / Confirmed Tier (80–100)
            </text>

            <rect
              x={mapLeft}
              y={yToPx(50)}
              width={mapWidth}
              height={yToPx(20) - yToPx(50)}
              fill="#FFF1F2"
              opacity="0.45"
            />
            <text
              x={mapRight - 8}
              y={yToPx(25)}
              textAnchor="end"
              className="fill-rose-800 text-[10px] font-mono"
            >
              Failed Confirmatory / Withdrawn Zone (&lt;50)
            </text>

            {/* Horizontal Grid Lines (Evidence Score 20..100) */}
            {[20, 40, 60, 80, 100].map((scoreTick) => {
              const py = yToPx(scoreTick);
              return (
                <g key={scoreTick}>
                  <line
                    x1={mapLeft}
                    y1={py}
                    x2={mapRight}
                    y2={py}
                    stroke="#E2E8F0"
                    strokeDasharray={scoreTick === 20 ? undefined : "3 3"}
                  />
                  <text
                    x={mapLeft - 10}
                    y={py + 4}
                    textAnchor="end"
                    className="fill-slate-500 text-[11px] font-mono"
                  >
                    {scoreTick}
                  </text>
                </g>
              );
            })}

            {/* Vertical Grid Lines (Standardized Effect 0..60%) */}
            {[0, 15, 30, 45, 60].map((effTick) => {
              const px = xToPx(effTick);
              return (
                <g key={effTick}>
                  <line
                    x1={px}
                    y1={mapTop}
                    x2={px}
                    y2={mapBottom}
                    stroke="#E2E8F0"
                    strokeDasharray={effTick === 0 ? undefined : "3 3"}
                  />
                  <text
                    x={px}
                    y={mapBottom + 18}
                    textAnchor="middle"
                    className="fill-slate-500 text-[11px] font-mono"
                  >
                    {effTick}%
                  </text>
                </g>
              );
            })}

            {/* Axis Titles */}
            <text
              x={(mapLeft + mapRight) / 2}
              y={396}
              textAnchor="middle"
              className="fill-slate-700 text-[11px] font-semibold"
            >
              Standardized Published Effect Magnitude (Relative Hazard Reduction 1 − HR or Normalized ORR %)
            </text>
            <text
              x={18}
              y={(mapTop + mapBottom) / 2}
              textAnchor="middle"
              transform={`rotate(-90 18 ${(mapTop + mapBottom) / 2})`}
              className="fill-slate-700 text-[11px] font-semibold"
            >
              Evidence Strength Score (0–100)
            </text>

            {/* Plot Each Drug with Uncertainty Crosshairs & Shape Glyphs */}
            {filteredMapRecords.map((rec) => {
              const cx = xToPx(rec.standardizedEffectMagnitudePct);
              const cy = yToPx(rec.evidenceStrengthScore);
              const xLow = xToPx(
                rec.standardizedEffectMagnitudePct -
                  rec.standardizedEffectUncertaintyPct
              );
              const xHigh = xToPx(
                rec.standardizedEffectMagnitudePct +
                  rec.standardizedEffectUncertaintyPct
              );
              const yHigh = yToPx(
                rec.evidenceStrengthScore + rec.evidenceUncertaintyHalfWidth
              );
              const yLow = yToPx(
                rec.evidenceStrengthScore - rec.evidenceUncertaintyHalfWidth
              );
              const isSelected = rec.id === activeRecord.id;

              const strokeColor =
                rec.resultOutcome === "Positive"
                  ? "#047857"
                  : rec.resultOutcome === "Mixed"
                  ? "#B45309"
                  : "#BE123C";
              const fillColor =
                rec.resultOutcome === "Positive"
                  ? "#10B981"
                  : rec.resultOutcome === "Mixed"
                  ? "#F59E0B"
                  : "#F43F5E";

              const shortDrug = rec.drugName
                .replace(" Monotherapy", "")
                .split(" (")[0]
                .slice(0, 24);

              return (
                <g
                  key={rec.id}
                  onClick={() => onSelectDrugId(rec.id)}
                  className="cursor-pointer"
                >
                  {/* 95% CI & Evidence Uncertainty Error Crosshairs */}
                  <line
                    x1={xLow}
                    y1={cy}
                    x2={xHigh}
                    y2={cy}
                    stroke={isSelected ? "#0284C7" : "#94A3B8"}
                    strokeWidth={isSelected ? 2 : 1.25}
                  />
                  <line
                    x1={xLow}
                    y1={cy - 4}
                    x2={xLow}
                    y2={cy + 4}
                    stroke={isSelected ? "#0284C7" : "#94A3B8"}
                    strokeWidth={1.25}
                  />
                  <line
                    x1={xHigh}
                    y1={cy - 4}
                    x2={xHigh}
                    y2={cy + 4}
                    stroke={isSelected ? "#0284C7" : "#94A3B8"}
                    strokeWidth={1.25}
                  />
                  <line
                    x1={cx}
                    y1={yHigh}
                    x2={cx}
                    y2={yLow}
                    stroke={isSelected ? "#0284C7" : "#94A3B8"}
                    strokeWidth={isSelected ? 2 : 1.25}
                  />

                  {/* Selection Halo */}
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={14}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth={2}
                    />
                  )}

                  {/* Non-Hue-Only Outcome Shape */}
                  {rec.resultOutcome === "Positive" && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 7.5 : 6}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={1.75}
                    />
                  )}
                  {rec.resultOutcome === "Mixed" && (
                    <polygon
                      points={`${cx},${cy - 8} ${cx - 7.5},${cy + 6} ${
                        cx + 7.5
                      },${cy + 6}`}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={1.75}
                    />
                  )}
                  {rec.resultOutcome === "Negative" && (
                    <g stroke={strokeColor} strokeWidth={2.6}>
                      <line x1={cx - 6} y1={cy - 6} x2={cx + 6} y2={cy + 6} />
                      <line x1={cx - 6} y1={cy + 6} x2={cx + 6} y2={cy - 6} />
                    </g>
                  )}

                  {/* Drug Label */}
                  <text
                    x={cx + 10}
                    y={cy - 7}
                    className={`text-[10.5px] ${
                      isSelected
                        ? "fill-slate-950 font-bold"
                        : "fill-slate-700 font-medium"
                    }`}
                  >
                    {shortDrug}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Point Source-Linked Quantitative Readout Bar */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className="font-semibold text-slate-900">
                {activeRecord.pivotalTrialName}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeRecord.phase}</span>
              <span aria-hidden="true">·</span>
              <span>{activeRecord.primaryEndpoint}</span>
            </div>
            <div className="text-sm font-bold text-slate-900">
              {activeRecord.drugName}
            </div>
            <div className="text-xs text-slate-600">
              {activeRecord.indication}
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Evidence Strength (±Uncertainty)
              </div>
              <a
                href={activeRecord.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-base font-mono font-bold tabular-nums text-sky-700 hover:underline"
              >
                <span>
                  {activeRecord.evidenceStrengthScore} ±{" "}
                  {activeRecord.evidenceUncertaintyHalfWidth} / 100
                </span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {activeRecord.primarySource.label}
              </div>
            </div>

            <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Published Effect & 95% CI
              </div>
              <a
                href={activeRecord.primarySource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-sm font-mono font-bold tabular-nums text-slate-900 hover:text-sky-700 hover:underline"
              >
                <span>
                  {activeRecord.primaryEndpoint ===
                  "Objective Response Rate (ORR)"
                    ? `${activeRecord.effectPointEstimate.toFixed(1)}%`
                    : `HR ${activeRecord.effectPointEstimate.toFixed(2)}`}{" "}
                  ({activeRecord.effectCi95Lower.toFixed(2)}–
                  {activeRecord.effectCi95Upper.toFixed(2)})
                </span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Primary endpoint 95% bounds
              </div>
            </div>

            <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Sample Size & 2nd Confirmation
              </div>
              <a
                href={activeRecord.confirmatorySecondSource.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-base font-mono font-bold tabular-nums text-sky-700 hover:underline"
              >
                <span>N = {activeRecord.sampleSizeN.toLocaleString()}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                {activeRecord.confirmatorySecondSource.label}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. TIMELINE OF FDA / EMA APPROVALS & INDICATION WITHDRAWALS */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
              <span>Regulatory Lifecycle Chronology</span>
              <span aria-hidden="true">·</span>
              <span>Dual-Confirmed FDA, EMA & Confirmatory Trial Actions</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Timeline of Approvals, Confirmatory Conversions & Indication Withdrawals
            </h3>
            <p className="text-xs text-slate-600 max-w-3xl">
              Tracks post-marketing indication withdrawals and ODAC confirmatory challenges alongside OS-verified traditional conversions. Every milestone links to two independent regulatory or peer-reviewed sources.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(["ALL", "FDA", "EMA", "FDA & EMA"] as const).map((ag) => (
              <button
                key={ag}
                type="button"
                onClick={() => setAgencyFilter(ag)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  agencyFilter === ag
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {ag === "ALL" ? "All Regulators" : ag}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive SVG Chronological Axis */}
        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 230"
            className="w-full min-w-[680px] h-auto select-none"
            role="img"
            aria-label="Chronological timeline of oncology drug approvals and indication withdrawals"
          >
            {/* Central Time Baseline */}
            <line
              x1={56}
              y1={115}
              x2={834}
              y2={115}
              stroke="#CBD5E1"
              strokeWidth={2}
            />
            <text
              x={56}
              y={24}
              className="fill-emerald-800 text-[10.5px] font-mono"
            >
              ▲ Upper Plane: Traditional & Confirmatory Survival Approvals
            </text>
            <text
              x={56}
              y={216}
              className="fill-rose-800 text-[10.5px] font-mono"
            >
              ▼ Lower Plane: Indication Withdrawals & Confirmatory Surrogate Failures
            </text>

            {filteredTimelineEvents.map((ev, idx) => {
              const count = Math.max(1, filteredTimelineEvents.length - 1);
              const px = 84 + (idx / count) * 716;
              const isApproval =
                ev.actionType === "Traditional / Confirmatory Approval" ||
                ev.actionType === "Accelerated / Conditional Approval";
              const py = isApproval
                ? idx % 2 === 0
                  ? 54
                  : 76
                : idx % 2 === 0
                ? 156
                : 178;
              const isSelected = ev.id === activeTimelineEvent.id;

              return (
                <g
                  key={ev.id}
                  onClick={() => setActiveTimelineId(ev.id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={px}
                    y1={115}
                    x2={px}
                    y2={py}
                    stroke={isSelected ? "#0284C7" : "#94A3B8"}
                    strokeWidth={isSelected ? 2 : 1.25}
                  />
                  {isSelected && (
                    <circle
                      cx={px}
                      cy={py}
                      r={12}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth={2}
                    />
                  )}
                  {isApproval ? (
                    <circle
                      cx={px}
                      cy={py}
                      r={6.5}
                      fill="#10B981"
                      stroke="#047857"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <rect
                      x={px - 6}
                      y={py - 6}
                      width={12}
                      height={12}
                      rx={2}
                      fill="#F43F5E"
                      stroke="#BE123C"
                      strokeWidth={1.5}
                    />
                  )}
                  <text
                    x={px}
                    y={isApproval ? py - 14 : py + 20}
                    textAnchor="middle"
                    className={`text-[10px] ${
                      isSelected
                        ? "fill-slate-950 font-bold"
                        : "fill-slate-700 font-medium"
                    }`}
                  >
                    {ev.drugName.split(" ")[0]}
                  </text>
                  <text
                    x={px}
                    y={115 + (isApproval ? 14 : -7)}
                    textAnchor="middle"
                    className="fill-slate-500 text-[9.5px] font-mono"
                  >
                    {ev.date.slice(0, 7)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Active Milestone Detail & Dual-Source Verification Card */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <a
                  href={activeTimelineEvent.primarySource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-semibold text-sky-700 hover:underline"
                >
                  {activeTimelineEvent.date}
                </a>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-800">
                  {activeTimelineEvent.agency}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    activeTimelineEvent.actionType.includes("Approval")
                      ? "font-semibold text-emerald-700"
                      : "font-semibold text-rose-700"
                  }
                >
                  {activeTimelineEvent.actionType.includes("Approval")
                    ? `● ${activeTimelineEvent.actionType}`
                    : `✖ ${activeTimelineEvent.actionType}`}
                </span>
              </div>
              <h4 className="text-sm font-bold text-slate-900">
                {activeTimelineEvent.drugName} — {activeTimelineEvent.indication}
              </h4>
            </div>

            <a
              href={activeTimelineEvent.metricSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold tabular-nums text-sky-800 bg-white border border-slate-200 px-3 py-1.5 rounded-lg hover:border-sky-400 whitespace-nowrap self-start"
            >
              <span>{activeTimelineEvent.metricSnapshot}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            <strong className="text-slate-800">Uncertainty & Regional Context:</strong>{" "}
            {activeTimelineEvent.uncertaintyNote}
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
            <a
              href={activeTimelineEvent.primarySource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 hover:underline font-medium"
            >
              <span>Primary Source: {activeTimelineEvent.primarySource.label}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <a
              href={activeTimelineEvent.secondSource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sky-700 hover:text-sky-900 hover:underline font-medium"
            >
              <span>
                Confirmatory 2nd Source: {activeTimelineEvent.secondSource.label}
              </span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>
      </div>

      {/* 3. BIOLOGICAL DRUG–PATHWAY NETWORK */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
              <span>Systems Pharmacology Bipartite Graph</span>
              <span aria-hidden="true">·</span>
              <span>Published Drug Mechanisms Mapped to Signaling Axes</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Network of Ranked Drugs and Biological Pathways
            </h3>
            <p className="text-xs text-slate-600 max-w-3xl">
              Select any drug node on the left or biological pathway hub on the right to isolate target engagement edges and inspect published source-linked survival and response metrics.
            </p>
          </div>

          {activePathwayKey && (
            <button
              type="button"
              onClick={() => setActivePathwayKey(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap self-start"
            >
              Clear Pathway Filter (
              {
                activePathwayNodes.find((p) => p.key === activePathwayKey)
                  ?.shortLabel
              }
              ) ×
            </button>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 880 470"
            className="w-full min-w-[680px] h-auto select-none"
            role="img"
            aria-label="Network diagram connecting ranked oncology drugs to their targeted biological signaling pathways"
          >
            {/* Column Headers */}
            <text
              x={36}
              y={22}
              className="fill-slate-500 text-[11px] font-mono font-semibold"
            >
              Published Trial Agents (Evidence Score)
            </text>
            <text
              x={844}
              y={22}
              textAnchor="end"
              className="fill-slate-500 text-[11px] font-mono font-semibold"
            >
              Biological Signaling & Hallmark Pathways
            </text>

            {/* Edges Connecting Drugs (Left) to Pathways (Right) */}
            {PUBLISHED_EVIDENCE_RECORDS.map((drug, dIdx) => {
              const dy = 50 + dIdx * 35;
              return drug.pathwayTargets.map((pwKey) => {
                const pIdx = activePathwayNodes.findIndex(
                  (n) => n.key === pwKey
                );
                if (pIdx === -1) return null;
                const py =
                  66 +
                  pIdx *
                    (360 / Math.max(1, activePathwayNodes.length - 1));

                const isHighlighted =
                  activePathwayKey !== null
                    ? activePathwayKey === pwKey
                    : drug.id === activeRecord.id;

                return (
                  <path
                    key={`${drug.id}-${pwKey}`}
                    d={`M 305 ${dy} C 455 ${dy}, 435 ${py}, 575 ${py}`}
                    fill="none"
                    stroke={isHighlighted ? "#0284C7" : "#E2E8F0"}
                    strokeWidth={isHighlighted ? 2.2 : 1.1}
                    opacity={isHighlighted ? 0.95 : 0.55}
                  />
                );
              });
            })}

            {/* Left Column: 12 Ranked Drug Nodes */}
            {PUBLISHED_EVIDENCE_RECORDS.map((drug, dIdx) => {
              const dy = 50 + dIdx * 35;
              const isDrugActive =
                drug.id === activeRecord.id ||
                (activePathwayKey !== null &&
                  drug.pathwayTargets.includes(activePathwayKey));

              return (
                <g
                  key={drug.id}
                  onClick={() => {
                    setActivePathwayKey(null);
                    onSelectDrugId(drug.id);
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={24}
                    y={dy - 13}
                    width={280}
                    height={26}
                    rx={6}
                    fill={isDrugActive ? "#F0F9FF" : "#FFFFFF"}
                    stroke={isDrugActive ? "#0284C7" : "#CBD5E1"}
                    strokeWidth={isDrugActive ? 1.6 : 1}
                  />
                  <text
                    x={34}
                    y={dy + 4}
                    className={`text-[11px] ${
                      isDrugActive
                        ? "fill-slate-950 font-semibold"
                        : "fill-slate-700"
                    }`}
                  >
                    {drug.drugName.split(" (")[0].slice(0, 29)}
                  </text>
                  <text
                    x={294}
                    y={dy + 4}
                    textAnchor="end"
                    className="fill-sky-700 text-[10.5px] font-mono font-semibold"
                  >
                    {drug.evidenceStrengthScore}/100
                  </text>
                </g>
              );
            })}

            {/* Right Column: Biological Pathway Nodes */}
            {activePathwayNodes.map((node, pIdx) => {
              const py =
                66 +
                pIdx *
                  (360 / Math.max(1, activePathwayNodes.length - 1));
              const connectedCount = PUBLISHED_EVIDENCE_RECORDS.filter((d) =>
                d.pathwayTargets.includes(node.key)
              ).length;
              const isPwActive =
                activePathwayKey === node.key ||
                (activePathwayKey === null &&
                  activeRecord.pathwayTargets.includes(node.key));

              return (
                <g
                  key={node.key}
                  onClick={() =>
                    setActivePathwayKey((prev) =>
                      prev === node.key ? null : node.key
                    )
                  }
                  className="cursor-pointer"
                >
                  <rect
                    x={576}
                    y={py - 18}
                    width={278}
                    height={36}
                    rx={7}
                    fill={isPwActive ? "#0F172A" : "#F8FAFC"}
                    stroke={isPwActive ? "#0284C7" : "#CBD5E1"}
                    strokeWidth={isPwActive ? 1.8 : 1}
                  />
                  <text
                    x={588}
                    y={py - 2}
                    className={`text-[11px] font-semibold ${
                      isPwActive ? "fill-white" : "fill-slate-900"
                    }`}
                  >
                    {node.shortLabel} ({connectedCount} agents)
                  </text>
                  <text
                    x={588}
                    y={py + 12}
                    className={`text-[9.5px] font-mono ${
                      isPwActive ? "fill-sky-300" : "fill-slate-500"
                    }`}
                  >
                    {node.keyGenes.slice(0, 4).join(" · ")}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Source-Linked Active Drug–Pathway Summary */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-semibold text-slate-900">
              {activeRecord.drugName} ({activeRecord.mechanismClass})
            </div>
            <div className="text-slate-600">
              Engaged Pathways:{" "}
              <span className="font-medium text-slate-800">
                {activeRecord.pathwayTargets
                  .map(
                    (k) =>
                      PATHWAY_NODES.find((n) => n.key === k)?.label || k
                  )
                  .join(" · ")}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={activeRecord.primarySource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-sky-700 hover:underline"
            >
              <span>{activeRecord.effectMetricLabel}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
