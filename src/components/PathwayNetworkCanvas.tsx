import React, { useState } from "react";
import { PATHWAY_NODES } from "../data/oncologyAtlas";
import {
  CancerTypeProfile,
  PathwayKey,
  PathwayVector,
  TherapeuticAgent,
} from "../types/oncology";

interface PathwayNetworkCanvasProps {
  cancer: CancerTypeProfile;
  postTreatmentPathways: PathwayVector;
  selectedAgents: TherapeuticAgent[];
  meanCi: number;
  pathwayCoveragePct: number;
  onSelectPathwayFilter: (pathway: PathwayKey) => void;
}

export const PathwayNetworkCanvas: React.FC<PathwayNetworkCanvasProps> = ({
  cancer,
  postTreatmentPathways,
  selectedAgents,
  meanCi,
  pathwayCoveragePct,
  onSelectPathwayFilter,
}) => {
  const [activeKey, setActiveKey] = useState<PathwayKey>("rtkRas");

  const activeNode =
    PATHWAY_NODES.find((n) => n.key === activeKey) || PATHWAY_NODES[0];
  const baseDep = cancer.pathwayDependencies[activeNode.key];
  const residual = postTreatmentPathways[activeNode.key];
  const suppressionPct =
    baseDep > 0 ? Math.max(0, Math.round(((baseDep - residual) / baseDep) * 100)) : 0;

  const targetingAgents = selectedAgents.filter(
    (a) => a.pathwayWeights[activeNode.key] >= 0.22
  );

  // Spider / Radar Chart geometry (10 axes)
  const radarCx = 165;
  const radarCy = 155;
  const radarRadius = 104;
  const count = PATHWAY_NODES.length;

  const getRadarPoint = (idx: number, value: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    const r = Math.max(0.04, Math.min(1, value)) * radarRadius;
    return {
      x: radarCx + Math.cos(angle) * r,
      y: radarCy + Math.sin(angle) * r,
    };
  };

  const baselinePolygon = PATHWAY_NODES.map((node, i) => {
    const pt = getRadarPoint(i, cancer.pathwayDependencies[node.key]);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(" ");

  const residualPolygon = PATHWAY_NODES.map((node, i) => {
    const pt = getRadarPoint(i, postTreatmentPathways[node.key]);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(" ");

  return (
    <div className="space-y-6">
      {/* Unified Mathematical Formula Specification Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <p className="text-xs font-mono text-slate-500">
              Coupled Gompertz-Bliss-Goldie-Coldman Differential Equation Model
            </p>
            <h3 className="text-base font-semibold text-slate-900 mt-0.5">
              Unified Multi-Hallmark Pan-Cancer Kinetic Equation
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-slate-600">
            <span>
              r₀ = <strong className="text-slate-900">{cancer.intrinsicGrowthRatePerDay.toFixed(3)}</strong> d⁻¹
            </span>
            <span aria-hidden="true">·</span>
            <span>
              μ = <strong className="text-slate-900">{cancer.mutationRateMu.toExponential(1)}</strong> mut/div
            </span>
            <span aria-hidden="true">·</span>
            <span>
              CI_mean = <strong className="text-sky-700">{meanCi.toFixed(2)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Suppression = <strong className="text-emerald-700">{pathwayCoveragePct.toFixed(1)}%</strong>
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 xl:grid-cols-12 gap-4 items-center">
          <div className="xl:col-span-8 bg-slate-50 border border-slate-200/80 rounded-lg px-4 py-3 overflow-x-auto">
            <p className="font-mono text-xs sm:text-sm text-slate-800 whitespace-nowrap tabular-nums">
              dN_s/dt = r_s·N_s·ln(K(A)/(N_s + N_r)) − [ Σ_j E_max,j · C_j^h / (EC50_j^h + C_j^h) · Φ_syn(CI) + k_imm(I) + μ_eff ] · N_s
            </p>
            <p className="font-mono text-xs sm:text-sm text-slate-700 whitespace-nowrap tabular-nums mt-1.5">
              dN_r/dt = r_r·γ_comp·N_r·ln(K(A)/(N_s + N_r)) + μ_eff·N_s − [ E_persister(GPX4, CSC, HDAC) + k_imm(I) ] · N_r
            </p>
          </div>
          <div className="xl:col-span-4 text-xs text-slate-600 leading-relaxed">
            Integrates proliferative MAPK/PI3K flux, vascular carrying capacity{" "}
            <span className="font-mono text-slate-800">K(A)</span>, Chou-Talalay multi-drug synergy{" "}
            <span className="font-mono text-slate-800">Φ_syn</span>, CD8+ immune surveillance{" "}
            <span className="font-mono text-slate-800">k_imm(I)</span>, and persister subclone eradication.
          </div>
        </div>
      </div>

      {/* Main 2-Column Interactive Pathway Topology + Spider Calibration Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Interactive Oncogenic Pathway Cascade Topology */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Intracellular & Microenvironment Signaling Cascade
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Select any pathway node to inspect driver dependencies, active drug blockade, and residual escape flux
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono text-slate-500">
              <span>Outer ring: Baseline driver flux</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-700">Inner fill: Residual post-therapy flux</span>
            </div>
          </div>

          <div className="relative w-full overflow-x-auto border border-slate-100 rounded-lg bg-[#FAFBFD]">
            <svg
              viewBox="0 0 800 400"
              className="w-full h-auto min-w-[640px] cursor-crosshair select-none"
              role="img"
              aria-label="Interactive 10-pathway cancer signaling topology"
            >
              {/* Subtle precision coordinate grid */}
              <defs>
                <pattern
                  id="lab-grid"
                  width="40"
                  height="40"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="0.6"
                  />
                </pattern>
              </defs>
              <rect width="800" height="400" fill="url(#lab-grid)" />

              {/* Compartment Labels */}
              <text
                x="18"
                y="24"
                className="fill-slate-400 font-mono text-[10px]"
              >
                MEMBRANE & KINASE TRANSDUCTION
              </text>
              <text
                x="530"
                y="24"
                className="fill-slate-400 font-mono text-[10px]"
              >
                NUCLEAR DDR & MITOCHONDRIAL DEATH
              </text>
              <text
                x="18"
                y="386"
                className="fill-slate-400 font-mono text-[10px]"
              >
                VASCULAR, INFLAMMATORY & IMMUNE MICROENVIRONMENT (TME)
              </text>

              {/* Crosstalk Edges */}
              {PATHWAY_NODES.map((source) =>
                source.connections.map((targetKey) => {
                  const target = PATHWAY_NODES.find((n) => n.key === targetKey);
                  if (!target) return null;
                  const isHighlighted =
                    source.key === activeKey || target.key === activeKey;
                  const avgResidual =
                    (postTreatmentPathways[source.key] +
                      postTreatmentPathways[target.key]) /
                    2;
                  return (
                    <line
                      key={`${source.key}-${target.key}`}
                      x1={source.x}
                      y1={source.y}
                      x2={target.x}
                      y2={target.y}
                      stroke={isHighlighted ? "#0284C7" : "#CBD5E1"}
                      strokeWidth={isHighlighted ? 2.2 : 1.2}
                      strokeDasharray={avgResidual < 0.28 ? "4 4" : undefined}
                      opacity={isHighlighted ? 0.95 : 0.65}
                    />
                  );
                })
              )}

              {/* Pathway Nodes */}
              {PATHWAY_NODES.map((node) => {
                const dep = cancer.pathwayDependencies[node.key];
                const res = postTreatmentPathways[node.key];
                const suppressed =
                  dep > 0 ? Math.max(0, Math.round(((dep - res) / dep) * 100)) : 0;
                const isSelected = node.key === activeKey;
                const outerR = 26 + dep * 12;
                const innerR = Math.max(6, outerR * (res / Math.max(dep, 0.05)));

                // Semantic stroke based on residual danger vs controlled state
                const ringStroke =
                  res > 0.55
                    ? "#E11D48"
                    : res > 0.30
                    ? "#D97706"
                    : "#0284C7";

                return (
                  <g
                    key={node.key}
                    onClick={() => setActiveKey(node.key)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={outerR + 7}
                        fill="none"
                        stroke="#0284C7"
                        strokeWidth="1.5"
                        strokeDasharray="3 3"
                      />
                    )}
                    {/* Baseline Dependency Outer Ring */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={outerR}
                      fill="#FFFFFF"
                      stroke={ringStroke}
                      strokeWidth={isSelected ? 2.6 : 1.8}
                    />
                    {/* Residual Oncogenic Flux Inner Core */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={innerR}
                      fill={
                        res > 0.55
                          ? "rgba(225, 29, 72, 0.20)"
                          : res > 0.30
                          ? "rgba(217, 119, 6, 0.20)"
                          : "rgba(2, 132, 199, 0.22)"
                      }
                    />
                    <text
                      x={node.x}
                      y={node.y - 2}
                      textAnchor="middle"
                      className="fill-slate-900 font-mono text-[10px] font-semibold"
                    >
                      -{suppressed}%
                    </text>
                    <text
                      x={node.x}
                      y={node.y + 10}
                      textAnchor="middle"
                      className="fill-slate-500 font-mono text-[8.5px]"
                    >
                      {(res * 100).toFixed(0)}% res
                    </text>
                    <text
                      x={node.x}
                      y={node.y + outerR + 15}
                      textAnchor="middle"
                      className={`text-[11px] ${
                        isSelected
                          ? "fill-sky-800 font-semibold"
                          : "fill-slate-700 font-medium"
                      }`}
                    >
                      {node.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Selected Pathway Node Telemetry Inspector */}
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-900 text-sm">
                  {activeNode.label}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeNode.hallmark}</span>
              </div>
              <p className="text-xs text-slate-600 font-mono">
                Key Loci: {activeNode.keyGenes.join(" · ")}
              </p>
              <p className="text-xs text-slate-600">
                Active Regimen Hit:{" "}
                {targetingAgents.length > 0 ? (
                  <span className="text-slate-900 font-medium">
                    {targetingAgents.map((a) => a.name.split(" (")[0]).join(" + ")}
                  </span>
                ) : (
                  <span className="text-rose-700 font-medium">
                    Uncovered escape axis — consider adding a targeted inhibitor
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right font-mono tabular-nums">
                <div className="text-xs text-slate-500">Flux Change</div>
                <div className="text-sm font-semibold text-slate-900">
                  {(baseDep * 100).toFixed(0)}% → {(residual * 100).toFixed(0)}%{" "}
                  <span className="text-sky-700">(-{suppressionPct}%)</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectPathwayFilter(activeNode.key)}
                className="px-3.5 py-2 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0"
              >
                Find Agents for Axis
              </button>
            </div>
          </div>
        </div>

        {/* Right: 10-Axis Hallmark Calibration Spider / Radar Chart */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Hallmark Suppression Footprint
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              10-axis radial calibration of baseline tumor dependency vs post-regimen residual signaling
            </p>
          </div>

          <div className="my-3 flex items-center justify-center">
            <svg
              viewBox="0 0 330 310"
              className="w-full max-w-[320px] h-auto"
              role="img"
              aria-label="10-axis cancer hallmark radar chart"
            >
              {/* Concentric polygonal calibration rings */}
              {[0.25, 0.5, 0.75, 1.0].map((level) => {
                const ringPts = PATHWAY_NODES.map((_, i) => {
                  const pt = getRadarPoint(i, level);
                  return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                }).join(" ");
                return (
                  <polygon
                    key={level}
                    points={ringPts}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Radial spokes & vertex labels */}
              {PATHWAY_NODES.map((node, i) => {
                const outer = getRadarPoint(i, 1.0);
                const labelPt = getRadarPoint(i, 1.22);
                return (
                  <g key={node.key}>
                    <line
                      x1={radarCx}
                      y1={radarCy}
                      x2={outer.x}
                      y2={outer.y}
                      stroke="#E2E8F0"
                      strokeWidth="1"
                    />
                    <text
                      x={labelPt.x}
                      y={labelPt.y}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      onClick={() => setActiveKey(node.key)}
                      className="fill-slate-600 font-mono text-[8.5px] cursor-pointer hover:fill-sky-700"
                    >
                      {node.shortLabel.split("-")[0]}
                    </text>
                  </g>
                );
              })}

              {/* Baseline Tumor Dependency Polygon */}
              <polygon
                points={baselinePolygon}
                fill="rgba(148, 163, 184, 0.16)"
                stroke="#64748B"
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />

              {/* Post-Treatment Residual Flux Polygon */}
              <polygon
                points={residualPolygon}
                fill="rgba(2, 132, 199, 0.22)"
                stroke="#0284C7"
                strokeWidth="2"
              />
            </svg>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span className="text-slate-600">Untreated Oncogenic Area</span>
              <span className="text-slate-900 font-medium">
                {(
                  (Object.values(cancer.pathwayDependencies).reduce((a, b) => a + b, 0) /
                    10) *
                  100
                ).toFixed(1)}
                % mean drive
              </span>
            </div>
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span className="text-sky-700">Residual Post-Regimen Area</span>
              <span className="text-sky-800 font-semibold">
                {(
                  (Object.values(postTreatmentPathways).reduce((a, b) => a + b, 0) /
                    10) *
                  100
                ).toFixed(1)}
                % residual
              </span>
            </div>
            <div className="pt-1 text-slate-500 leading-relaxed">
              Eradication requires collapsing both primary proliferative axes (MAPK/PI3K/DDR) and stem/ferroptotic persister reservoirs below clonogenic recovery threshold.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
