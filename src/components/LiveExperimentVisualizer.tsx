import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { PATHWAY_NODES } from "../data/oncologyAtlas";
import {
  CancerTypeProfile,
  DosingStrategy,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";

interface LiveExperimentVisualizerProps {
  cancer: CancerTypeProfile;
  selectedAgents: TherapeuticAgent[];
  strategy: DosingStrategy;
  simulation: SimulationSummary;
  hypoxiaPct: number;
}

interface CellParticle {
  id: number;
  baseAngle: number;
  radialNorm: number; // 0..1 inside tumor radius
  jitterPhase: number;
  isResistantSlot: boolean;
}

interface ImmuneParticle {
  id: number;
  orbitAngle: number;
  speed: number;
  infiltrationDepth: number;
}

function volumeCm3ToRadiusMm(volCm3: number): number {
  if (volCm3 <= 1e-7) return 0;
  // V (mm^3) = volCm3 * 1000 = (4/3) * pi * r^3
  const volMm3 = volCm3 * 1000;
  return Math.cbrt((3 * volMm3) / (4 * Math.PI));
}

export const LiveExperimentVisualizer: React.FC<
  LiveExperimentVisualizerProps
> = ({ cancer, selectedAgents, strategy, simulation, hypoxiaPct }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(1);
  const [stepIndex, setStepIndex] = useState<number>(0);

  // Layer toggles
  const [showPayloadField, setShowPayloadField] = useState<boolean>(true);
  const [showImmuneCells, setShowImmuneCells] = useState<boolean>(true);
  const [showHypoxicCore, setShowHypoxicCore] = useState<boolean>(true);
  const [showScaleRings, setShowScaleRings] = useState<boolean>(true);

  const trajectory = simulation.trajectory;
  const maxStep = Math.max(0, trajectory.length - 1);
  const safeIndex = Math.min(stepIndex, maxStep);
  const currentPoint = trajectory[safeIndex] || trajectory[0];

  // Reset playback to Day 0 when cancer or regimen changes so user watches experiment unfold
  const signatureKey = `${cancer.id}-${selectedAgents
    .map((a) => a.id)
    .join("_")}-${strategy}`;
  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(true);
  }, [signatureKey]);

  // Advance step timer smoothly while playing
  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.round(150 / playbackSpeed);
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= maxStep) {
          return 0;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, maxStep]);

  // Pre-seed deterministic spatial cell lattice (240 clonogenic particles + 48 immune effectors)
  const { cellLattice, immuneLattice } = useMemo(() => {
    const cells: CellParticle[] = [];
    const totalCells = 240;
    // Golden-angle phyllotaxis packing for realistic uniform 2D spheroid cross-section
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < totalCells; i++) {
      const rNorm = Math.sqrt((i + 0.5) / totalCells);
      const theta = i * goldenAngle;
      cells.push({
        id: i,
        baseAngle: theta,
        radialNorm: rNorm,
        jitterPhase: (i * 1.71) % (Math.PI * 2),
        isResistantSlot: i % 7 === 0,
      });
    }

    const imm: ImmuneParticle[] = [];
    for (let j = 0; j < 52; j++) {
      imm.push({
        id: j,
        orbitAngle: (j / 52) * Math.PI * 2,
        speed: 0.35 + (j % 5) * 0.12,
        infiltrationDepth: (j % 10) / 10,
      });
    }
    return { cellLattice: cells, immuneLattice: imm };
  }, []);

  // Continuous 60fps Canvas Renderer synchronized with currentPoint
  useEffect(() => {
    let animId = 0;
    const startClock = performance.now();

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssWidth = canvas.clientWidth || 640;
      const cssHeight = canvas.clientHeight || 420;
      if (
        canvas.width !== Math.floor(cssWidth * dpr) ||
        canvas.height !== Math.floor(cssHeight * dpr)
      ) {
        canvas.width = Math.floor(cssWidth * dpr);
        canvas.height = Math.floor(cssHeight * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const elapsedSec = (now - startClock) / 1000;
      const cx = cssWidth / 2;
      const cy = cssHeight / 2;
      const maxVisualRadiusPx = Math.min(cssWidth, cssHeight) * 0.39;

      // Deep dark scientific microscopy viewport background
      ctx.fillStyle = "#080D16";
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // Reference physical radii in mm (normalized against 38 mm outer chamber radius)
      const chamberMaxMm = 36;
      const r0Mm = volumeCm3ToRadiusMm(simulation.initialVolumeCm3);
      const rCurrMm = volumeCm3ToRadiusMm(currentPoint.totalVolumeCm3);
      const rP90Mm = volumeCm3ToRadiusMm(currentPoint.p90VolumeCm3);

      const mmToPx = (mm: number) =>
        Math.min(maxVisualRadiusPx * 1.08, (mm / chamberMaxMm) * maxVisualRadiusPx);

      const r0Px = mmToPx(r0Mm);
      const rCurrPx = mmToPx(rCurrMm);
      const rP90Px = mmToPx(rP90Mm);

      // 1. Coordinate Grid & Physical Millimeter Scale Rings
      if (showScaleRings) {
        ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - maxVisualRadiusPx * 1.12, cy);
        ctx.lineTo(cx + maxVisualRadiusPx * 1.12, cy);
        ctx.moveTo(cx, cy - maxVisualRadiusPx * 1.12);
        ctx.lineTo(cx, cy + maxVisualRadiusPx * 1.12);
        ctx.stroke();

        for (const ringMm of [10, 20, 30]) {
          const rPx = mmToPx(ringMm);
          ctx.beginPath();
          ctx.arc(cx, cy, rPx, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
          ctx.stroke();

          ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
          ctx.font = "10px 'IBM Plex Mono', monospace";
          ctx.fillText(`${ringMm} mm`, cx + rPx + 4, cy - 4);
        }

        // Baseline Day-0 Tumor Boundary Reference Ring
        if (r0Px > 2) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(cx, cy, r0Px, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }

        // Monte Carlo P90 Upper Uncertainty Halo
        if (rP90Px > rCurrPx + 1.5) {
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, rP90Px, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }

      // 2. Peritumoral Vascular Perfusion Ring & Inward Payload Diffusion Wavefronts
      if (showPayloadField && currentPoint.dosingActive && selectedAgents.length > 0) {
        const waveCount = 3;
        const outerVascPx = Math.max(rCurrPx + 36, r0Px + 22);
        for (let w = 0; w < waveCount; w++) {
          const phase = (elapsedSec * 0.65 + w / waveCount) % 1;
          const waveRadius = outerVascPx * (1 - phase * 0.88);
          const alpha = (1 - phase) * 0.34;
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(2, waveRadius), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(14, 165, 233, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Ambient drug concentration field
        const drugGrad = ctx.createRadialGradient(
          cx,
          cy,
          Math.max(1, rCurrPx * 0.15),
          cx,
          cy,
          outerVascPx
        );
        drugGrad.addColorStop(0, "rgba(14, 165, 233, 0.05)");
        drugGrad.addColorStop(0.7, "rgba(14, 165, 233, 0.14)");
        drugGrad.addColorStop(1, "rgba(14, 165, 233, 0.0)");
        ctx.fillStyle = drugGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, outerVascPx, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Hypoxic / Acidic Core Microenvironment Field
      if (showHypoxicCore && rCurrPx > 5) {
        const vascNormSuppression =
          1 -
          (cancer.pathwayDependencies.angiogenesis -
            simulation.postTreatmentPathways.angiogenesis) *
            0.55;
        const effectiveHypoxiaFrac = Math.min(
          0.85,
          Math.max(0.08, (hypoxiaPct / 100) * vascNormSuppression)
        );
        const hypRadius = rCurrPx * Math.sqrt(effectiveHypoxiaFrac);
        const hypGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, hypRadius);
        hypGrad.addColorStop(0, "rgba(245, 158, 11, 0.28)");
        hypGrad.addColorStop(0.65, "rgba(245, 158, 11, 0.11)");
        hypGrad.addColorStop(1, "rgba(245, 158, 11, 0.0)");
        ctx.fillStyle = hypGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, hypRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Multicellular Clonogenic Lattice (Sensitive Vs vs Resistant Vr Subpopulations)
      const totalV = Math.max(0, currentPoint.totalVolumeCm3);
      const v0 = Math.max(0.2, simulation.initialVolumeCm3);
      const resFraction =
        totalV > 1e-7
          ? Math.min(1, currentPoint.resistantVolumeCm3 / totalV)
          : 0;

      // Active visible cell count scales smoothly with (rCurrPx / r0Px)^2
      const areaRatio = Math.min(
        1.35,
        totalV <= 1e-5 ? 0 : Math.pow(rCurrMm / Math.max(1, r0Mm), 2)
      );
      const activeCellCount =
        totalV <= 0.0005
          ? 0
          : Math.max(1, Math.min(cellLattice.length, Math.round(cellLattice.length * Math.min(1, areaRatio))));
      const targetResistantCells = Math.round(activeCellCount * resFraction);

      let resistantDrawn = 0;
      for (let i = 0; i < activeCellCount; i++) {
        const cell = cellLattice[i];
        const microOsc =
          Math.sin(elapsedSec * 1.9 + cell.jitterPhase) * 1.15;
        const distPx = cell.radialNorm * Math.max(3, rCurrPx - 3) + microOsc;
        const angle = cell.baseAngle + Math.cos(elapsedSec * 0.4 + cell.id) * 0.02;
        const px = cx + Math.cos(angle) * distPx;
        const py = cy + Math.sin(angle) * distPx;

        // Assign resistant phenotype preferentially to inner/persister niches as resFraction grows
        const isResistant =
          resistantDrawn < targetResistantCells &&
          (cell.isResistantSlot ||
            i >= activeCellCount - (targetResistantCells - resistantDrawn));
        if (isResistant) resistantDrawn++;

        const cellRadius = Math.max(2.1, Math.min(4.4, rCurrPx / 21));

        if (isResistant) {
          // Resistant / Persister Subclone: Amber-Rose Diamond/Hex Marker
          ctx.beginPath();
          ctx.moveTo(px, py - cellRadius * 1.25);
          ctx.lineTo(px + cellRadius * 1.2, py);
          ctx.lineTo(px, py + cellRadius * 1.25);
          ctx.lineTo(px - cellRadius * 1.2, py);
          ctx.closePath();
          ctx.fillStyle = "#F43F5E";
          ctx.fill();
          ctx.strokeStyle = "#FDE047";
          ctx.lineWidth = 0.85;
          ctx.stroke();
        } else {
          // Drug-Sensitive Tumor Clone
          ctx.beginPath();
          ctx.arc(px, py, cellRadius, 0, Math.PI * 2);
          ctx.fillStyle = currentPoint.dosingActive
            ? "rgba(56, 189, 248, 0.82)"
            : "rgba(148, 163, 184, 0.85)";
          ctx.fill();

          // Outer apoptotic/ferroptotic stress rim on perimeter cells under active treatment
          if (
            currentPoint.dosingActive &&
            cell.radialNorm > 0.72 &&
            (cell.id + Math.floor(elapsedSec * 4)) % 5 === 0
          ) {
            ctx.beginPath();
            ctx.arc(px, py, cellRadius + 2.4, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(45, 212, 191, 0.75)";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Clonogenic Extinction Marker when V(t) < 0.0005 cm³
      if (activeCellCount === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(16, 185, 129, 0.75)";
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = "#34D399";
        ctx.font = "600 11px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("CLONOGENIC EXTINCTION (<0.0005 cm³)", cx, cy - 32);
        ctx.textAlign = "left";
      }

      // 5. Cytotoxic CD8+ / NK Effector Infiltration Swarm
      if (showImmuneCells) {
        const immStrength = Math.min(
          1,
          Math.max(0.05, currentPoint.immuneEffectorIndex / 100)
        );
        const visibleImmune = Math.max(
          4,
          Math.round(immuneLattice.length * immStrength)
        );

        for (let k = 0; k < visibleImmune; k++) {
          const eff = immuneLattice[k];
          const theta = eff.orbitAngle + elapsedSec * eff.speed * 0.45;
          // Higher immune activation drives deeper intratumoral infiltration
          const targetBand =
            rCurrPx > 4
              ? rCurrPx * (0.35 + (1 - immStrength * 0.65) * eff.infiltrationDepth) +
                6 * Math.sin(elapsedSec * 1.6 + eff.id)
              : 14 + eff.infiltrationDepth * 26;

          const ix = cx + Math.cos(theta) * Math.max(4, targetBand);
          const iy = cy + Math.sin(theta) * Math.max(4, targetBand);

          ctx.beginPath();
          ctx.arc(ix, iy, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = "#10B981";
          ctx.fill();

          // Immunological cytolytic synapse tether
          if (rCurrPx > 4 && k % 3 === 0) {
            ctx.beginPath();
            ctx.arc(ix, iy, 5.2, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }

      // 6. Precision Corner Instrument Overlay HUD
      ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
      ctx.font = "600 11px 'IBM Plex Mono', monospace";
      ctx.fillText(
        `DAY ${String(currentPoint.day).padStart(3, "0")} / 365 · ${
          currentPoint.dosingActive ? "EXPOSURE WINDOW ACTIVE" : "WASHOUT / ADAPTIVE PAUSE"
        }`,
        14,
        22
      );

      ctx.fillStyle = "rgba(148, 163, 184, 0.88)";
      ctx.font = "10.5px 'IBM Plex Mono', monospace";
      ctx.fillText(
        `LESION RADIUS: ${rCurrMm.toFixed(2)} mm (Day 0: ${r0Mm.toFixed(
          2
        )} mm) · VOL: ${
          currentPoint.totalVolumeCm3 < 0.0005
            ? "<0.0005"
            : currentPoint.totalVolumeCm3.toFixed(3)
        } cm³`,
        14,
        40
      );

      // Bottom Legend Inside Viewport
      const legY = cssHeight - 14;
      ctx.fillStyle = "#38BDF8";
      ctx.fillText("● Sensitive Clones (Vs)", 14, legY);
      ctx.fillStyle = "#F43F5E";
      ctx.fillText("◆ Resistant Subclones (Vr)", 172, legY);
      ctx.fillStyle = "#10B981";
      ctx.fillText("● CD8+/NK Effectors", 354, legY);
      if (cssWidth > 540) {
        ctx.fillStyle = "#F59E0B";
        ctx.fillText("◎ Hypoxic Core", 495, legY);
      }

      ctx.restore();
      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(animId);
  }, [
    cancer,
    cellLattice,
    currentPoint,
    hypoxiaPct,
    immuneLattice,
    selectedAgents.length,
    showHypoxicCore,
    showImmuneCells,
    showPayloadField,
    showScaleRings,
    simulation.initialVolumeCm3,
    simulation.postTreatmentPathways.angiogenesis,
  ]);

  // SVG Log-Volume Trajectory Geometry
  const svgW = 520;
  const svgH = 205;
  const padL = 46;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const dayToX = (d: number) => padL + (d / 365) * plotW;
  // Log10 scale from 10^-4 cm³ to 10^3 cm³ (-4 to +3 => 7 decades)
  const volToY = (v: number) => {
    const clamped = Math.max(1e-4, Math.min(1000, v));
    const logVal = Math.log10(clamped); // -4 .. +3
    return padT + plotH - ((logVal + 4) / 7) * plotH;
  };

  const buildPath = (extractor: (pt: (typeof trajectory)[number]) => number) =>
    trajectory
      .map(
        (pt, idx) =>
          `${idx === 0 ? "M" : "L"} ${dayToX(pt.day).toFixed(1)} ${volToY(
            extractor(pt)
          ).toFixed(1)}`
      )
      .join(" ");

  const p10P90AreaPath = useMemo(() => {
    if (trajectory.length === 0) return "";
    const upper = trajectory
      .map(
        (pt, i) =>
          `${i === 0 ? "M" : "L"} ${dayToX(pt.day).toFixed(1)} ${volToY(
            pt.p90VolumeCm3
          ).toFixed(1)}`
      )
      .join(" ");
    const lower = [...trajectory]
      .reverse()
      .map(
        (pt) =>
          `L ${dayToX(pt.day).toFixed(1)} ${volToY(pt.p10VolumeCm3).toFixed(1)}`
      )
      .join(" ");
    return `${upper} ${lower} Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trajectory]);

  const currentRadiusMm = volumeCm3ToRadiusMm(currentPoint.totalVolumeCm3);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      {/* Header & Layer Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <span>Spatial Multicellular Spheroid & Subclonal ODE Engine</span>
            <span aria-hidden="true">·</span>
            <span>160-Cohort Monte Carlo P10–P90 Uncertainty Calibration</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">
            Live High-Precision Microenvironment & Clonal Experiment Visualizer
          </h3>
          <p className="text-xs text-slate-600 max-w-3xl">
            Simulates spatial lesion radius, drug-sensitive vs. resistant subclone competition, peritumoral drug diffusion waves, hypoxic core normalization, and CD8+/NK effector infiltration across a 365-day trajectory (in-silico mathematical model; non-clinical).
          </p>
        </div>

        {/* Layer Visibility Toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["Payload Wave", showPayloadField, setShowPayloadField],
              ["Immune Swarm", showImmuneCells, setShowImmuneCells],
              ["Hypoxic Core", showHypoxicCore, setShowHypoxicCore],
              ["Scale Rings", showScaleRings, setShowScaleRings],
            ] as const
          ).map(([label, active, setter]) => (
            <button
              key={label}
              type="button"
              onClick={() => setter(!active)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-slate-50 text-slate-600 border-slate-200 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Stage: Spatial Microscopy Canvas (7 Cols) + Synchronized Quantitative Curves & Flux (5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Live Spatial Canvas + Timeline Scrubber Bar */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-3">
          <div className="relative w-full h-[390px] sm:h-[420px] rounded-xl overflow-hidden border border-slate-800 bg-[#080D16]">
            <canvas
              ref={canvasRef}
              className="w-full h-full block cursor-crosshair"
            />
          </div>

          {/* Transport Playback & Day Scrubber Bar */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap sm:flex-nowrap items-center gap-3">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Play
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStepIndex(0);
                  setIsPlaying(false);
                }}
                title="Reset to Day 0"
                className="p-1.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 flex items-center gap-2.5 min-w-[180px]">
              <span className="text-xs font-mono font-semibold tabular-nums text-slate-700 whitespace-nowrap">
                Day {String(currentPoint.day).padStart(3, "0")}
              </span>
              <input
                type="range"
                min={0}
                max={maxStep}
                value={safeIndex}
                onChange={(e) => {
                  setIsPlaying(false);
                  setStepIndex(Number(e.target.value));
                }}
                aria-label="Scrub experiment day from 0 to 365"
                className="w-full accent-sky-700 cursor-pointer"
              />
              <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
                365d
              </span>
            </div>

            {/* Speed Selector */}
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/80 rounded-md shrink-0">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`px-2 py-1 text-[11px] font-mono font-semibold rounded transition-colors ${
                    playbackSpeed === spd
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Live Telemetry Readouts + Log-Scale Crosshair Chart + Hallmark Flux */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-4">
          {/* 4 Instantaneous Day-t Precision Readouts */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Total Volume & Radius (Day {currentPoint.day})
              </div>
              <div className="mt-0.5 text-base font-mono font-bold tabular-nums text-slate-900">
                {currentPoint.totalVolumeCm3 < 0.0005
                  ? "<0.0005"
                  : currentPoint.totalVolumeCm3.toFixed(3)}{" "}
                <span className="text-xs font-normal text-slate-500">cm³</span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                r = {currentRadiusMm.toFixed(2)} mm · P10–P90:{" "}
                {currentPoint.p10VolumeCm3.toFixed(2)}–
                {currentPoint.p90VolumeCm3.toFixed(2)}
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Sensitive vs. Resistant Clones
              </div>
              <div className="mt-0.5 text-sm font-mono font-bold tabular-nums text-slate-900">
                <span className="text-sky-700">
                  {currentPoint.sensitiveVolumeCm3.toFixed(3)}
                </span>{" "}
                /{" "}
                <span className="text-rose-700">
                  {currentPoint.resistantVolumeCm3.toFixed(3)}
                </span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                KM Non-Progression: {currentPoint.kaplanMeierPfsPct}%
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                CD8+/NK Immune Surveillance
              </div>
              <div className="mt-0.5 text-base font-mono font-bold tabular-nums text-emerald-700">
                {currentPoint.immuneEffectorIndex.toFixed(1)}%
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                Chou-Talalay CI: {simulation.meanCombinationIndex.toFixed(2)}
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Simulated CTCAE Toxicity Load
              </div>
              <div className="mt-0.5 text-base font-mono font-bold tabular-nums text-slate-900">
                Gr {currentPoint.systemicToxicityGrade.toFixed(2)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                365d Peak: Gr {simulation.peakToxicityGrade.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Synchronized Logarithmic Volume Trajectory with Click-to-Scrub Crosshair */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-800">
                Log₁₀ Clonal Kinetics & Monte Carlo Band (Click to Scrub)
              </span>
              <span className="font-mono text-slate-500">
                10⁻⁴ to 10³ cm³
              </span>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-auto cursor-pointer select-none"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX =
                  ((e.clientX - rect.left) / Math.max(1, rect.width)) * svgW;
                const clampedDay = Math.max(
                  0,
                  Math.min(365, ((relX - padL) / plotW) * 365)
                );
                const nearestIdx = Math.round(
                  (clampedDay / 365) * Math.max(1, trajectory.length - 1)
                );
                setIsPlaying(false);
                setStepIndex(Math.max(0, Math.min(maxStep, nearestIdx)));
              }}
            >
              {/* Log Decade Horizontal Hairlines */}
              {[-4, -2, 0, 2].map((dec) => {
                const py = volToY(Math.pow(10, dec));
                return (
                  <g key={dec}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={svgW - padR}
                      y2={py}
                      stroke="#E2E8F0"
                      strokeDasharray="2 2"
                    />
                    <text
                      x={padL - 5}
                      y={py + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[9.5px] font-mono"
                    >
                      10^{dec}
                    </text>
                  </g>
                );
              })}

              {/* Extinction Threshold Line (0.0005 cm³) */}
              <line
                x1={padL}
                y1={volToY(0.0005)}
                x2={svgW - padR}
                y2={volToY(0.0005)}
                stroke="#10B981"
                strokeDasharray="4 3"
                strokeWidth={1}
              />

              {/* Monte Carlo P10–P90 Shaded Uncertainty Envelope */}
              <path d={p10P90AreaPath} fill="#0284C7" opacity={0.13} />

              {/* Untreated Gompertz Control */}
              <path
                d={buildPath((p) => p.untreatedControlCm3)}
                fill="none"
                stroke="#94A3B8"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />

              {/* Resistant Subclone Vr(t) */}
              <path
                d={buildPath((p) => p.resistantVolumeCm3)}
                fill="none"
                stroke="#E11D48"
                strokeWidth={1.6}
              />

              {/* Total Tumor Volume Vtot(t) */}
              <path
                d={buildPath((p) => p.totalVolumeCm3)}
                fill="none"
                stroke="#0284C7"
                strokeWidth={2.2}
              />

              {/* Synchronized Playhead Crosshair */}
              <line
                x1={dayToX(currentPoint.day)}
                y1={padT}
                x2={dayToX(currentPoint.day)}
                y2={padT + plotH}
                stroke="#0F172A"
                strokeWidth={1.4}
              />
              <circle
                cx={dayToX(currentPoint.day)}
                cy={volToY(currentPoint.totalVolumeCm3)}
                r={4}
                fill="#0284C7"
                stroke="#FFFFFF"
                strokeWidth={1.5}
              />

              {/* X-Axis Day Ticks */}
              {[0, 90, 180, 270, 365].map((dTick) => (
                <text
                  key={dTick}
                  x={dayToX(dTick)}
                  y={svgH - 7}
                  textAnchor="middle"
                  className="fill-slate-500 text-[9.5px] font-mono"
                >
                  d{dTick}
                </text>
              ))}
            </svg>
          </div>

          {/* Compact Top-5 Active Hallmark Suppression Bars */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-800">
                Dominant Signaling Axis Suppression
              </span>
              <span className="font-mono text-sky-700 font-semibold">
                {simulation.pathwayCoveragePct.toFixed(1)}% Total Blockade
              </span>
            </div>
            <div className="space-y-1.5">
              {[...PATHWAY_NODES]
                .sort(
                  (a, b) =>
                    cancer.pathwayDependencies[b.key] -
                    cancer.pathwayDependencies[a.key]
                )
                .slice(0, 5)
                .map((node) => {
                  const baseDep = Math.round(
                    cancer.pathwayDependencies[node.key] * 100
                  );
                  const residual = Math.round(
                    simulation.postTreatmentPathways[node.key] * 100
                  );
                  return (
                    <div key={node.key} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-700 font-medium">
                          {node.shortLabel}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500">
                          {baseDep}% →{" "}
                          <strong className="text-sky-700">{residual}%</strong>{" "}
                          flux
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden relative">
                        <div
                          className="h-full bg-slate-400/50 absolute left-0 top-0"
                          style={{ width: `${baseDep}%` }}
                        />
                        <div
                          className="h-full bg-sky-600 relative"
                          style={{ width: `${residual}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
