import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Atom,
  BookmarkPlus,
  Crosshair,
  Droplets,
  Eye,
  Film,
  Flame,
  Layers,
  Pause,
  Pipette,
  Play,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldPlus,
  Sparkles,
  Sun,
  Waves,
  ZoomIn,
} from "lucide-react";
import { PATHWAY_NODES } from "../data/oncologyAtlas";
import {
  ActiveChamberReagent,
  LabEnvironmentState,
} from "../types/labEnvironment";
import {
  CancerTypeProfile,
  DosingStrategy,
  SimulationSummary,
  TherapeuticAgent,
} from "../types/oncology";
import { labAudioEngine, triggerLabHaptic } from "../utils/labAudioHaptics";

export type LabToolMode = "PROBE" | "PIPETTE" | "BOLUS" | "IMMUNE" | "HYPOXIA";
export type MicroscopeViewMode =
  | "CONFOCAL_3D"
  | "SUBCELLULAR_400X"
  | "SPLIT_BENCH_CONTROL";
export type StainChannel =
  | "COMPOSITE"
  | "PAYLOAD_FITC"
  | "IMMUNE_TRITC"
  | "HYPOXIA_PIMO";

export interface LabInterventionEvent {
  type: "BOLUS" | "IMMUNE" | "HYPOXIA" | "PIPETTE" | "CLEANUP";
  xMm: number;
  yMm: number;
  day: number;
  concentrationUm?: number;
  flowUlSec?: number;
}

interface LiveExperimentVisualizerProps {
  cancer: CancerTypeProfile;
  selectedAgents: TherapeuticAgent[];
  strategy: DosingStrategy;
  simulation: SimulationSummary;
  baselineSimulation?: SimulationSummary | null;
  hypoxiaPct: number;
  tmbMutPerMb: number;
  labEnv: LabEnvironmentState;
  activeReagents: ActiveChamberReagent[];
  liveMutationRate: number;
  chemicalReactionEfficiencyPct: number;
  telemetryHistory: Array<{
    tick: number;
    mutationRate: number;
    reactionEfficiency: number;
  }>;
  onUpdateLabEnv: (patch: Partial<LabEnvironmentState>) => void;
  onLabIntervention?: (event: LabInterventionEvent) => void;
  onCleanupComplete?: (reason: string) => void;
  onPinToClipboard?: () => void;
}

interface TumorCell3D {
  id: number;
  baseAngle: number;
  radialNorm: number;
  zNorm: number;
  jitterPhase: number;
  lobeAmps: [number, number, number, number];
  lobePhases: [number, number, number];
  isResistantSlot: boolean;
  mitosisSeed: number;
  membraneDamageBase: number;
}

interface RedBloodCell3D {
  id: number;
  vesselIdx: number;
  t: number;
  speed: number;
  radialOffset: number;
  spinPhase: number;
  spinRate: number;
  zOffset: number;
  trail: Array<{ x: number; y: number }>;
}

interface WhiteBloodCell3D {
  id: number;
  kind: "CD8_TCELL" | "NEUTROPHIL";
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number;
  orbitAngle: number;
  infiltrationDepth: number;
  synapseCooldown: number;
  trail: Array<{ x: number; y: number }>;
}

interface DiffusingDrugMolecule3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  bound: boolean;
  isPipetteStream?: boolean;
}

interface ApoptoticDebris3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  radius: number;
  startedAt: number;
  color: string;
}

