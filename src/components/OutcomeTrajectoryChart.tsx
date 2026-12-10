import React, { useState } from "react";
import { SimulationSummary } from "../types/oncology";

interface OutcomeTrajectoryChartProps {
  simulation: SimulationSummary;
  baselineSimulation?: SimulationSummary | null;
  cancerName: string;
}

type ChartMode = "VOLUME_KINETICS" | "SURVIVAL_IMMUNE" | "TOXICITY_PULSE";

export const OutcomeTrajectoryChart: React.FC<OutcomeTrajectoryChartProps> = ({
  simulation,
  baselineSimulation,
  cancerName,
}) => {
  const [mode, setMode] = useState<ChartMode>("VOLUME_KINETICS");
  const [logScale, setLogScale] = useState<boolean>(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const pts = simulation.trajectory;
  const basePts = baselineSimulation?.trajectory || null;
  const width = 760;
  const height = 290;
  const padL = 58;
  const padR = 24;
  const padT = 20;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xForDay = (day: number) => padL + (day / 365) * plotW;

  // Volume mapping (either log10 [1e-5 to 1000 cm³] or linear [0 to maxVol])
  const logMin = -5; // 10^-5 cm³ (complete eradication zone)
  const logMax = 3; // 10^3 = 1000 cm³
  const linearMax = Math.max(
    simulation.initialVolumeCm3 * 2.2,
    ...pts.map((p) => p.p90VolumeCm3 * 1.05),
    10
  );

  const yForVol = (vol: number) => {
    if (logScale) {
      const clamped = Math.max(1e-5, Math.min(1000, vol));
      const lv = Math.log10(clamped);
      const norm = (lv - logMin) / (logMax - logMin);
      return padT + plotH - norm * plotH;
    } else {
      const clamped = Math.max(0, Math.min(linearMax, vol));
      const norm = clamped / linearMax;
      return padT + plotH - norm * plotH;
    }
  };

  const yForPct = (pct: number) => {
    const norm = Math.max(0, Math.min(100, pct)) / 100;
    return padT + plotH - norm * plotH;
  };

  const yForTox = (grade: number) => {
    const norm = Math.max(0, Math.min(4.5, grade)) / 4.5;
    return padT + plotH - norm * plotH;
  };

  const buildPath = (getY: (idx: number) => number, sourcePts = pts) =>
    sourcePts
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${xForDay(p.day).toFixed(1)} ${getY(idx).toFixed(1)}`)
      .join(" ");

  // Confidence band polygon (p10 to p90)
  const confidencePolygon = [
    ...pts.map((p) => `${xForDay(p.day).toFixed(1)},${yForVol(p.p90VolumeCm3).toFixed(1)}`),
    ...[...pts]
      .reverse()
      .map((p) => `${xForDay(p.day).toFixed(1)},${yForVol(p.p10VolumeCm3).toFixed(1)}`),
  ].join(" ");

  const activePoint =
    hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : pts[pts.length - 1];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            365-Day Patient Digital Twin & 160-Cohort Monte Carlo Outcome Simulator
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {cancerName} · Coupled sensitive/resistant subclonal dynamics with inter-patient PK/PD variance band
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode("VOLUME_KINETICS")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === "VOLUME_KINETICS"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Tumor Kinetics
            </button>
            <button
              type="button"
              onClick={() => setMode("SURVIVAL_IMMUNE")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === "SURVIVAL_IMMUNE"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Kaplan-Meier & Immune
            </button>
            <button
              type="button"
              onClick={() => setMode("TOXICITY_PULSE")}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === "TOXICITY_PULSE"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              CTCAE Toxicity
            </button>
          </div>

          {mode === "VOLUME_KINETICS" && (
            <button
              type="button"
              onClick={() => setLogScale((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-mono font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {logScale ? "Scale: Log10 Clonogenic" : "Scale: Linear cm³"}
            </button>
          )}
        </div>
      </div>

      {/* SVG Telemetry Plot */}
      <div className="mt-4 relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[600px] cursor-crosshair select-none"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * width;
            const norm = Math.max(0, Math.min(1, (relX - padL) / plotW));
            const idx = Math.round(norm * (pts.length - 1));
            setHoverIdx(idx);
          }}
        >
          {/* X-axis day ticks */}
          {[0, 60, 120, 180, 240, 300, 365].map((d) => {
            const x = xForDay(d);
            return (
              <g key={d}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="#1f2624"
                  strokeWidth="1"
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  D{d}
                </text>
              </g>
            );
          })}

          {mode === "VOLUME_KINETICS" && (
            <>
              {/* Horizontal Y gridlines */}
              {(logScale
                ? [
                    { val: 100, label: "10² cm³" },
                    { val: 1, label: "1 cm³" },
                    { val: 0.01, label: "10⁻²" },
                    { val: 0.0005, label: "Cure <5e-4" },
                  ]
                : [0.25, 0.5, 0.75, 1.0].map((f) => ({
                    val: linearMax * f,
                    label: `${(linearMax * f).toFixed(0)} cm³`,
                  }))
              ).map((tick, idx) => {
                const y = yForVol(tick.val);
                const isCureThreshold = logScale && tick.val === 0.0005;
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={padL + plotW}
                      y2={y}
                      stroke={isCureThreshold ? "#10B981" : "#E2E8F0"}
                      strokeWidth={isCureThreshold ? 1.2 : 1}
                      strokeDasharray={isCureThreshold ? "5 4" : undefined}
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className={`font-mono text-[9.5px] ${
                        isCureThreshold ? "fill-emerald-700 font-semibold" : "fill-slate-400"
                      }`}
                    >
                      {tick.label}
                    </text>
                  </g>
                );
              })}

              {/* 10th-90th Percentile Monte Carlo Cohort Band */}
              <polygon points={confidencePolygon} fill="rgba(2, 132, 199, 0.11)" />

              {/* Untreated Control Curve */}
              <path
                d={buildPath((i) => yForVol(pts[i].untreatedControlCm3))}
                fill="none"
                stroke="#75837c"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />

              {/* Resistant Subclone Curve */}
              <path
                d={buildPath((i) => yForVol(pts[i].resistantVolumeCm3))}
                fill="none"
                stroke="#E11D48"
                strokeWidth="1.6"
                strokeDasharray="3 3"
              />

              {basePts && (
                <path
                  d={buildPath((i) => yForVol(basePts[i].totalVolumeCm3), basePts)}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="1.8"
                  strokeDasharray="6 3"
                />
              )}

              {/* Total Treated Tumor Burden Curve */}
              <path
                d={buildPath((i) => yForVol(pts[i].totalVolumeCm3))}
                fill="none"
                stroke="#5cf08a"
                strokeWidth="2.5"
              />
            </>
          )}

          {mode === "SURVIVAL_IMMUNE" && (
            <>
              {[0, 25, 50, 75, 100].map((pct) => {
                const y = yForPct(pct);
                return (
                  <g key={pct}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={padL + plotW}
                      y2={y}
                      stroke="#27302d"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {pct}%
                    </text>
                  </g>
                );
              })}
              {/* Kaplan-Meier PFS Curve */}
              <path
                d={buildPath((i) => yForPct(pts[i].kaplanMeierPfsPct))}
                fill="none"
                stroke="#5cf08a"
                strokeWidth="2.5"
              />
              {basePts && (
                <path
                  d={buildPath((i) => yForPct(basePts[i].kaplanMeierPfsPct), basePts)}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="1.7"
                  strokeDasharray="6 3"
                />
              )}
              {/* Immune Effector Activation Curve */}
              <path
                d={buildPath((i) => yForPct(pts[i].immuneEffectorIndex))}
                fill="none"
                stroke="#059669"
                strokeWidth="2"
                strokeDasharray="5 3"
              />
            </>
          )}

          {mode === "TOXICITY_PULSE" && (
            <>
              {[0, 1, 2, 3, 4].map((g) => {
                const y = yForTox(g);
                const isDlt = g === 3;
                return (
                  <g key={g}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={padL + plotW}
                      y2={y}
                      stroke={isDlt ? "#E11D48" : "#E2E8F0"}
                      strokeWidth={isDlt ? 1.3 : 1}
                      strokeDasharray={isDlt ? "4 4" : undefined}
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className={`font-mono text-[10px] ${
                        isDlt ? "fill-rose-600 font-semibold" : "fill-slate-400"
                      }`}
                    >
                      Gr {g}
                    </text>
                  </g>
                );
              })}

              {/* Dosing pulse bars along bottom */}
              {pts.map((p, idx) =>
                p.dosingActive ? (
                  <rect
                    key={idx}
                    x={xForDay(p.day) - 3}
                    y={padT + plotH - 6}
                    width={6}
                    height={6}
                    fill="#5cf08a"
                    opacity={0.45}
                  />
                ) : null
              )}

              {basePts && (
                <path
                  d={buildPath((i) => yForTox(basePts[i].systemicToxicityGrade), basePts)}
                  fill="none"
                  stroke="#93a29b"
                  strokeWidth="1.6"
                  strokeDasharray="6 3"
                />
              )}
              {/* CTCAE Toxicity Curve */}
              <path
                d={buildPath((i) => yForTox(pts[i].systemicToxicityGrade))}
                fill="none"
                stroke="#D97706"
                strokeWidth="2.4"
              />
            </>
          )}

          {/* Crosshair Probe */}
          {activePoint && (
            <line
              x1={xForDay(activePoint.day)}
              y1={padT}
              x2={xForDay(activePoint.day)}
              y2={padT + plotH}
              stroke="#e5ebe7"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}
        </svg>
      </div>

      {/* Live Crosshair Telemetry Readout Footer */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-slate-900 font-semibold">
            Day {activePoint.day} Probe
          </span>
          <span className="text-sky-700">
            Total Burden:{" "}
            <strong>
              {activePoint.totalVolumeCm3 < 0.001
                ? activePoint.totalVolumeCm3.toExponential(2)
                : activePoint.totalVolumeCm3.toFixed(3)}{" "}
              cm³
            </strong>
          </span>
          <span className="text-rose-700">
            Resistant Clone:{" "}
            <strong>
              {activePoint.resistantVolumeCm3 < 0.001
                ? activePoint.resistantVolumeCm3.toExponential(2)
                : activePoint.resistantVolumeCm3.toFixed(4)}{" "}
              cm³
            </strong>
          </span>
          <span className="text-emerald-700">
            Cohort PFS: <strong>{activePoint.kaplanMeierPfsPct.toFixed(1)}%</strong>
          </span>
          <span className="text-amber-700">
            CTCAE Grade: <strong>{activePoint.systemicToxicityGrade.toFixed(2)}</strong>
          </span>
        </div>

        <div className="text-slate-500">
          {mode === "VOLUME_KINETICS" &&
            `Solid cyan: Treated twin · Dashed rose: Resistant subclone · Dashed slate: Untreated${
              basePts ? " · Dashed amber: Pinned baseline" : ""
            }`}
          {mode === "SURVIVAL_IMMUNE" &&
            `Solid cyan: Kaplan-Meier PFS % · Dashed emerald: CD8+ Immune Index${
              basePts ? " · Dashed amber: Pinned PFS" : ""
            }`}
          {mode === "TOXICITY_PULSE" &&
            `Solid amber: Systemic CTCAE Grade · Bottom ticks: Active dosing days${
              basePts ? " · Dashed slate: Pinned baseline" : ""
            }`}
        </div>
      </div>
    </div>
  );
};
