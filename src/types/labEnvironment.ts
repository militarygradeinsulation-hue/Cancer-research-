import { DosingStrategy, PathwayKey } from "./oncology";

export type OpticsIlluminationMode = "FLUORESCENCE" | "BRIGHTFIELD";

export type ReagentId =
  | "FITC_ANNEXIN"
  | "MITO_ROS"
  | "CALCEIN_AM"
  | "PIMO_HYPOXIA"
  | "SYTO9_DNA"
  | "TRYPAN_EXCLUSION";

export interface ReagentDefinition {
  id: ReagentId;
  name: string;
  shortLabel: string;
  target: string;
  fluorescenceHex: string;
  cvdHex: string;
  brightfieldTint: string;
  phOptimal: number;
  reactionBoost: number;
}

export interface ActiveChamberReagent {
  id: ReagentId;
  concentrationUm: number;
  addedAt: string;
}

export interface LabEnvironmentState {
  phLevel: number; // 6.2 .. 7.8
  temperatureC: number; // 33.0 .. 42.0
  nutrientAvailabilityPct: number; // 15 .. 100
  zFocusUm: number; // -22 .. +22
  dofBlurStrength: number; // 0 .. 10 px max out-of-focus blur
  opticalZoom: number; // 0.9 .. 2.4
  opticsMode: OpticsIlluminationMode;
  arTrajectoryOverlay: boolean;
  highContrastCvd: boolean;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  proximityAudioEnabled: boolean;
  pipetteFlowUlSec: number; // 2 .. 40 uL/s
  pipetteConcUm: number; // 0.5 .. 25 uM
  topologySeed: number;
}

export interface SharedScientistNote {
  id: string;
  author: string;
  discipline: string;
  timestamp: string;
  sampleSignature: string;
  coordinateTag: string;
  note: string;
  isUserNote?: boolean;
}

export interface ClipboardPinItem {
  id: string;
  pinnedAt: string;
  title: string;
  cancerName: string;
  formulaLabel: string;
  extinctionPct: number;
  mutationRateMutMbDay: number;
  reactionEfficiencyPct: number;
  phLevel: number;
  temperatureC: number;
  peakToxicityGrade: number;
  medianPfsDays: number;
  notes: string;
}

export interface BatchSlideResult {
  slideId: string;
  slideLabel: string;
  agentId: string;
  agentName: string;
  concUm: number;
  extinctionPct: number;
  mutationDriftPct: number;
  toxicityGrade: number;
  medianPfsDays: number;
  strategy: DosingStrategy;
  primaryPathway: PathwayKey;
}

export const REAGENT_CATALOG: ReagentDefinition[] = [
  {
    id: "FITC_ANNEXIN",
    name: "FITC-Annexin V Conjugate",
    shortLabel: "Annexin-V FITC",
    target: "Phosphatidylserine apoptosis & membrane blebs",
    fluorescenceHex: "#34D399",
    cvdHex: "#009E73",
    brightfieldTint: "rgba(16, 185, 129, 0.22)",
    phOptimal: 7.3,
    reactionBoost: 12,
  },
  {
    id: "MITO_ROS",
    name: "MitoTracker Red / Ferroptosis Probe",
    shortLabel: "Mito-ROS",
    target: "Mitochondrial lipid peroxidation & ROS bursts",
    fluorescenceHex: "#FB7185",
    cvdHex: "#CC79A7",
    brightfieldTint: "rgba(225, 29, 72, 0.2)",
    phOptimal: 6.9,
    reactionBoost: 15,
  },
  {
    id: "CALCEIN_AM",
    name: "Calcein-AM Esterase Viability Dye",
    shortLabel: "Calcein-AM",
    target: "Intact intracellular esterase activity in Vs clones",
    fluorescenceHex: "#38BDF8",
    cvdHex: "#0072B2",
    brightfieldTint: "rgba(2, 132, 199, 0.2)",
    phOptimal: 7.4,
    reactionBoost: 10,
  },
  {
    id: "PIMO_HYPOXIA",
    name: "Pimonidazole-Adduct Red Probe",
    shortLabel: "Pimonidazole",
    target: "Hypoxic core (<10 mmHg pO₂) bioreductive adducts",
    fluorescenceHex: "#FBBF24",
    cvdHex: "#E69F00",
    brightfieldTint: "rgba(217, 119, 6, 0.22)",
    phOptimal: 6.6,
    reactionBoost: 14,
  },
  {
    id: "SYTO9_DNA",
    name: "SYTO-9 Chromatin & γH2AX Stain",
    shortLabel: "SYTO-9 DNA",
    target: "Mitotic chromatin condensation & dsDNA breaks",
    fluorescenceHex: "#A78BFA",
    cvdHex: "#56B4E9",
    brightfieldTint: "rgba(99, 102, 241, 0.22)",
    phOptimal: 7.2,
    reactionBoost: 11,
  },
  {
    id: "TRYPAN_EXCLUSION",
    name: "Trypan-Blue Membrane Permeability Dye",
    shortLabel: "Trypan-Blue",
    target: "Pore-damaged necrotic & lysed cancer cell membranes",
    fluorescenceHex: "#60A5FA",
    cvdHex: "#F0E442",
    brightfieldTint: "rgba(30, 64, 175, 0.28)",
    phOptimal: 7.0,
    reactionBoost: 9,
  },
];