interface SpatialShockwave {
  x: number;
  y: number;
  startedAt: number;
  color: string;
  label: string;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function volumeCm3ToRadiusMm(volCm3: number): number {
  if (volCm3 <= 1e-7) return 0;
  const volMm3 = volCm3 * 1000;
  return Math.cbrt((3 * volMm3) / (4 * Math.PI));
}

export const LiveExperimentVisualizer: React.FC<
  LiveExperimentVisualizerProps
> = ({
  cancer,
  selectedAgents,
  strategy,
  simulation,
  baselineSimulation,
  hypoxiaPct,
  tmbMutPerMb,
  labEnv,
  activeReagents,
  liveMutationRate,
  chemicalReactionEfficiencyPct,
  telemetryHistory,
  onUpdateLabEnv,
  onLabIntervention,
  onCleanupComplete,
  onPinToClipboard,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(1);
  const [stepIndex, setStepIndex] = useState<number>(0);

  const [viewMode, setViewMode] = useState<MicroscopeViewMode>("CONFOCAL_3D");
  const [toolMode, setToolMode] = useState<LabToolMode>("PIPETTE");
  const [stainChannel, setStainChannel] = useState<StainChannel>("COMPOSITE");
  const [autoParallaxOrbit, setAutoParallaxOrbit] = useState<boolean>(true);
  const [ocularMask, setOcularMask] = useState<boolean>(false);

  // Layer Visibility
  const [showVesselsAndRbcs, setShowVesselsAndRbcs] = useState<boolean>(true);
  const [showWbcs, setShowWbcs] = useState<boolean>(true);
  const [showPayloadField, setShowPayloadField] = useState<boolean>(true);
  const [showHypoxicCore, setShowHypoxicCore] = useState<boolean>(true);

  // Pipette continuous drag dispensing + Fluid Waste / Cleanup Protocol
  const isPipettingRef = useRef<boolean>(false);
  const pipetteResidueRef = useRef<number>(0); // 0 .. 100 chamber saturation
  const flushWaveRef = useRef<{ active: boolean; startedAt: number }>({
    active: false,
    startedAt: 0,
  });
  const [chamberWastePct, setChamberWastePct] = useState<number>(14);
  const [isRecordingTimelapse, setIsRecordingTimelapse] =
    useState<boolean>(false);
  const [timelapseStatus, setTimelapseStatus] = useState<string>("");

  const pointerRef = useRef<{
    active: boolean;
    x: number;
    y: number;
    normX: number;
    normY: number;
  }>({ active: false, x: 0, y: 0, normX: 0, normY: 0 });

  const cameraAngleRef = useRef<{ yaw: number; pitch: number }>({
    yaw: 0.14,
    pitch: -0.09,
  });

  const [lastInterventionNote, setLastInterventionNote] = useState<string>(
    "Select Manual Pipette and click/drag on the slide to dispense compound plumes, or toggle 3D Molecular Detail."
  );

  const wbcsRef = useRef<WhiteBloodCell3D[]>([]);
  const rbcsRef = useRef<RedBloodCell3D[]>([]);
  const drugMoleculesRef = useRef<DiffusingDrugMolecule3D[]>([]);
  const debrisRef = useRef<ApoptoticDebris3D[]>([]);
  const shockwavesRef = useRef<SpatialShockwave[]>([]);
  const reducedMotionRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia) {
      reducedMotionRef.current = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
    }
  }, []);

  const trajectory = simulation.trajectory;
  const maxStep = Math.max(0, trajectory.length - 1);
  const safeIndex = Math.min(stepIndex, maxStep);
  const currentPoint = trajectory[safeIndex] || trajectory[0];
  const prevPoint = trajectory[Math.max(0, safeIndex - 1)] || currentPoint;
  const basePoint =
    baselineSimulation?.trajectory[
      Math.min(safeIndex, (baselineSimulation?.trajectory.length || 1) - 1)
    ] || null;

  // Color Palette (Switches seamlessly between Scientific Standard & Okabe-Ito Color-Blind Safe)
  const palette = useMemo(() => {
    if (labEnv.highContrastCvd) {
      return {
        vsPrimary: "#0072B2", // Okabe-Ito Blue
        vsLight: "#56B4E9", // Sky Blue
        vrPrimary: "#D55E00", // Vermilion (distinct from blue & green)
        vrRim: "#F0E442", // Yellow
        wbcPrimary: "#009E73", // Bluish-green
        rbcCore: "#CC79A7", // Reddish purple / crimson-safe
        rbcRim: "#F0E442",
        hypoxia: "#E69F00", // Orange
        payload: "#56B4E9",
      };
    }
    return {
      vsPrimary: "#5cf08a",
      vsLight: "#38BDF8",
      vrPrimary: "#E11D48",
      vrRim: "#FDE047",
      wbcPrimary: "#10B981",
      rbcCore: "#DC2626",
      rbcRim: "#FCA5A5",
      hypoxia: "#F59E0B",
      payload: "#38BDF8",
    };
  }, [labEnv.highContrastCvd]);

  const signatureKey = `${cancer.id}-${selectedAgents
    .map((a) => a.id)
    .join("_")}-${strategy}`;
  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(true);
  }, [signatureKey]);

  // Thermal & pH modulation alters mitotic playback pacing slightly
  const divisionSpeedFactor = useMemo(() => {
    const tempDelta = (labEnv.temperatureC - 37) * 0.08;
    const phPenalty = Math.abs(labEnv.phLevel - 7.35) * 0.25;
    const nutrientMod = labEnv.nutrientAvailabilityPct / 100;
    return Math.max(
      0.35,
      Math.min(1.8, (1 + tempDelta - phPenalty) * (0.65 + nutrientMod * 0.4))
    );
  }, [labEnv.nutrientAvailabilityPct, labEnv.phLevel, labEnv.temperatureC]);

  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = Math.max(
      28,
      Math.round(145 / (playbackSpeed * (0.7 + divisionSpeedFactor * 0.3)))
    );
    const timer = window.setInterval(() => {
      setStepIndex((prev) => (prev >= maxStep ? 0 : prev + 1));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [divisionSpeedFactor, isPlaying, maxStep, playbackSpeed]);

  // Procedural Structural Topology Generator seeded by mutation + sample hash so NO two samples ever look alike
  const topologySeedHex = useMemo(() => {
    const h = hashSeed(
      `${cancer.id}|${cancer.canonicalDrivers.join(",")}|${tmbMutPerMb.toFixed(
        1
      )}|${hypoxiaPct}|${labEnv.topologySeed}`
    );
    return `TOP-${h.toString(16).toUpperCase().slice(0, 6)}`;
  }, [cancer.canonicalDrivers, cancer.id, hypoxiaPct, labEnv.topologySeed, tmbMutPerMb]);

  const { cellLattice, vesselLoops } = useMemo(() => {
    const seed = hashSeed(
      `${cancer.id}|${cancer.canonicalDrivers.join(",")}|${tmbMutPerMb.toFixed(
        1
      )}|${hypoxiaPct}|${labEnv.topologySeed}`
    );
    const rng = mulberry32(seed);
    const cells: TumorCell3D[] = [];
    const total = 240;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const mutChaos = Math.min(1.65, 0.75 + tmbMutPerMb / 24);

    for (let i = 0; i < total; i++) {
      const u = (i + 0.5) / total;
      const zNorm = 1 - 2 * ((i * 0.6180339887 + rng() * 0.14) % 1);
      const xyScale = Math.sqrt(Math.max(0.05, 1 - zNorm * zNorm));
      const rNorm = Math.cbrt(u) * xyScale;
      const theta = i * goldenAngle + (rng() - 0.5) * 0.35;

      cells.push({
        id: i,
        baseAngle: theta,
        radialNorm: rNorm,
        zNorm,
        jitterPhase: rng() * Math.PI * 2,
        lobeAmps: [
          (0.08 + rng() * 0.14) * mutChaos,
          (0.06 + rng() * 0.12) * mutChaos,
          (0.05 + rng() * 0.1) * mutChaos,
          (0.04 + rng() * 0.08) * mutChaos,
        ],
        lobePhases: [rng() * 6.28, rng() * 6.28, rng() * 6.28],
        isResistantSlot: i % 7 === 0 || rng() < 0.08,
        mitosisSeed: Math.floor(rng() * 100),
        membraneDamageBase: rng(),
      });
    }

    const vessels = Array.from({ length: 8 }, (_, idx) => {
      const startAng = (idx / 8) * Math.PI * 2 + (rng() - 0.5) * 0.3;
      const endAng = startAng + (idx % 2 === 0 ? 0.88 : -0.84) + (rng() - 0.5) * 0.25;
      const zDepth = ((idx % 4) - 1.5) * 8 + (rng() - 0.5) * 4;
      return {
        idx,
        startAng,
        endAng,
        midOffset: (idx % 2 === 0 ? 0.42 : -0.42) + (rng() - 0.5) * 0.18,
        zDepth,
      };
    });

    return { cellLattice: cells, vesselLoops: vessels };
  }, [cancer.canonicalDrivers, cancer.id, hypoxiaPct, labEnv.topologySeed, tmbMutPerMb]);

  useEffect(() => {
    if (rbcsRef.current.length === 0) {
      rbcsRef.current = Array.from({ length: 72 }, (_, i) => ({
        id: i,
        vesselIdx: i % 8,
        t: (i * 0.137) % 1,
        radialOffset: (((i * 23) % 100) / 100 - 0.5) * 1.1,
        speed: 0.16 + (1 - Math.abs((((i * 23) % 100) / 100 - 0.5) * 1.1)) * 0.18,
        spinPhase: (i * 1.2) % (Math.PI * 2),
        spinRate: 1.4 + (i % 5) * 0.4,
        zOffset: ((i % 5) - 2) * 1.6,
        trail: [],
      }));
    }
    if (wbcsRef.current.length === 0) {
      wbcsRef.current = Array.from({ length: 54 }, (_, j) => {
        const ang = (j / 54) * Math.PI * 2;
        const z = ((j * 0.618) % 1) * 32 - 16;
        return {
          id: j,
          kind: j % 5 === 0 ? "NEUTROPHIL" : "CD8_TCELL",
          x: Math.cos(ang) * 125,
          y: Math.sin(ang) * 125,
          z,
          vx: Math.cos(ang + 1.3) * 0.5,
          vy: Math.sin(ang + 1.3) * 0.5,
          vz: 0,
          heading: ang + 1.3,
          orbitAngle: ang,
          infiltrationDepth: (j % 11) / 11,
          synapseCooldown: (j * 9) % 50,
          trail: [],
        };
      });
    }
  }, []);

  // Reactive Audio Telemetry & Proximity Zoom Soundscape Sync
  useEffect(() => {
    const metabolicRateNorm =
      divisionSpeedFactor * (0.55 + liveMutationRate / 18);
    labAudioEngine.updateTelemetry({
      soundEnabled: labEnv.soundEnabled,
      proximityAudioEnabled: labEnv.proximityAudioEnabled,
      metabolicRateNorm,
      opticalZoom: labEnv.opticalZoom,
    });
  }, [
    divisionSpeedFactor,
    labEnv.opticalZoom,
    labEnv.proximityAudioEnabled,
    labEnv.soundEnabled,
    liveMutationRate,
  ]);

  useEffect(() => {
    return () => {
      labAudioEngine.stop();
    };
  }, []);

  const killDelta = Math.max(
    0,
    prevPoint.totalVolumeCm3 - currentPoint.totalVolumeCm3
  );
  const proliferationActive =
    currentPoint.totalVolumeCm3 > prevPoint.totalVolumeCm3 * 1.0015;
  const meanAgentPermeability = useMemo(() => {
    if (selectedAgents.length === 0) return 0.35;
    return (
      selectedAgents.reduce((acc, a) => acc + a.bbbPenetration, 0) /
      selectedAgents.length
    );
  }, [selectedAgents]);

  // Specimen Cleanup Wave & Chamber Reset
  const triggerSpecimenCleanup = useCallback(
    (reason: string) => {
      if (flushWaveRef.current.active) return;
      flushWaveRef.current = { active: true, startedAt: performance.now() };
      pipetteResidueRef.current = 0;
      setChamberWastePct(4);
      debrisRef.current = [];
      drugMoleculesRef.current = [];
      labAudioEngine.playActionPulse("FLUSH");
      triggerLabHaptic(labEnv.hapticsEnabled, "FLUSH");
      setLastInterventionNote(
        `Automated PBS Cleanup Protocol active (${reason}) — flushing waste & resetting chamber baseline.`
      );
      onCleanupComplete?.(reason);
      window.setTimeout(() => {
        flushWaveRef.current.active = false;
      }, 1900);
    },
    [labEnv.hapticsEnabled, onCleanupComplete]
  );

  // Pipette dispense burst at screen coordinates
  const dispensePipetteAt = useCallback(
    (px: number, py: number, width: number, height: number, emitEvent = true) => {
      const cx = width / 2;
      const cy = height / 2;
      const maxVisualR = Math.min(width, height) * 0.37 * labEnv.opticalZoom;
      const chamberMaxMm = 36;
      const xMm = Number((((px - cx) / maxVisualR) * chamberMaxMm).toFixed(1));
      const yMm = Number((((py - cy) / maxVisualR) * chamberMaxMm).toFixed(1));

      const count = Math.max(8, Math.round(labEnv.pipetteFlowUlSec * 0.95));
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.6 + (labEnv.pipetteFlowUlSec / 25) * 1.4 + Math.random() * 1.1;
        drugMoleculesRef.current.push({
          x: px - cx + (Math.random() - 0.5) * 8,
          y: py - cy + (Math.random() - 0.5) * 8,
          z: labEnv.zFocusUm + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vz: (Math.random() - 0.5) * 0.35,
          life: 0,
          maxLife: 95 + Math.random() * 50,
          bound: false,
          isPipetteStream: true,
        });
      }

      const addedWaste = Math.min(
        18,
        (labEnv.pipetteFlowUlSec * labEnv.pipetteConcUm) / 48
      );
      pipetteResidueRef.current = Math.min(
        100,
        pipetteResidueRef.current + addedWaste
      );
      const nextWaste = Math.min(
        100,
        Math.round(pipetteResidueRef.current + killDelta * 80)
      );
      setChamberWastePct(nextWaste);

      if (emitEvent) {
        shockwavesRef.current.push({
          x: px,
          y: py,
          startedAt: performance.now(),
          color: palette.payload,
          label: `Pipette ${labEnv.pipetteFlowUlSec}μL/s @ ${labEnv.pipetteConcUm}μM`,
        });
        labAudioEngine.playActionPulse("PIPETTE");
        triggerLabHaptic(labEnv.hapticsEnabled, "PIPETTE");
        setLastInterventionNote(
          `Pipette dispensed ${labEnv.pipetteFlowUlSec} μL/s at ${labEnv.pipetteConcUm} μM (${xMm}, ${yMm}) mm — membrane stress elevated.`
        );
        onLabIntervention?.({
          type: "PIPETTE",
          xMm,
          yMm,
          day: currentPoint.day,
          concentrationUm: labEnv.pipetteConcUm,
          flowUlSec: labEnv.pipetteFlowUlSec,
        });
      }

      if (nextWaste >= 92) {
        triggerSpecimenCleanup("Cytotoxic Waste Threshold ≥92% Reached");
      }
    },
    [
      currentPoint.day,
      killDelta,
      labEnv.hapticsEnabled,
      labEnv.opticalZoom,
      labEnv.pipetteConcUm,
      labEnv.pipetteFlowUlSec,
      labEnv.zFocusUm,
      onLabIntervention,
      palette.payload,
      triggerSpecimenCleanup,
    ]
  );

  // Direct Canvas Manipulation
  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const maxVisualR =
        Math.min(rect.width, rect.height) * 0.37 * labEnv.opticalZoom;
      const xMm = Number((((px - cx) / maxVisualR) * 36).toFixed(1));
      const yMm = Number((((py - cy) / maxVisualR) * 36).toFixed(1));

      if (toolMode === "PIPETTE" && viewMode === "CONFOCAL_3D") {
        isPipettingRef.current = true;
        dispensePipetteAt(px, py, rect.width, rect.height, true);
        return;
      }

      if (viewMode !== "CONFOCAL_3D") {
        shockwavesRef.current.push({
          x: px,
          y: py,
          startedAt: performance.now(),
          color: palette.payload,
          label: "Molecular Tracer Pulse",
        });
        triggerLabHaptic(labEnv.hapticsEnabled, "TICK");
        return;
      }

      if (toolMode === "PROBE") {
        const rMm = Math.hypot(xMm, yMm);
        setLastInterventionNote(
          `3D Probe (${xMm}mm, ${yMm}mm, Z=${labEnv.zFocusUm}μm · r=${rMm.toFixed(
            1
          )}mm): Active DoF blur ±${labEnv.dofBlurStrength}px.`
        );
        shockwavesRef.current.push({
          x: px,
          y: py,
          startedAt: performance.now(),
          color: "#E2E8F0",
          label: `Focal Z=${labEnv.zFocusUm}μm`,
        });
        triggerLabHaptic(labEnv.hapticsEnabled, "TICK");
        return;
      }

      const now = performance.now();
      if (toolMode === "BOLUS") {
        dispensePipetteAt(px, py, rect.width, rect.height, false);
        shockwavesRef.current.push({
          x: px,
          y: py,
          startedAt: now,
          color: palette.payload,
          label: "Micro-Bolus +Drug",
        });
        labAudioEngine.playActionPulse("PIPETTE");
        triggerLabHaptic(labEnv.hapticsEnabled, "PIPETTE");
        setLastInterventionNote(
          `Injected drug micro-bolus at (${xMm}, ${yMm}) mm, Z=${labEnv.zFocusUm} μm on Day ${currentPoint.day}.`
        );
        onLabIntervention?.({
          type: "BOLUS",
          xMm,
          yMm,
          day: currentPoint.day,
        });
      } else if (toolMode === "IMMUNE") {
        shockwavesRef.current.push({
          x: px,
          y: py,
          startedAt: now,
          color: palette.wbcPrimary,
          label: "CD8+ & Neutrophil Infusion",
        });
        const relX = px - cx;
        const relY = py - cy;
        const sorted = [...wbcsRef.current].sort(
          (a, b) =>
            Math.hypot(a.x - relX, a.y - relY) - Math.hypot(b.x - relX, b.y - relY)
        );
        sorted.slice(0, 14).forEach((wbc, idx) => {
          const ang = (idx / 14) * Math.PI * 2;
          wbc.x = relX + Math.cos(ang) * 14;
          wbc.y = relY + Math.sin(ang) * 14;
          wbc.z = labEnv.zFocusUm + ((idx % 3) - 1) * 4;
          wbc.synapseCooldown = 0;
        });
        triggerLabHaptic(labEnv.hapticsEnabled, "PIPETTE");
        setLastInterventionNote(
          `Infused CD8+ T-cells & neutrophils at (${xMm}, ${yMm}) mm — cytolytic synapses boosted.`
        );
        onLabIntervention?.({
          type: "IMMUNE",
          xMm,
          yMm,
          day: currentPoint.day,
        });
      } else if (toolMode === "HYPOXIA") {
        shockwavesRef.current.push({
          x: px,
          y: py,
          startedAt: now,
          color: palette.hypoxia,
          label: "Hypoxia Stress +12%",
        });
        triggerLabHaptic(labEnv.hapticsEnabled, "RESISTANCE");
        setLastInterventionNote(
          `Applied localized ischemic hypoxia (+12%) at (${xMm}, ${yMm}) mm.`
        );
        onLabIntervention?.({
          type: "HYPOXIA",
          xMm,
          yMm,
          day: currentPoint.day,
        });
      }
    },
    [
      currentPoint.day,
      dispensePipetteAt,
      labEnv.dofBlurStrength,
      labEnv.hapticsEnabled,
      labEnv.opticalZoom,
      labEnv.zFocusUm,
      onLabIntervention,
      palette.hypoxia,
      palette.payload,
      palette.wbcPrimary,
      toolMode,
      viewMode,
    ]
  );

  // Compressed Time-Lapse Video Recorder using MediaRecorder on live Canvas stream
  const handleRecordTimelapse = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || isRecordingTimelapse) return;

    if (
      typeof MediaRecorder === "undefined" ||
      typeof canvas.captureStream !== "function"
    ) {
      // Fallback snapshot download when browser lacks captureStream
      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = `oncomatrix-microscope-snapshot-${topologySeedHex}.png`;
      a.click();
      setTimelapseStatus("Saved high-res slide capture (PNG)");
      window.setTimeout(() => setTimelapseStatus(""), 3000);
      return;
    }

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 2_200_000,
      });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `oncomatrix-timelapse-${cancer.id}-${topologySeedHex}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        setIsRecordingTimelapse(false);
        setTimelapseStatus("Downloaded compressed .webm time-lapse");
        window.setTimeout(() => setTimelapseStatus(""), 3500);
      };

      setIsRecordingTimelapse(true);
      setIsPlaying(true);
      setPlaybackSpeed(4);
      setTimelapseStatus("Recording 4× time-lapse (3.5s)...");
      recorder.start();
      window.setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, 3500);
    } catch {
      setIsRecordingTimelapse(false);
      setTimelapseStatus("Time-lapse unavailable in sandbox");
    }
  }, [cancer.id, isRecordingTimelapse, topologySeedHex]);

  // ===========================================================================
  // CONTINUOUS 60FPS 3D CONFOCAL / BRIGHT-FIELD / MOLECULAR RENDERING PIPELINE
  // ===========================================================================
  useEffect(() => {
    let animId = 0;
    const startClock = performance.now();

    const hasReagent = (id: ActiveChamberReagent["id"]) =>
      activeReagents.some((r) => r.id === id);

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const cssWidth = canvas.clientWidth || 720;
      const cssHeight = canvas.clientHeight || 460;
      if (
        canvas.width !== Math.floor(cssWidth * dpr) ||
        canvas.height !== Math.floor(cssHeight * dpr)
      ) {
        canvas.width = Math.floor(cssWidth * dpr);
        canvas.height = Math.floor(cssHeight * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const motionFactor = reducedMotionRef.current ? 0.12 : 1.0;
      const elapsedSec = ((now - startClock) / 1000) * motionFactor;
      const isBrightfield = labEnv.opticsMode === "BRIGHTFIELD";

      const ptr = pointerRef.current;
      const targetYaw = ptr.active
        ? ptr.normX * 0.44
        : autoParallaxOrbit
        ? Math.sin(elapsedSec * 0.42) * 0.28
        : 0.08;
      const targetPitch = ptr.active
        ? -ptr.normY * 0.36
        : autoParallaxOrbit
        ? Math.cos(elapsedSec * 0.33) * 0.17
        : -0.05;
      cameraAngleRef.current.yaw +=
        (targetYaw - cameraAngleRef.current.yaw) * 0.08;
      cameraAngleRef.current.pitch +=
        (targetPitch - cameraAngleRef.current.pitch) * 0.08;

      const camYaw = cameraAngleRef.current.yaw;
      const camPitch = cameraAngleRef.current.pitch;
      const focalLen = 440;
      const cx = cssWidth / 2;
      const cy = cssHeight / 2;

      const project3D = (x3: number, y3: number, z3: number) => {
        const cosY = Math.cos(camYaw);
        const sinY = Math.sin(camYaw);
        const x1 = x3 * cosY - z3 * sinY;
        const z1 = x3 * sinY + z3 * cosY;

        const cosP = Math.cos(camPitch);
        const sinP = Math.sin(camPitch);
        const y2 = y3 * cosP - z1 * sinP;
        const z2 = y3 * sinP + z1 * cosP;

        const persp = focalLen / Math.max(120, focalLen + z2 * 1.45);
        return {
          sx: cx + x1 * persp,
          sy: cy + y2 * persp,
          depthZ: z2,
          persp,
        };
      };

      // Background Illumination: Bright-Field Trans-Illumination vs Fluorescence Darkfield
      if (isBrightfield) {
        ctx.fillStyle = "#EBF1F6";
        ctx.fillRect(0, 0, cssWidth, cssHeight);
        const bfGrad = ctx.createRadialGradient(
          cx,
          cy,
          30,
          cx,
          cy,
          Math.max(cssWidth, cssHeight) * 0.62
        );
        bfGrad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
        bfGrad.addColorStop(0.75, "rgba(226, 232, 240, 0.72)");
        bfGrad.addColorStop(1, "rgba(148, 163, 184, 0.5)");
        ctx.fillStyle = bfGrad;
        ctx.fillRect(0, 0, cssWidth, cssHeight);
      } else {
        ctx.fillStyle = "#040810";
        ctx.fillRect(0, 0, cssWidth, cssHeight);
        const condGrad = ctx.createRadialGradient(
          cx,
          cy,
          24,
          cx,
          cy,
          Math.max(cssWidth, cssHeight) * 0.65
        );
        condGrad.addColorStop(0, "rgba(15, 28, 48, 0.45)");
        condGrad.addColorStop(0.65, "rgba(7, 13, 24, 0.75)");
        condGrad.addColorStop(1, "rgba(2, 4, 10, 0.96)");
        ctx.fillStyle = condGrad;
        ctx.fillRect(0, 0, cssWidth, cssHeight);
      }

      if (ocularMask) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, Math.min(cssWidth, cssHeight) * 0.47, 0, Math.PI * 2);
        ctx.clip();
      }

      const r0Mm = volumeCm3ToRadiusMm(simulation.initialVolumeCm3);
      const rCurrMm = volumeCm3ToRadiusMm(currentPoint.totalVolumeCm3);
      const rP90Mm = volumeCm3ToRadiusMm(currentPoint.p90VolumeCm3);
      const chamberMaxMm = 36;
      const maxVisualR = Math.min(cssWidth, cssHeight) * 0.37 * labEnv.opticalZoom;
      const mmToPx = (mm: number) =>
        Math.min(maxVisualR * 1.25, (mm / chamberMaxMm) * maxVisualR);

      const angSuppression =
        1 -
        (cancer.pathwayDependencies.angiogenesis -
          simulation.postTreatmentPathways.angiogenesis) *
          0.6;
      const effectiveHypoxiaFrac = Math.min(
        0.88,
        Math.max(0.06, (hypoxiaPct / 100) * angSuppression)
      );

      // Chemical Damage Intensity on cell membranes (combines drug dosing, pipette residue, pH stress, & thermal shift)
      const phStress = Math.abs(labEnv.phLevel - 7.3) * 0.25;
      const tempStress = Math.max(0, (labEnv.temperatureC - 38.2) * 0.14);
      const chemicalDamageLevel = Math.min(
        1,
        (currentPoint.dosingActive ? 0.28 + killDelta * 4.5 : 0.04) +
          pipetteResidueRef.current / 115 +
          phStress +
          tempStress
      );

      // =======================================================================
      // MODE B: INTERACTIVE 3D SUBCELLULAR & PROTEIN DOCKING DETAIL (400×)
      // =======================================================================
      if (viewMode === "SUBCELLULAR_400X") {
        // Capillary lumen along top with tumbling biconcave RBCs
        ctx.fillStyle = isBrightfield
          ? "rgba(220, 38, 38, 0.14)"
          : "rgba(127, 29, 29, 0.44)";
        ctx.fillRect(0, 0, cssWidth, 66);
        ctx.strokeStyle = "rgba(220, 38, 38, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 66);
        ctx.lineTo(cssWidth, 66);
        ctx.stroke();

        for (let i = 0; i < 10; i++) {
          const rx = ((i * 105 + elapsedSec * 62) % (cssWidth + 90)) - 45;
          const ry = 32 + Math.sin(i * 1.9 + elapsedSec * 1.8) * 14;
          const tilt = Math.cos(elapsedSec * 2.2 + i * 0.9);
          const discW = 14;
          const discH = Math.max(4.5, Math.abs(tilt) * 11);

          ctx.save();
          ctx.translate(rx, ry);
          ctx.rotate(Math.sin(elapsedSec + i) * 0.25);
          ctx.beginPath();
          ctx.ellipse(0, 0, discW, discH, 0, 0, Math.PI * 2);
          const rbcG = ctx.createRadialGradient(0, 0, 1, 0, 0, discW);
          rbcG.addColorStop(0, palette.rbcRim);
          rbcG.addColorStop(0.65, palette.rbcCore);
          rbcG.addColorStop(1, "#7F1D1D");
          ctx.fillStyle = rbcG;
          ctx.fill();
          ctx.restore();
        }

        // 3D Sub-Cellular Membrane Phospholipid Bilayer + Rotating Receptor-Drug Docking Complex
        const cellW = Math.min(205, (cssWidth - 96) / 3);
        const cellH = cssHeight - 140;
        const startX = (cssWidth - cellW * 3 - 24) / 2;
        const cellTop = 94;

        const defs = [
          {
            label: `${cancer.canonicalDrivers[0] || "Driver"} Receptor Pocket`,
            agPos: true,
            hit: 1.0,
          },
          {
            label: "3D Protein-Ligand / PROTAC Complex",
            agPos: true,
            hit: 0.94,
          },
          {
            label: "Bystander Lipid-Peroxidation Niche",
            agPos: false,
            hit: Math.min(1, meanAgentPermeability * 1.18),
          },
        ];

        defs.forEach((cd, idx) => {
          const x = startX + idx * (cellW + 12);
          const cxCell = x + cellW / 2;
          const cyCell = cellTop + cellH / 2;

          // Undulating pleomorphic membrane with lipid-bilayer pore fractures under high damage
          ctx.beginPath();
          const pts = 28;
          for (let p = 0; p <= pts; p++) {
            const ang = (p / pts) * Math.PI * 2;
            const pore =
              chemicalDamageLevel > 0.45 && p % 7 === 0
                ? -0.14 * chemicalDamageLevel
                : 0;
            const wob =
              1 + 0.045 * Math.sin(ang * 5 + elapsedSec * 1.5 + idx) + pore;
            const vx = cxCell + Math.cos(ang) * (cellW * 0.47 * wob);
            const vy = cyCell + Math.sin(ang) * (cellH * 0.47 * wob);
            if (p === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.closePath();
          ctx.fillStyle = isBrightfield
            ? "rgba(226, 232, 240, 0.55)"
            : cd.agPos
            ? "rgba(14, 165, 233, 0.14)"
            : "rgba(244, 63, 94, 0.14)";
          ctx.fill();
          ctx.strokeStyle = cd.agPos ? palette.vsLight : palette.vrPrimary;
          ctx.lineWidth = 2;
          ctx.stroke();

          // Center Panel: Interactive 3D Rotating Alpha-Helix Protein Binding Pocket + Small Molecule Dock
          if (idx === 1) {
            for (let h = 0; h < 22; h++) {
              const t = h / 21;
              const angle3 = t * Math.PI * 4 + elapsedSec * 1.2 + camYaw * 3;
              const hx = cxCell + Math.cos(angle3) * 30;
              const hy = cellTop + 44 + t * (cellH * 0.36);
              const hz = Math.sin(angle3);
              const radius = (4.2 + hz * 1.6) * (0.85 + labEnv.opticalZoom * 0.15);

              ctx.beginPath();
              ctx.arc(hx, hy, Math.max(2, radius), 0, Math.PI * 2);
              ctx.fillStyle =
                hz > 0
                  ? palette.vsLight
                  : isBrightfield
                  ? "rgba(71, 85, 105, 0.65)"
                  : "rgba(56, 189, 248, 0.42)";
              ctx.fill();

              // Docked covalent warhead ligand sphere
              if (h === 10 || h === 11) {
                ctx.beginPath();
                ctx.arc(
                  hx + 16 * Math.cos(camYaw * 2),
                  hy,
                  6.2,
                  0,
                  Math.PI * 2
                );
                ctx.fillStyle = palette.hypoxia;
                ctx.fill();
                ctx.strokeStyle = "#FFFFFF";
                ctx.lineWidth = 1;
                ctx.stroke();
              }
            }
          } else {
            // Mitochondria & Nucleus Organelles
            const nucR = Math.min(cellW, cellH) * 0.24;
            ctx.beginPath();
            ctx.ellipse(
              cxCell,
              cyCell + 28,
              nucR,
              nucR * 0.82,
              0.2,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = isBrightfield
              ? "rgba(99, 102, 241, 0.28)"
              : "rgba(30, 58, 138, 0.62)";
            ctx.fill();
            ctx.strokeStyle = hasReagent("SYTO9_DNA")
              ? "#A78BFA"
              : "rgba(147, 197, 253, 0.6)";
            ctx.stroke();

            // DNA dsDNA gamma-H2AX Foci
            if (currentPoint.dosingActive || hasReagent("SYTO9_DNA")) {
              const foci = Math.max(3, Math.round(6 * cd.hit));
              for (let f = 0; f < foci; f++) {
                const fa = f * 2.1 + idx + elapsedSec * 0.4;
                const fx = cxCell + Math.cos(fa) * 14;
                const fy = cyCell + 28 + Math.sin(fa) * 11;
                ctx.beginPath();
                ctx.arc(fx, fy, 2.3, 0, Math.PI * 2);
                ctx.fillStyle = hasReagent("MITO_ROS")
                  ? palette.vrPrimary
                  : palette.wbcPrimary;
                ctx.fill();
              }
            }
          }

          ctx.fillStyle = isBrightfield ? "#0F172A" : "#E2E8F0";
          ctx.font = "600 10.5px 'IBM Plex Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillText(cd.label, cxCell, cellTop + cellH - 10);
          ctx.textAlign = "left";
        });

        ctx.fillStyle = isBrightfield ? "#0F172A" : "rgba(248, 250, 252, 0.92)";
        ctx.font = "600 11px 'IBM Plex Mono', monospace";
        ctx.fillText(
          `3D MOLECULAR INTERACTION MODE · ${
            isBrightfield ? "BRIGHT-FIELD" : "FLUORESCENCE"
          } · pH ${labEnv.phLevel.toFixed(1)} · ${labEnv.temperatureC.toFixed(
            1
          )}°C`,
          14,
          cssHeight - 14
        );

        if (ocularMask) ctx.restore();
        ctx.restore();
        animId = window.requestAnimationFrame(renderFrame);
        return;
      }

      // =======================================================================
      // MODE C: SPLIT CONTROL VS ACTIVE EXPERIMENT BENCH
      // =======================================================================
      if (viewMode === "SPLIT_BENCH_CONTROL") {
        const halfW = cssWidth / 2;
        const maxSplitR = Math.min(halfW, cssHeight) * 0.36;

        const drawFlatSpheroid = (
          ox: number,
          oy: number,
          vol: number,
          resVol: number,
          imm: number,
          dosingOn: boolean,
          untreated: boolean,
          title: string
        ) => {
          const rMm = volumeCm3ToRadiusMm(vol);
          const rPx = Math.min(maxSplitR * 1.1, (rMm / chamberMaxMm) * maxSplitR);
          const count =
            vol <= 0.0005 ? 0 : Math.max(2, Math.min(160, Math.round((rPx / maxSplitR) * 160)));
          const resFrac = vol > 1e-7 ? Math.min(1, resVol / vol) : 0;
          const resCount = Math.round(count * resFrac);

          for (let i = 0; i < count; i++) {
            const cell = cellLattice[i];
            const px =
              ox + Math.cos(cell.baseAngle) * cell.radialNorm * Math.max(3, rPx - 2);
            const py =
              oy + Math.sin(cell.baseAngle) * cell.radialNorm * Math.max(3, rPx - 2);
            const isRes = i < resCount;
            const cr = Math.max(2.2, Math.min(4.2, rPx / 17));
            ctx.beginPath();
            ctx.arc(px, py, cr, 0, Math.PI * 2);
            ctx.fillStyle = isRes
              ? palette.vrPrimary
              : dosingOn && !untreated
              ? palette.vsLight
              : "#94A3B8";
            ctx.fill();
          }

          const wbcCount = untreated ? 5 : Math.max(4, Math.round((imm / 100) * 32));
          for (let k = 0; k < wbcCount; k++) {
            const ang = (k / wbcCount) * Math.PI * 2 + elapsedSec * 0.45;
            const dist = untreated ? rPx + 14 : rPx * (0.4 + (k % 5) * 0.14);
            ctx.beginPath();
            ctx.arc(
              ox + Math.cos(ang) * dist,
              oy + Math.sin(ang) * dist,
              2.7,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = palette.wbcPrimary;
            ctx.fill();
          }

          ctx.fillStyle = isBrightfield ? "#0F172A" : "#F8FAFC";
          ctx.font = "600 10.5px 'IBM Plex Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillText(title, ox, 22);
          ctx.fillStyle = isBrightfield ? "#475569" : "#94A3B8";
          ctx.font = "10px 'IBM Plex Mono', monospace";
          ctx.fillText(
            `r=${rMm.toFixed(1)}mm · V=${vol < 0.0005 ? "<0.0005" : vol.toFixed(2)}cm³`,
            ox,
            38
          );
          ctx.textAlign = "left";
        };

        drawFlatSpheroid(
          halfW * 0.5,
          cssHeight / 2 + 8,
          currentPoint.untreatedControlCm3,
          currentPoint.untreatedControlCm3 * 0.04,
          8,
          false,
          true,
          `UNTREATED CONTROL (DAY ${currentPoint.day})`
        );

        ctx.strokeStyle = isBrightfield
          ? "rgba(100, 116, 139, 0.35)"
          : "rgba(148, 163, 184, 0.35)";
        ctx.beginPath();
        ctx.moveTo(halfW, 10);
        ctx.lineTo(halfW, cssHeight - 28);
        ctx.stroke();

        drawFlatSpheroid(
          halfW * 1.5,
          cssHeight / 2 + 8,
          currentPoint.totalVolumeCm3,
          currentPoint.resistantVolumeCm3,
          currentPoint.immuneEffectorIndex,
          currentPoint.dosingActive,
          false,
          `ACTIVE EXPERIMENT (DAY ${currentPoint.day})`
        );

        if (ocularMask) ctx.restore();
        ctx.restore();
        animId = window.requestAnimationFrame(renderFrame);
        return;
      }

      // =======================================================================
      // MODE A: FULL 3D PARALLAX, LOCALIZED DOF BLUR, BRIGHT/FLUORESCENT & AR
      // =======================================================================
      const r0Px = mmToPx(r0Mm);
      const rCurrPx = mmToPx(rCurrMm);
      const rP90Px = mmToPx(rP90Mm);
      const totalV = Math.max(0, currentPoint.totalVolumeCm3);
      const resFrac =
        totalV > 1e-7 ? Math.min(1, currentPoint.resistantVolumeCm3 / totalV) : 0;

      // Active Reagent Fluid Tint Overlay
      if (activeReagents.length > 0) {
        activeReagents.slice(0, 3).forEach((reg, idx) => {
          const def = [
            { id: "FITC_ANNEXIN", tint: "rgba(16, 185, 129, 0.06)" },
            { id: "MITO_ROS", tint: "rgba(244, 63, 94, 0.06)" },
            { id: "CALCEIN_AM", tint: "rgba(56, 189, 248, 0.06)" },
            { id: "PIMO_HYPOXIA", tint: "rgba(245, 158, 11, 0.07)" },
            { id: "SYTO9_DNA", tint: "rgba(167, 139, 250, 0.06)" },
            { id: "TRYPAN_EXCLUSION", tint: "rgba(96, 165, 250, 0.07)" },
          ].find((x) => x.id === reg.id);
          if (def && idx < 3) {
            ctx.fillStyle = def.tint;
            ctx.fillRect(0, 0, cssWidth, cssHeight);
          }
        });
      }

      // Equatorial Scale & Monte Carlo Rings
      if (stainChannel === "COMPOSITE") {
        ctx.strokeStyle = isBrightfield
          ? "rgba(100, 116, 139, 0.22)"
          : "rgba(148, 163, 184, 0.14)";
        ctx.lineWidth = 1;
        for (const ringMm of [10, 20, 30]) {
          const rPx = mmToPx(ringMm);
          ctx.beginPath();
          for (let s = 0; s <= 48; s++) {
            const ang = (s / 48) * Math.PI * 2;
            const pt = project3D(Math.cos(ang) * rPx, Math.sin(ang) * rPx, 0);
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.stroke();
        }

        if (r0Px > 2) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          for (let s = 0; s <= 48; s++) {
            const ang = (s / 48) * Math.PI * 2;
            const pt = project3D(Math.cos(ang) * r0Px, Math.sin(ang) * r0Px, 0);
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.strokeStyle = isBrightfield
            ? "rgba(71, 85, 105, 0.45)"
            : "rgba(148, 163, 184, 0.42)";
          ctx.stroke();
          ctx.restore();
        }

        if (rP90Px > rCurrPx + 2) {
          ctx.save();
          ctx.setLineDash([2, 3]);
          ctx.beginPath();
          for (let s = 0; s <= 44; s++) {
            const ang = (s / 44) * Math.PI * 2;
            const pt = project3D(Math.cos(ang) * rP90Px, Math.sin(ang) * rP90Px, 0);
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.strokeStyle = `${palette.vsLight}55`;
          ctx.stroke();
          ctx.restore();
        }
      }

      const getVesselPoint3D = (vIdx: number, t: number) => {
        const vp = vesselLoops[vIdx];
        const outerR = Math.max(r0Px + 42, rCurrPx + 36, maxVisualR * 0.78);
        const midR = Math.max(rCurrPx * 0.75, outerR * 0.62);
        const sx = Math.cos(vp.startAng) * outerR;
        const sy = Math.sin(vp.startAng) * outerR;
        const ex = Math.cos(vp.endAng) * outerR;
        const ey = Math.sin(vp.endAng) * outerR;
        const ctrlX =
          Math.cos((vp.startAng + vp.endAng) / 2 + vp.midOffset) * midR;
        const ctrlY =
          Math.sin((vp.startAng + vp.endAng) / 2 + vp.midOffset) * midR;
        const omt = 1 - t;
        return {
          x: omt * omt * sx + 2 * omt * t * ctrlX + t * t * ex,
          y: omt * omt * sy + 2 * omt * t * ctrlY + t * t * ey,
          z: vp.zDepth + Math.sin(t * Math.PI) * (vp.idx % 2 === 0 ? 12 : -12),
          tx: 2 * omt * (ctrlX - sx) + 2 * t * (ex - ctrlX),
          ty: 2 * omt * (ctrlY - sy) + 2 * t * (ey - ctrlY),
        };
      };

      // Helper for localized Optical Depth-of-Field lens blur (quantized into crisp 0..4px filter bands)
      const computeFocusParams = (zCoord: number) => {
        const dist = Math.abs(zCoord - labEnv.zFocusUm);
        const inFocus = dist < 5.5;
        const blurPx =
          labEnv.dofBlurStrength <= 0.2 || dist < 6
            ? 0
            : Math.min(
                labEnv.dofBlurStrength,
                Math.round(((dist - 5.5) / 24) * labEnv.dofBlurStrength * 2) / 2
              );
        const dofAlpha = Math.max(0.24, 1 - dist / 34);
        return { inFocus, blurPx, dofAlpha };
      };

      interface Renderable3D {
        depthZ: number;
        blurPx: number;
        draw: () => void;
      }
      const drawQueue: Renderable3D[] = [];

      // A) 3D Angiogenic Blood Vessels + Biconcave Red Blood Cells + AR Trajectory Vectors
      if (
        showVesselsAndRbcs &&
        (stainChannel === "COMPOSITE" || stainChannel === "PAYLOAD_FITC")
      ) {
        const vesselAlpha = Math.max(0.28, 0.72 * angSuppression);
        vesselLoops.forEach((vp) => {
          const midPt = getVesselPoint3D(vp.idx, 0.5);
          const projMid = project3D(midPt.x, midPt.y, midPt.z);
          const focus = computeFocusParams(midPt.z);
          drawQueue.push({
            depthZ: projMid.depthZ - 2,
            blurPx: Math.min(2, focus.blurPx * 0.5),
            draw: () => {
              ctx.beginPath();
              for (let s = 0; s <= 18; s++) {
                const p3 = getVesselPoint3D(vp.idx, s / 18);
                const p2 = project3D(p3.x, p3.y, p3.z);
                if (s === 0) ctx.moveTo(p2.sx, p2.sy);
                else ctx.lineTo(p2.sx, p2.sy);
              }
              ctx.strokeStyle = isBrightfield
                ? `rgba(185, 28, 28, ${(vesselAlpha * 0.38).toFixed(2)})`
                : `rgba(127, 29, 29, ${(vesselAlpha * 0.72).toFixed(2)})`;
              ctx.lineWidth = 6.2 * projMid.persp * labEnv.opticalZoom;
              ctx.lineCap = "round";
              ctx.stroke();

              ctx.strokeStyle = `${palette.rbcCore}${Math.round(
                vesselAlpha * 115
              )
                .toString(16)
                .padStart(2, "0")}`;
              ctx.lineWidth = 2 * projMid.persp;
              ctx.stroke();
            },
          });
        });

        rbcsRef.current.forEach((rbc) => {
          rbc.t = (rbc.t + rbc.speed * 0.008 * motionFactor) % 1;
          rbc.spinPhase += rbc.spinRate * 0.04 * motionFactor;
          const vPos = getVesselPoint3D(rbc.vesselIdx, rbc.t);
          const normLen = Math.max(1, Math.hypot(vPos.tx, vPos.ty));
          const perpX = (-vPos.ty / normLen) * rbc.radialOffset * 3.2;
          const perpY = (vPos.tx / normLen) * rbc.radialOffset * 3.2;
          const rbcZ = vPos.z + rbc.zOffset;
          const p2 = project3D(vPos.x + perpX, vPos.y + perpY, rbcZ);
          const focus = computeFocusParams(rbcZ);

          if (labEnv.arTrajectoryOverlay && rbc.id % 4 === 0) {
            rbc.trail.push({ x: p2.sx, y: p2.sy });
            if (rbc.trail.length > 10) rbc.trail.shift();
          } else if (!labEnv.arTrajectoryOverlay && rbc.trail.length > 0) {
            rbc.trail = [];
          }

          const distFromCenter = Math.hypot(vPos.x, vPos.y);
          const nearHypoxic = distFromCenter < Math.max(25, rCurrPx * 0.9);

          drawQueue.push({
            depthZ: p2.depthZ,
            blurPx: focus.blurPx,
            draw: () => {
              const discR = 4.3 * p2.persp * Math.min(1.4, labEnv.opticalZoom);
              const tilt = Math.cos(rbc.spinPhase);
              const hR = Math.max(1.6, Math.abs(tilt) * discR);
              const flowAngle = Math.atan2(vPos.ty, vPos.tx);

              ctx.save();
              ctx.translate(p2.sx, p2.sy);
              ctx.rotate(flowAngle + Math.sin(rbc.spinPhase) * 0.4);
              ctx.globalAlpha = focus.dofAlpha;

              ctx.beginPath();
              ctx.ellipse(0, 0, discR, hR, 0, 0, Math.PI * 2);
              const g = ctx.createRadialGradient(0, 0, 0.2, 0, 0, discR);
              g.addColorStop(0, nearHypoxic ? "#FEE2E2" : palette.rbcRim);
              g.addColorStop(0.55, nearHypoxic ? "#991B1B" : palette.rbcCore);
              g.addColorStop(1, "#7F1D1D");
              ctx.fillStyle = g;
              ctx.fill();
              ctx.strokeStyle = isBrightfield ? "#7F1D1D" : "rgba(248, 113, 113, 0.58)";
              ctx.lineWidth = 0.7;
              ctx.stroke();
              ctx.restore();

              // AR Trajectory Tracking Vector & Tag on Sampled Erythrocytes
              if (labEnv.arTrajectoryOverlay && rbc.id % 6 === 0) {
                if (rbc.trail.length > 2) {
                  ctx.beginPath();
                  rbc.trail.forEach((pt, idx) =>
                    idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
                  );
                  ctx.strokeStyle = `${palette.rbcRim}99`;
                  ctx.lineWidth = 1;
                  ctx.stroke();
                }
                const vxVec = (vPos.tx / normLen) * 16;
                const vyVec = (vPos.ty / normLen) * 16;
                ctx.strokeStyle = isBrightfield ? "#991B1B" : "#FCA5A5";
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(p2.sx, p2.sy);
                ctx.lineTo(p2.sx + vxVec, p2.sy + vyVec);
                ctx.stroke();

                ctx.fillStyle = isBrightfield ? "#7F1D1D" : "#FECACA";
                ctx.font = "600 8.5px 'IBM Plex Mono', monospace";
                ctx.fillText(
                  `RBC-${String(rbc.id).padStart(2, "0")} ${(rbc.speed * 190).toFixed(
                    0
                  )}μm/s`,
                  p2.sx + 7,
                  p2.sy - 6
                );
              }
            },
          });
        });
      }

      // B) Hypoxic Core Sphere
      if (
        showHypoxicCore &&
        rCurrPx > 5 &&
        (stainChannel === "COMPOSITE" ||
          stainChannel === "HYPOXIA_PIMO" ||
          hasReagent("PIMO_HYPOXIA"))
      ) {
        const hypR = rCurrPx * Math.sqrt(effectiveHypoxiaFrac);
        const hypProj = project3D(0, 0, 0);
        drawQueue.push({
          depthZ: hypProj.depthZ + 4,
          blurPx: 0,
          draw: () => {
            const g = ctx.createRadialGradient(
              hypProj.sx,
              hypProj.sy,
              0,
              hypProj.sx,
              hypProj.sy,
              hypR * hypProj.persp
            );
            const alpha =
              stainChannel === "HYPOXIA_PIMO" || hasReagent("PIMO_HYPOXIA")
                ? 0.56
                : 0.28;
            g.addColorStop(0, `${palette.hypoxia}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`);
            g.addColorStop(1, `${palette.hypoxia}00`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(hypProj.sx, hypProj.sy, hypR * hypProj.persp, 0, Math.PI * 2);
            ctx.fill();
          },
        });
      }

      // C) 3D Pleomorphic Cancer Cells with Structural Topology + Membrane Damage-over-Time
      const areaRatio = Math.min(
        1.45,
        totalV <= 1e-5 ? 0 : Math.pow(rCurrMm / Math.max(1, r0Mm), 2)
      );
      const activeCellCount =
        totalV <= 0.0005
          ? 0
          : Math.max(
              1,
              Math.min(
                cellLattice.length,
                Math.round(cellLattice.length * Math.min(1, areaRatio))
              )
            );
      const targetResCells = Math.round(activeCellCount * resFrac);
      let resDrawn = 0;
      const dimNonComposite = stainChannel === "COMPOSITE" ? 1 : 0.28;

      for (let i = 0; i < activeCellCount; i++) {
        const cell = cellLattice[i];
        const osc =
          Math.sin(elapsedSec * (1.2 + divisionSpeedFactor * 0.4) + cell.jitterPhase) *
          1.1;
        const distXY = cell.radialNorm * Math.max(4, rCurrPx - 3) + osc;
        const ang = cell.baseAngle + Math.cos(elapsedSec * 0.32 + cell.id) * 0.015;
        const x3 = Math.cos(ang) * distXY;
        const y3 = Math.sin(ang) * distXY;
        const z3 = cell.zNorm * Math.min(26, Math.max(8, rCurrPx * 0.24));

        const isRes =
          resDrawn < targetResCells &&
          (cell.isResistantSlot ||
            i >= activeCellCount - (targetResCells - resDrawn));
        if (isRes) resDrawn++;

        const p2 = project3D(x3, y3, z3);
        const focus = computeFocusParams(z3);
        const defocusScale = focus.inFocus
          ? 1.0
          : 1 + Math.min(0.4, Math.abs(z3 - labEnv.zFocusUm) / 48);

        const baseR =
          Math.max(3.2, Math.min(7.2, rCurrPx / 15)) *
          p2.persp *
          Math.min(1.5, 0.8 + labEnv.opticalZoom * 0.22) *
          defocusScale;

        const cellDamage = Math.max(
          0,
          chemicalDamageLevel - cell.membraneDamageBase * 0.35
        );

        drawQueue.push({
          depthZ: p2.depthZ,
          blurPx: focus.blurPx,
          draw: () => {
            ctx.save();
            ctx.globalAlpha = focus.dofAlpha * dimNonComposite;

            if (isRes) {
              ctx.beginPath();
              const verts = 12;
              for (let v = 0; v <= verts; v++) {
                const va = (v / verts) * Math.PI * 2;
                const damageJagged =
                  cellDamage > 0.38 && v % 3 === 0 ? -0.25 * cellDamage : 0;
                const spike =
                  1 +
                  cell.lobeAmps[0] *
                    1.65 *
                    Math.cos(va * 3 + cell.lobePhases[0]) +
                  (v % 2 === 0 ? 0.26 : -0.14) +
                  damageJagged;
                const vx = p2.sx + Math.cos(va) * baseR * spike * 1.15;
                const vy = p2.sy + Math.sin(va) * baseR * spike * 0.88;
                if (v === 0) ctx.moveTo(vx, vy);
                else ctx.lineTo(vx, vy);
              }
              ctx.closePath();
              ctx.fillStyle = palette.vrPrimary;
              ctx.fill();
              ctx.strokeStyle = hasReagent("MITO_ROS")
                ? "#F43F5E"
                : focus.inFocus
                ? palette.vrRim
                : `${palette.vrRim}66`;
              ctx.lineWidth = focus.inFocus ? 1.1 : 0.6;
              ctx.stroke();

              if (focus.inFocus) {
                ctx.beginPath();
                ctx.ellipse(
                  p2.sx,
                  p2.sy,
                  baseR * 0.5,
                  baseR * 0.34,
                  ang,
                  0,
                  Math.PI * 2
                );
                ctx.fillStyle = isBrightfield ? "#881337" : "rgba(136, 19, 55, 0.85)";
                ctx.fill();
              }
            } else {
              const isMitotic =
                proliferationActive &&
                divisionSpeedFactor > 0.55 &&
                cell.mitosisSeed < 18 &&
                cell.radialNorm > 0.45;
              const stretch = isMitotic ? 1.42 : 1.0;

              ctx.save();
              ctx.translate(p2.sx, p2.sy);
              ctx.rotate(ang);

              // Procedural Fourier-Harmonic Membrane + Cytotoxic Pore Fractures
              ctx.beginPath();
              const pts = 12;
              for (let s = 0; s <= pts; s++) {
                const sa = (s / pts) * Math.PI * 2;
                const poreIndent =
                  cellDamage > 0.42 && s % 4 === 1 ? -0.32 * cellDamage : 0;
                const rMod =
                  1 +
                  cell.lobeAmps[0] * Math.sin(sa * 2 + cell.lobePhases[0]) +
                  cell.lobeAmps[1] * Math.cos(sa * 3 + cell.lobePhases[1]) +
                  cell.lobeAmps[3] * Math.sin(sa * 5 + cell.lobePhases[2]) +
                  poreIndent;
                const pinch = isMitotic
                  ? 1 - 0.32 * Math.pow(Math.sin(sa), 2)
                  : 1;
                const px = Math.cos(sa) * baseR * rMod * stretch;
                const py = Math.sin(sa) * baseR * rMod * pinch;
                if (s === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();

              if (hasReagent("TRYPAN_EXCLUSION") && cellDamage > 0.45) {
                ctx.fillStyle = isBrightfield
                  ? "rgba(30, 64, 175, 0.68)"
                  : "rgba(96, 165, 250, 0.72)";
              } else if (hasReagent("CALCEIN_AM") && cellDamage < 0.45) {
                ctx.fillStyle = "rgba(56, 189, 248, 0.62)";
              } else {
                ctx.fillStyle = isBrightfield
                  ? currentPoint.dosingActive
                    ? "rgba(2, 132, 199, 0.28)"
                    : "rgba(100, 116, 139, 0.34)"
                  : currentPoint.dosingActive
                  ? `${palette.vsLight}66`
                  : "rgba(148, 163, 184, 0.42)";
              }
              ctx.fill();

              ctx.strokeStyle =
                hasReagent("FITC_ANNEXIN") && cellDamage > 0.32
                  ? palette.wbcPrimary
                  : isBrightfield
                  ? "#1E293B"
                  : palette.vsLight;
              ctx.lineWidth = focus.inFocus ? 1.0 : 0.55;
              ctx.stroke();

              // High N:C Chromatin Nucleus / Dividing Daughter Poles
              if (isMitotic) {
                for (const sign of [-1, 1]) {
                  ctx.beginPath();
                  ctx.arc(sign * baseR * 0.58, 0, baseR * 0.34, 0, Math.PI * 2);
                  ctx.fillStyle = hasReagent("SYTO9_DNA")
                    ? "#A78BFA"
                    : isBrightfield
                    ? "#1E3A8A"
                    : "#BAE6FD";
                  ctx.fill();
                }
              } else if (focus.inFocus) {
                ctx.beginPath();
                ctx.ellipse(
                  baseR * 0.08,
                  -baseR * 0.06,
                  baseR * 0.54,
                  baseR * 0.44,
                  0.4,
                  0,
                  Math.PI * 2
                );
                ctx.fillStyle = hasReagent("SYTO9_DNA")
                  ? "#7C3AED"
                  : isBrightfield
                  ? "#334155"
                  : currentPoint.dosingActive
                  ? "#0E7490"
                  : "#334155";
                ctx.fill();

                ctx.beginPath();
                ctx.arc(baseR * 0.16, -baseR * 0.1, baseR * 0.16, 0, Math.PI * 2);
                ctx.fillStyle = isBrightfield
                  ? "#0F172A"
                  : "rgba(224, 242, 254, 0.78)";
                ctx.fill();
              }

              // Procedural Membrane Damage-Over-Time Apoptotic Blebbing & Fractures
              if (
                cellDamage > 0.36 &&
                (cell.id + Math.floor(elapsedSec * 5)) % 5 === 0
              ) {
                ctx.beginPath();
                ctx.arc(baseR * 0.92, 0, baseR * (0.28 + cellDamage * 0.18), 0, Math.PI * 2);
                ctx.arc(-baseR * 0.78, baseR * 0.46, baseR * 0.28, 0, Math.PI * 2);
                ctx.fillStyle = hasReagent("FITC_ANNEXIN")
                  ? "#34D399"
                  : palette.wbcPrimary;
                ctx.fill();
              }

              ctx.restore();
            }
            ctx.restore();
          },
        });
      }

      // D) 3D Motile White Blood Cells + AR Tracking Vectors
      if (
        showWbcs &&
        (stainChannel === "COMPOSITE" || stainChannel === "IMMUNE_TRITC")
      ) {
        const immStrength = Math.min(
          1,
          Math.max(0.08, currentPoint.immuneEffectorIndex / 100)
        );
        const visibleWbcCount = Math.max(
          5,
          Math.round(wbcsRef.current.length * immStrength)
        );

        for (let k = 0; k < visibleWbcCount; k++) {
          const wbc = wbcsRef.current[k];
          wbc.orbitAngle += 0.014 * motionFactor * (0.65 + (k % 3) * 0.2);

          const targetBand =
            rCurrPx > 4
              ? rCurrPx * (0.26 + (1 - immStrength * 0.72) * wbc.infiltrationDepth)
              : 16 + wbc.infiltrationDepth * 26;
          const tx = Math.cos(wbc.orbitAngle) * targetBand;
          const ty = Math.sin(wbc.orbitAngle) * targetBand;
          const tz = Math.sin(elapsedSec * 0.7 + k) * Math.min(18, rCurrPx * 0.25);

          wbc.vx = wbc.vx * 0.87 + (tx - wbc.x) * 0.032;
          wbc.vy = wbc.vy * 0.87 + (ty - wbc.y) * 0.032;
          wbc.vz = wbc.vz * 0.87 + (tz - wbc.z) * 0.032;
          wbc.x += wbc.vx * motionFactor;
          wbc.y += wbc.vy * motionFactor;
          wbc.z += wbc.vz * motionFactor;

          if (Math.hypot(wbc.vx, wbc.vy) > 0.08) {
            wbc.heading = Math.atan2(wbc.vy, wbc.vx);
          }

          if (wbc.synapseCooldown > 0) {
            wbc.synapseCooldown -= 1;
          } else if (
            rCurrPx > 5 &&
            activeCellCount > 0 &&
            Math.hypot(wbc.x, wbc.y) < rCurrPx + 5
          ) {
            wbc.synapseCooldown = 65 + (wbc.id % 35);
            debrisRef.current.push({
              x: wbc.x,
              y: wbc.y,
              z: wbc.z,
              vx: (Math.random() - 0.5) * 0.5,
              vy: (Math.random() - 0.5) * 0.5,
              radius: 2.2,
              startedAt: now,
              color: palette.wbcPrimary,
            });
          }

          const p2 = project3D(wbc.x, wbc.y, wbc.z);
          const focus = computeFocusParams(wbc.z);
          const wbcR =
            (wbc.kind === "NEUTROPHIL" ? 5.8 : 4.3) *
            p2.persp *
            Math.min(1.45, 0.82 + labEnv.opticalZoom * 0.2);

          if (labEnv.arTrajectoryOverlay && wbc.id % 4 === 0) {
            wbc.trail.push({ x: p2.sx, y: p2.sy });
            if (wbc.trail.length > 12) wbc.trail.shift();
          } else if (!labEnv.arTrajectoryOverlay && wbc.trail.length > 0) {
            wbc.trail = [];
          }

          drawQueue.push({
            depthZ: p2.depthZ,
            blurPx: focus.blurPx,
            draw: () => {
              ctx.save();
              ctx.translate(p2.sx, p2.sy);
              ctx.rotate(wbc.heading);
              ctx.globalAlpha = focus.dofAlpha;

              if (wbc.kind === "NEUTROPHIL") {
                ctx.beginPath();
                for (let s = 0; s <= 12; s++) {
                  const sa = (s / 12) * Math.PI * 2;
                  const pseudo =
                    1 +
                    0.22 * Math.cos(sa - elapsedSec * 3.5 + wbc.id) +
                    (Math.cos(sa) > 0.4 ? 0.28 : 0);
                  const px = Math.cos(sa) * wbcR * pseudo;
                  const py = Math.sin(sa) * wbcR * 0.86 * pseudo;
                  if (s === 0) ctx.moveTo(px, py);
                  else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fillStyle = `${palette.wbcPrimary}66`;
                ctx.fill();
                ctx.strokeStyle = palette.wbcPrimary;
                ctx.lineWidth = 1.05;
                ctx.stroke();

                const lobes = [
                  [-wbcR * 0.34, -wbcR * 0.14],
                  [wbcR * 0.05, wbcR * 0.22],
                  [wbcR * 0.3, -wbcR * 0.16],
                ];
                ctx.strokeStyle = "#065F46";
                ctx.lineWidth = 1.0;
                ctx.beginPath();
                ctx.moveTo(lobes[0][0], lobes[0][1]);
                ctx.lineTo(lobes[1][0], lobes[1][1]);
                ctx.lineTo(lobes[2][0], lobes[2][1]);
                ctx.stroke();
                lobes.forEach(([lx, ly]) => {
                  ctx.beginPath();
                  ctx.arc(lx, ly, wbcR * 0.24, 0, Math.PI * 2);
                  ctx.fillStyle = "#047857";
                  ctx.fill();
                });
              } else {
                ctx.beginPath();
                ctx.moveTo(wbcR * 1.35, 0);
                ctx.quadraticCurveTo(wbcR * 0.4, wbcR * 0.95, -wbcR * 1.15, wbcR * 0.35);
                ctx.lineTo(-wbcR * 1.35, 0);
                ctx.lineTo(-wbcR * 1.15, -wbcR * 0.35);
                ctx.quadraticCurveTo(wbcR * 0.4, -wbcR * 0.95, wbcR * 1.35, 0);
                ctx.closePath();

                ctx.fillStyle = `${palette.wbcPrimary}78`;
                ctx.fill();
                ctx.strokeStyle = palette.wbcPrimary;
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.beginPath();
                ctx.arc(-wbcR * 0.12, 0, wbcR * 0.52, 0, Math.PI * 2);
                ctx.fillStyle = "#064E3B";
                ctx.fill();

                if (wbc.synapseCooldown > 50) {
                  ctx.beginPath();
                  ctx.arc(wbcR * 1.1, 0, wbcR * 0.75, 0, Math.PI * 2);
                  ctx.strokeStyle = palette.wbcPrimary;
                  ctx.lineWidth = 1.2;
                  ctx.stroke();
                }
              }
              ctx.restore();

              if (labEnv.arTrajectoryOverlay && wbc.id % 6 === 0) {
                if (wbc.trail.length > 2) {
                  ctx.beginPath();
                  wbc.trail.forEach((pt, idx) =>
                    idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
                  );
                  ctx.strokeStyle = `${palette.wbcPrimary}88`;
                  ctx.lineWidth = 1;
                  ctx.stroke();
                }
                ctx.strokeStyle = palette.wbcPrimary;
                ctx.lineWidth = 1;
                ctx.strokeRect(p2.sx - 7, p2.sy - 7, 14, 14);
                ctx.fillStyle = isBrightfield ? "#065F46" : "#6EE7B7";
                ctx.font = "600 8.5px 'IBM Plex Mono', monospace";
                ctx.fillText(
                  `${wbc.kind === "NEUTROPHIL" ? "PMN" : "CD8"}-${wbc.id}`,
                  p2.sx + 9,
                  p2.sy - 5
                );
              }
            },
          });
        }
      }

      // E) Diffusing Drug Tracer & Pipette Liquid Molecules
      if (
        showPayloadField &&
        (currentPoint.dosingActive || drugMoleculesRef.current.length > 0) &&
        (stainChannel === "COMPOSITE" || stainChannel === "PAYLOAD_FITC")
      ) {
        const molecules = drugMoleculesRef.current;
        if (currentPoint.dosingActive && selectedAgents.length > 0) {
          while (molecules.length < 85) {
            const ang = Math.random() * Math.PI * 2;
            const spawnR = Math.max(rCurrPx + 12, r0Px + 18);
            const spd = (0.38 + meanAgentPermeability * 0.82) * motionFactor;
            molecules.push({
              x: Math.cos(ang) * spawnR,
              y: Math.sin(ang) * spawnR,
              z: (Math.random() - 0.5) * 24,
              vx: -Math.cos(ang) * spd + (Math.random() - 0.5) * 0.25,
              vy: -Math.sin(ang) * spd + (Math.random() - 0.5) * 0.25,
              vz: (Math.random() - 0.5) * 0.2,
              life: 0,
              maxLife: 75 + Math.random() * 50,
              bound: false,
            });
          }
        }

        for (let m = molecules.length - 1; m >= 0; m--) {
          const mol = molecules[m];
          mol.x += mol.vx * motionFactor;
          mol.y += mol.vy * motionFactor;
          mol.z += mol.vz * motionFactor;
          mol.life += 1;

          const dC = Math.hypot(mol.x, mol.y);
          if (!mol.bound && dC < rCurrPx && Math.random() < 0.045) {
            mol.bound = true;
            mol.vx *= 0.08;
            mol.vy *= 0.08;
            mol.vz *= 0.08;
          }

          if (mol.life >= mol.maxLife || dC > maxVisualR * 1.45) {
            molecules.splice(m, 1);
            continue;
          }

          const p2 = project3D(mol.x, mol.y, mol.z);
          const alpha =
            (1 - mol.life / mol.maxLife) * (mol.bound ? 0.95 : 0.72);
          const focus = computeFocusParams(mol.z);

          drawQueue.push({
            depthZ: p2.depthZ,
            blurPx: Math.min(2, focus.blurPx * 0.6),
            draw: () => {
              ctx.beginPath();
              ctx.arc(
                p2.sx,
                p2.sy,
                (mol.isPipetteStream ? 2.5 : mol.bound ? 2.2 : 1.4) * p2.persp,
                0,
                Math.PI * 2
              );
              ctx.fillStyle = mol.isPipetteStream
                ? `rgba(14, 165, 233, ${alpha.toFixed(2)})`
                : `${palette.payload}${Math.round(alpha * 255)
                    .toString(16)
                    .padStart(2, "0")}`;
              ctx.fill();
            },
          });
        }
      }

      // F) Apoptotic / Granzyme Sparks
      for (let d = debrisRef.current.length - 1; d >= 0; d--) {
        const deb = debrisRef.current[d];
        const age = now - deb.startedAt;
        if (age > 950) {
          debrisRef.current.splice(d, 1);
          continue;
        }
        const p2 = project3D(deb.x, deb.y, deb.z);
        const prog = age / 950;
        drawQueue.push({
          depthZ: p2.depthZ,
          blurPx: 0,
          draw: () => {
            ctx.beginPath();
            ctx.arc(p2.sx, p2.sy, (4 + prog * 13) * p2.persp, 0, Math.PI * 2);
            ctx.strokeStyle = `${palette.wbcPrimary}${Math.round(
              (1 - prog) * 185
            )
              .toString(16)
              .padStart(2, "0")}`;
            ctx.lineWidth = 1.25;
            ctx.stroke();
          },
        });
      }

      // SORT BACK-TO-FRONT BY DEPTH Z & APPLY LOCALIZED OPTICAL BLUR BANDS
      drawQueue.sort((a, b) => b.depthZ - a.depthZ);
      let activeBlur = -1;
      for (let q = 0; q < drawQueue.length; q++) {
        const item = drawQueue[q];
        const quantizedBlur = item.blurPx >= 0.8 ? Math.round(item.blurPx) : 0;
        if (quantizedBlur !== activeBlur) {
          activeBlur = quantizedBlur;
          ctx.filter = quantizedBlur > 0 ? `blur(${quantizedBlur}px)` : "none";
        }
        item.draw();
      }
      ctx.filter = "none";

      // Automated Specimen Cleanup Visual PBS Flush Sweep Wave
      if (flushWaveRef.current.active) {
        const flushProg = Math.min(
          1,
          (now - flushWaveRef.current.startedAt) / 1850
        );
        const waveX = -80 + flushProg * (cssWidth + 160);
        const fGrad = ctx.createLinearGradient(waveX - 90, 0, waveX + 35, 0);
        fGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
        fGrad.addColorStop(0.55, "rgba(56, 189, 248, 0.34)");
        fGrad.addColorStop(0.92, "rgba(186, 230, 253, 0.65)");
        fGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = fGrad;
        ctx.fillRect(0, 0, cssWidth, cssHeight);

        ctx.fillStyle = isBrightfield ? "#0369A1" : "#BAE6FD";
        ctx.font = "700 12px 'IBM Plex Mono', monospace";
        ctx.fillText(
          "PBS BUFFER FLUSH · SPECIMEN CLEANUP IN PROGRESS",
          Math.max(16, Math.min(cssWidth - 360, waveX - 180)),
          cy
        );
      }

      if (activeCellCount === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.strokeStyle = palette.wbcPrimary;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = palette.wbcPrimary;
        ctx.font = "600 11px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("CLONOGENIC EXTINCTION (<0.0005 cm³)", cx, cy - 34);
        ctx.textAlign = "left";
      }

      for (let w = shockwavesRef.current.length - 1; w >= 0; w--) {
        const sw = shockwavesRef.current[w];
        const age = now - sw.startedAt;
        if (age > 1400) {
          shockwavesRef.current.splice(w, 1);
          continue;
        }
        const prog = age / 1400;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, 8 + prog * 70, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = (1 - prog) * 0.82;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = sw.color;
        ctx.font = "600 10px 'IBM Plex Mono', monospace";
        ctx.fillText(sw.label, sw.x + 12, sw.y - 8);
      }

      // Live Probe Crosshair HUD
      if (ptr.active) {
        const distPx = Math.hypot(ptr.x - cx, ptr.y - cy);
        const distMm = (distPx / maxVisualR) * chamberMaxMm;
        const inside = distPx <= rCurrPx;
        const normD = inside ? distPx / Math.max(1, rCurrPx) : 1;
        const localPo2 = inside
          ? Math.max(2.5, 42 * (1 - effectiveHypoxiaFrac * (1 - normD * 0.85)))
          : 46.0;

        ctx.strokeStyle = isBrightfield
          ? "rgba(15, 23, 42, 0.55)"
          : "rgba(226, 232, 240, 0.58)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, 12, 0, Math.PI * 2);
        ctx.moveTo(ptr.x - 18, ptr.y);
        ctx.lineTo(ptr.x + 18, ptr.y);
        ctx.moveTo(ptr.x, ptr.y - 18);
        ctx.lineTo(ptr.x, ptr.y + 18);
        ctx.stroke();

        const hudW = 236;
        const hudX = cssWidth - hudW - 12;
        const hudY = 12;
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(hudX, hudY, hudW, 74, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#E2E8F0";
        ctx.font = "600 10px 'IBM Plex Mono', monospace";
        ctx.fillText(
          `3D PROBE r=${distMm.toFixed(1)}mm · Z=${
            labEnv.zFocusUm >= 0 ? "+" : ""
          }${labEnv.zFocusUm}μm`,
          hudX + 9,
          hudY + 18
        );
        ctx.fillStyle = localPo2 < 12 ? "#FBBF24" : "#34D399";
        ctx.fillText(
          `Local pO₂: ${localPo2.toFixed(1)} mmHg (${inside ? "TUMOR" : "STROMA"})`,
          hudX + 9,
          hudY + 35
        );
        ctx.fillStyle = "#38BDF8";
        ctx.fillText(
          `pH ${labEnv.phLevel.toFixed(1)} · ${labEnv.temperatureC.toFixed(
            1
          )}°C · ${topologySeedHex}`,
          hudX + 9,
          hudY + 52
        );
        ctx.fillStyle = "#94A3B8";
        ctx.fillText(
          `Tilt Yaw ${(camYaw * 57.3).toFixed(0)}° · Pitch ${(
            camPitch * 57.3
          ).toFixed(0)}° · DoF ±${labEnv.dofBlurStrength}px`,
          hudX + 9,
          hudY + 67
        );
      }

      if (ocularMask) ctx.restore();

      // Instrument Header HUD
      ctx.fillStyle = isBrightfield ? "#0F172A" : "rgba(248, 250, 252, 0.94)";
      ctx.font = "600 11px 'IBM Plex Mono', monospace";
      ctx.fillText(
        `${isBrightfield ? "BRIGHT-FIELD" : "3D FLUORESCENCE"} · DAY ${String(
          currentPoint.day
        ).padStart(3, "0")} / 365 · ${topologySeedHex}`,
        14,
        22
      );
      ctx.fillStyle = isBrightfield ? "#334155" : "rgba(148, 163, 184, 0.92)";
      ctx.font = "10.5px 'IBM Plex Mono', monospace";
      ctx.fillText(
        `SPHEROID r=${rCurrMm.toFixed(2)}mm · VOL=${
          currentPoint.totalVolumeCm3 < 0.0005
            ? "<0.0005"
            : currentPoint.totalVolumeCm3.toFixed(3)
        } cm³ · Z=${labEnv.zFocusUm >= 0 ? "+" : ""}${
          labEnv.zFocusUm
        }μm · DMG ${(chemicalDamageLevel * 100).toFixed(0)}%`,
        14,
        40
      );

      // Scale Bar
      const scaleBarPx = Math.max(28, Math.round(48 * labEnv.opticalZoom));
      ctx.strokeStyle = isBrightfield ? "#0F172A" : "rgba(248, 250, 252, 0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cssWidth - scaleBarPx - 16, cssHeight - 28);
      ctx.lineTo(cssWidth - 16, cssHeight - 28);
      ctx.stroke();
      ctx.fillStyle = isBrightfield ? "#0F172A" : "rgba(248, 250, 252, 0.85)";
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText("5 mm FOV", cssWidth - 16, cssHeight - 33);
      ctx.textAlign = "left";

      // Anatomy Legend
      const legY = cssHeight - 13;
      ctx.font = "10px 'IBM Plex Mono', monospace";
      ctx.fillStyle = isBrightfield ? "#0369A1" : palette.vsLight;
      ctx.fillText("● Vs Cancer", 14, legY);
      ctx.fillStyle = palette.vrPrimary;
      ctx.fillText("✦ Vr Resistant", 104, legY);
      ctx.fillStyle = palette.rbcCore;
      ctx.fillText("◉ Biconcave RBCs", 214, legY);
      if (cssWidth > 500) {
        ctx.fillStyle = palette.wbcPrimary;
        ctx.fillText("▶ CD8+ & Neutrophils", 336, legY);
      }

      ctx.restore();
      animId = window.requestAnimationFrame(renderFrame);
    };

    animId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(animId);
  }, [
    activeReagents,
    autoParallaxOrbit,
    cancer.pathwayDependencies.angiogenesis,
    cellLattice,
    currentPoint,
    divisionSpeedFactor,
    hypoxiaPct,
    killDelta,
    labEnv,
    meanAgentPermeability,
    ocularMask,
    palette,
    proliferationActive,
    selectedAgents.length,
    showHypoxicCore,
    showPayloadField,
    showVesselsAndRbcs,
    showWbcs,
    simulation.initialVolumeCm3,
    simulation.postTreatmentPathways.angiogenesis,
    stainChannel,
    topologySeedHex,
    vesselLoops,
    viewMode,
  ]);

  // SVG Log-Volume Trajectory Geometry
  const svgW = 520;
  const svgH = 185;
  const padL = 44;
  const padR = 14;
  const padT = 14;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const dayToX = (d: number) => padL + (d / 365) * plotW;
  const volToY = (v: number) => {
    const clamped = Math.max(1e-4, Math.min(1000, v));
    return padT + plotH - ((Math.log10(clamped) + 4) / 7) * plotH;
  };
  const buildPath = (
    pts: typeof trajectory,
    extractor: (pt: (typeof trajectory)[number]) => number
  ) =>
    pts
      .map(
        (pt, idx) =>
          `${idx === 0 ? "M" : "L"} ${dayToX(pt.day).toFixed(1)} ${volToY(
            extractor(pt)
          ).toFixed(1)}`
      )
      .join(" ");

  const currentRadiusMm = volumeCm3ToRadiusMm(currentPoint.totalVolumeCm3);

  // Dual Real-Time SVG Sparkline Path Builder for Mutation Rate & Chemical Reaction Efficiency
  const buildSparkPath = (values: number[], minVal: number, maxVal: number) => {
    if (values.length < 2) return "";
    const w = 180;
    const h = 44;
    return values
      .map((v, i) => {
        const x = (i / Math.max(1, values.length - 1)) * w;
        const y = h - 4 - ((Math.max(minVal, Math.min(maxVal, v)) - minVal) / Math.max(0.01, maxVal - minVal)) * (h - 8);
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  };

  const mutSeries = telemetryHistory.map((t) => t.mutationRate);
  const effSeries = telemetryHistory.map((t) => t.reactionEfficiency);

  return (
    <div
      className={`border rounded-xl p-5 sm:p-6 space-y-4 ${
        labEnv.highContrastCvd
          ? "bg-white border-slate-900"
          : "bg-white border-slate-200"
      }`}
    >
      {/* Top Optical Control Bar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
            <span>3D Parallax Confocal & Bright-Field Microscopy Bench</span>
            <span aria-hidden="true">·</span>
            <span>Topology {topologySeedHex}</span>
            <span aria-hidden="true">·</span>
            <span>{activeReagents.length} Active Stains</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900 mt-0.5">
            Interactive 3D Cellular & Molecular Assay Viewport
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Bright-Field vs Fluorescence Illumination Toggle */}
          <button
            type="button"
            onClick={() => {
              const nextMode =
                labEnv.opticsMode === "FLUORESCENCE"
                  ? "BRIGHTFIELD"
                  : "FLUORESCENCE";
              onUpdateLabEnv({ opticsMode: nextMode });
              triggerLabHaptic(labEnv.hapticsEnabled, "TICK");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              labEnv.opticsMode === "BRIGHTFIELD"
                ? "bg-amber-50 text-amber-900 border-amber-300"
                : "bg-slate-900 text-white border-slate-900"
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            {labEnv.opticsMode === "BRIGHTFIELD"
              ? "Bright-Field Mode"
              : "Fluorescence Mode"}
          </button>

          {/* Interactive 3D Molecular Detail Button */}
          <button
            type="button"
            onClick={() => {
              setViewMode((prev) =>
                prev === "SUBCELLULAR_400X" ? "CONFOCAL_3D" : "SUBCELLULAR_400X"
              );
              triggerLabHaptic(labEnv.hapticsEnabled, "TICK");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              viewMode === "SUBCELLULAR_400X"
                ? "bg-sky-700 text-white border-sky-700"
                : "bg-white text-slate-800 border-slate-300 hover:border-sky-600"
            }`}
          >
            <Atom className="w-3.5 h-3.5" />
            {viewMode === "SUBCELLULAR_400X"
              ? "Return to Whole-Cell 3D"
              : "3D Molecular Detail"}
          </button>

          <button
            type="button"
            onClick={() =>
              setViewMode((prev) =>
                prev === "SPLIT_BENCH_CONTROL"
                  ? "CONFOCAL_3D"
                  : "SPLIT_BENCH_CONTROL"
              )
            }
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              viewMode === "SPLIT_BENCH_CONTROL"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
            }`}
          >
            Control vs Active
          </button>

          {/* AR Trajectory Overlay Toggle */}
          <button
            type="button"
            onClick={() => {
              onUpdateLabEnv({
                arTrajectoryOverlay: !labEnv.arTrajectoryOverlay,
              });
              triggerLabHaptic(labEnv.hapticsEnabled, "TICK");
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              labEnv.arTrajectoryOverlay
                ? "bg-emerald-700 text-white border-emerald-700"
                : "bg-white text-slate-700 border-slate-200 hover:border-emerald-500"
            }`}
          >
            <Radar className="w-3.5 h-3.5" />
            AR Cell Paths
          </button>
        </div>
      </div>

      {/* Tool Strip: Manual Pipette + Optical Focus/DoF Sliders + Video Export + Cleanup */}
      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ["PIPETTE", "Manual Pipette", Pipette, "text-sky-700"],
                ["PROBE", "3D Probe", Crosshair, "text-slate-800"],
                ["BOLUS", "Inject Bolus", Droplets, "text-sky-700"],
                ["IMMUNE", "Infuse WBCs", ShieldPlus, "text-emerald-700"],
                ["HYPOXIA", "Hypoxia Stress", Flame, "text-amber-700"],
              ] as const
            ).map(([tKey, label, Icon, colorCls]) => (
              <button
                key={tKey}
                type="button"
                onClick={() => setToolMode(tKey)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  toolMode === tKey
                    ? "bg-slate-900 text-white border-slate-900"
                    : `bg-white ${colorCls} border-slate-200 hover:border-slate-400`
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={stainChannel}
              onChange={(e) => setStainChannel(e.target.value as StainChannel)}
              aria-label="Fluorescence channel"
              className="px-2 py-1 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-800"
            >
              <option value="COMPOSITE">Channel: Composite</option>
              <option value="PAYLOAD_FITC">Channel: FITC Drug</option>
              <option value="IMMUNE_TRITC">Channel: TRITC WBCs</option>
              <option value="HYPOXIA_PIMO">Channel: Hypoxia</option>
            </select>

            <button
              type="button"
              onClick={() =>
                onUpdateLabEnv({ topologySeed: labEnv.topologySeed + 1 })
              }
              title="Generate unique membrane structural topology from mutation profile"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 hover:border-sky-500 rounded-md text-slate-700 whitespace-nowrap"
            >
              <RefreshCw className="w-3 h-3" />
              New Sample Topology
            </button>

            <button
              type="button"
              onClick={() =>
                triggerSpecimenCleanup("Manual PBS Buffer Flush Triggered")
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-slate-200 hover:border-sky-500 rounded-md text-slate-700 whitespace-nowrap"
            >
              <Waves className="w-3 h-3 text-sky-700" />
              Cleanup Flush ({chamberWastePct}%)
            </button>

            <button
              type="button"
              onClick={handleRecordTimelapse}
              disabled={isRecordingTimelapse}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 hover:border-slate-500 disabled:opacity-60 rounded-md text-slate-800 whitespace-nowrap"
            >
              <Film className="w-3 h-3 text-rose-600" />
              {isRecordingTimelapse ? "Recording..." : "Export Video"}
            </button>

            {onPinToClipboard && (
              <button
                type="button"
                onClick={onPinToClipboard}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white rounded-md whitespace-nowrap"
              >
                <BookmarkPlus className="w-3 h-3" />
                Pin Snapshot
              </button>
            )}
          </div>
        </div>

        {/* Dedicated Focal Plane (Z-Focus) + Localized Depth-of-Field Blur + Optical Zoom Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200 text-xs">
          <label className="flex items-center gap-2 font-mono text-slate-700">
            <Layers className="w-3.5 h-3.5 text-sky-700 shrink-0" />
            <span className="whitespace-nowrap">Focal Plane:</span>
            <input
              type="range"
              min={-22}
              max={22}
              step={1}
              value={labEnv.zFocusUm}
              onChange={(e) => {
                onUpdateLabEnv({ zFocusUm: Number(e.target.value) });
                triggerLabHaptic(labEnv.hapticsEnabled, "TICK");
              }}
              aria-label="Focal plane Z depth micrometers"
              className="flex-1 accent-sky-700 cursor-pointer"
            />
            <span className="w-11 text-right font-bold tabular-nums">
              {labEnv.zFocusUm >= 0 ? "+" : ""}
              {labEnv.zFocusUm}μm
            </span>
          </label>

          <label className="flex items-center gap-2 font-mono text-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span className="whitespace-nowrap">DoF Blur:</span>
            <input
              type="range"
              min={0}
              max={8}
              step={0.5}
              value={labEnv.dofBlurStrength}
              onChange={(e) =>
                onUpdateLabEnv({ dofBlurStrength: Number(e.target.value) })
              }
              aria-label="Localized depth-of-field blur aperture"
              className="flex-1 accent-amber-600 cursor-pointer"
            />
            <span className="w-10 text-right font-bold tabular-nums">
              ±{labEnv.dofBlurStrength.toFixed(1)}px
            </span>
          </label>

          <label className="flex items-center gap-2 font-mono text-slate-700">
            <ZoomIn className="w-3.5 h-3.5 text-slate-700 shrink-0" />
            <span className="whitespace-nowrap">Zoom:</span>
            <input
              type="range"
              min={0.9}
              max={2.4}
              step={0.1}
              value={labEnv.opticalZoom}
              onChange={(e) =>
                onUpdateLabEnv({ opticalZoom: Number(e.target.value) })
              }
              aria-label="Optical objective zoom"
              className="flex-1 accent-slate-700 cursor-pointer"
            />
            <span className="w-9 text-right font-bold tabular-nums">
              {labEnv.opticalZoom.toFixed(1)}×
            </span>
          </label>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setAutoParallaxOrbit((p) => !p)}
              className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                autoParallaxOrbit
                  ? "bg-sky-700 text-white border-sky-700"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              3D Orbit
            </button>
            <button
              type="button"
              onClick={() => setOcularMask((p) => !p)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                ocularMask
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200"
              }`}
            >
              <Eye className="w-3 h-3" />
              Eyepiece
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Stage: 3D Microscope Viewport (7 Cols) + Dynamic Real-Time Data Dashboard (5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between gap-3">
          <div className="relative w-full h-[435px] sm:h-[470px] rounded-xl overflow-hidden border border-slate-800 dk bg-[#040810]">
            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerUp={() => {
                isPipettingRef.current = false;
              }}
              onPointerLeave={() => {
                isPipettingRef.current = false;
                pointerRef.current.active = false;
              }}
              onPointerMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                pointerRef.current = {
                  active: true,
                  x,
                  y,
                  normX: (x / Math.max(1, rect.width)) * 2 - 1,
                  normY: (y / Math.max(1, rect.height)) * 2 - 1,
                };
                if (
                  isPipettingRef.current &&
                  toolMode === "PIPETTE" &&
                  viewMode === "CONFOCAL_3D"
                ) {
                  dispensePipetteAt(x, y, rect.width, rect.height, false);
                }
              }}
              className="w-full h-full block cursor-crosshair touch-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-mono text-slate-600">
              {timelapseStatus || lastInterventionNote}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["Vessels & RBCs", showVesselsAndRbcs, setShowVesselsAndRbcs],
                  ["CD8+ & PMNs", showWbcs, setShowWbcs],
                  ["Payload", showPayloadField, setShowPayloadField],
                  ["Hypoxia", showHypoxicCore, setShowHypoxicCore],
                ] as const
              ).map(([label, active, setter]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setter(!active)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white text-slate-900 border-slate-400"
                      : "bg-slate-100 text-slate-400 border-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Transport Scrubber Bar */}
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
                aria-label="Scrub experiment day"
                className="w-full accent-sky-700 cursor-pointer"
              />
              <span className="text-xs font-mono text-slate-400 whitespace-nowrap">
                365d
              </span>
            </div>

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

        {/* Right 5 Cols: Dynamic Adjacent SVG Telemetry Dashboard (Mutation Rate + Chemical Reaction Efficiency + Clonal Log Kinetics) */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
          {/* Top 2 Live SVG Analytics Charts: Real-Time Cell Mutation Rate & Chemical Reaction Efficiency */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Mutation Rate</span>
                <span className="font-mono font-bold tabular-nums text-rose-700">
                  {liveMutationRate.toFixed(2)} mut/Mb·d
                </span>
              </div>
              <svg viewBox="0 0 180 44" className="w-full h-11 overflow-visible">
                <line
                  x1="0"
                  y1="22"
                  x2="180"
                  y2="22"
                  stroke="#27302d"
                  strokeDasharray="2 2"
                />
                <path
                  d={buildSparkPath(mutSeries, 0.2, 24)}
                  fill="none"
                  stroke={palette.vrPrimary}
                  strokeWidth="2"
                />
              </svg>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Reaction Efficiency</span>
                <span className="font-mono font-bold tabular-nums text-sky-700">
                  {chemicalReactionEfficiencyPct.toFixed(1)}%
                </span>
              </div>
              <svg viewBox="0 0 180 44" className="w-full h-11 overflow-visible">
                <line
                  x1="0"
                  y1="22"
                  x2="180"
                  y2="22"
                  stroke="#27302d"
                  strokeDasharray="2 2"
                />
                <path
                  d={buildSparkPath(effSeries, 20, 100)}
                  fill="none"
                  stroke={palette.vsPrimary}
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>

          {/* 4 Biophysical Counters */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                Volume & Radius (d{currentPoint.day})
              </div>
              <div className="mt-0.5 text-sm font-mono font-bold tabular-nums text-slate-900">
                {currentPoint.totalVolumeCm3 < 0.0005
                  ? "<0.0005"
                  : currentPoint.totalVolumeCm3.toFixed(3)}{" "}
                cm³ · r={currentRadiusMm.toFixed(1)}mm
              </div>
              {basePoint && (
                <div className="text-[10.5px] font-mono text-amber-700 tabular-nums">
                  Pinned Base: {basePoint.totalVolumeCm3.toFixed(2)} cm³
                </div>
              )}
            </div>

            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-[11px] text-slate-500">
                WBC Effector & CTCAE
              </div>
              <div className="mt-0.5 text-sm font-mono font-bold tabular-nums text-emerald-700">
                {currentPoint.immuneEffectorIndex.toFixed(1)}% · Gr{" "}
                {currentPoint.systemicToxicityGrade.toFixed(2)}
              </div>
              <div className="text-[10.5px] font-mono text-slate-500 tabular-nums">
                Div. Pace: {divisionSpeedFactor.toFixed(2)}× · CI{" "}
                {simulation.meanCombinationIndex.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Log10 Clonal Kinetics Scrubbable SVG Chart */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-800">
                Log₁₀ Clonal Kinetics (Click to Scrub)
              </span>
              <span className="font-mono text-slate-500">10⁻⁴ to 10³ cm³</span>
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
              {[-4, -2, 0, 2].map((dec) => {
                const py = volToY(Math.pow(10, dec));
                return (
                  <g key={dec}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={svgW - padR}
                      y2={py}
                      stroke="#27302d"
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

              <path
                d={buildPath(trajectory, (p) => p.untreatedControlCm3)}
                fill="none"
                stroke="#75837c"
                strokeWidth={1.2}
                strokeDasharray="3 3"
              />
              {baselineSimulation && (
                <path
                  d={buildPath(
                    baselineSimulation.trajectory,
                    (p) => p.totalVolumeCm3
                  )}
                  fill="none"
                  stroke={palette.hypoxia}
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                />
              )}
              <path
                d={buildPath(trajectory, (p) => p.resistantVolumeCm3)}
                fill="none"
                stroke={palette.vrPrimary}
                strokeWidth={1.6}
              />
              <path
                d={buildPath(trajectory, (p) => p.totalVolumeCm3)}
                fill="none"
                stroke={palette.vsPrimary}
                strokeWidth={2.2}
              />

              <line
                x1={dayToX(currentPoint.day)}
                y1={padT}
                x2={dayToX(currentPoint.day)}
                y2={padT + plotH}
                stroke="#e5ebe7"
                strokeWidth={1.4}
              />
              {[0, 90, 180, 270, 365].map((dTick) => (
                <text
                  key={dTick}
                  x={dayToX(dTick)}
                  y={svgH - 6}
                  textAnchor="middle"
                  className="fill-slate-500 text-[9.5px] font-mono"
                >
                  d{dTick}
                </text>
              ))}
            </svg>
          </div>

          {/* Dominant Pathway Suppression Bars */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-800">
                Top Hallmark Residual Flux
              </span>
              <span className="font-mono text-sky-700 font-semibold">
                {simulation.pathwayCoveragePct.toFixed(1)}% Blockade
              </span>
            </div>
            {[...PATHWAY_NODES]
              .sort(
                (a, b) =>
                  cancer.pathwayDependencies[b.key] -
                  cancer.pathwayDependencies[a.key]
              )
              .slice(0, 3)
              .map((node) => {
                const residual = Math.round(
                  simulation.postTreatmentPathways[node.key] * 100
                );
                return (
                  <div key={node.key} className="space-y-0.5">
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-slate-700 font-medium">
                        {node.shortLabel}
                      </span>
                      <span className="font-mono tabular-nums text-sky-700">
                        {residual}% flux
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${residual}%`,
                          backgroundColor: palette.vsPrimary,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </div>
  );
};
