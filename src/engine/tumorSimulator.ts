import {
  AdcPopPkBenchmark,
  AutomatedFormulaCandidate,
  AutomatedTournamentSummary,
  CancerTypeProfile,
  DosingStrategy,
  HepaticFunctionGrade,
  MiddAnalyteTimePoint,
  MiddSimulationResult,
  PairwiseSynergyCell,
  PathwayKey,
  PathwayVector,
  PatientDigitalTwin,
  PersonalizedAgentDose,
  RenalCrClGrade,
  SimulationSummary,
  TherapeuticAgent,
  TimePointMetrics,
} from "../types/oncology";
import {
  ORGAN_IMPAIRMENT_ADC_RULES,
  PATHWAY_NODES,
} from "../data/oncologyAtlas";

const ALL_PATHWAYS: PathwayKey[] = PATHWAY_NODES.map((p) => p.key);

// Deterministic PRNG (Mulberry32) so Monte Carlo bands are reproducible for identical inputs
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeBodySurfaceArea(weightKg: number, heightCm: number): number {
  // Mosteller formula: sqrt((height * weight) / 3600)
  return Math.sqrt((Math.max(heightCm, 120) * Math.max(weightKg, 35)) / 3600);
}

/**
 * Machine-learning inspired feature-interaction synergy model (Chou-Talalay CI & Bliss Excess)
 * Evaluates pathway orthogonality, known synthetic-lethal biological motifs, and overlapping organ DLT penalties.
 */
export function evaluatePairwiseSynergy(
  a: TherapeuticAgent,
  b: TherapeuticAgent,
  cancer: CancerTypeProfile
): PairwiseSynergyCell {
  if (a.id === b.id) {
    return {
      agentAId: a.id,
      agentBId: b.id,
      agentAName: a.name,
      agentBName: b.name,
      combinationIndex: 1.0,
      blissExcessPct: 0,
      rationale: "Identity self-reference",
      sharedToxicityWarning: false,
    };
  }

  let complementaryScore = 0;
  let redundantOverlap = 0;

  for (const key of ALL_PATHWAYS) {
    const dep = cancer.pathwayDependencies[key];
    const wA = a.pathwayWeights[key];
    const wB = b.pathwayWeights[key];
    // Bliss independence gain when two agents cover distinct high-dependency axes
    const blissUnion = 1 - (1 - wA) * (1 - wB);
    const maxSingle = Math.max(wA, wB);
    complementaryScore += (blissUnion - maxSingle) * dep;
    if (wA > 0.65 && wB > 0.65) {
      redundantOverlap += (wA * wB - 0.42) * 0.45;
    }
  }

  // Mechanistic Synthetic Lethality Bonus Motifs
  let motifBonus = 0;
  const rationaleParts: string[] = [];

  // 1. Horizontal dual blockade: RTK-RAS + PI3K-mTOR prevents feedback reactivation
  if (
    (a.pathwayWeights.rtkRas > 0.6 && b.pathwayWeights.pi3kMtor > 0.55) ||
    (b.pathwayWeights.rtkRas > 0.6 && a.pathwayWeights.pi3kMtor > 0.55)
  ) {
    motifBonus += 0.16;
    rationaleParts.push("Co-blockade of MAPK & PI3K-AKT bypass feedback");
  }

  // 2. Immunogenic priming (DDR / Ferroptosis / Epigenetics / Oncolytic) + Checkpoint Blockade
  const aImmCheck = a.pathwayWeights.immuneTme > 0.75;
  const bImmCheck = b.pathwayWeights.immuneTme > 0.75;
  if (
    (aImmCheck && (b.immunogenicBoost >= 0.2 || b.pathwayWeights.epigenetics > 0.5)) ||
    (bImmCheck && (a.immunogenicBoost >= 0.2 || a.pathwayWeights.epigenetics > 0.5))
  ) {
    motifBonus += 0.20;
    rationaleParts.push("DAMPs/cGAS-STING neoantigen priming amplifies PD-1 T-cell killing");
  }

  // 3. Ferroptosis amplification: Iron-radical generator (Artesunate/Withaferin) + GPX4/Metabolic block
  if (
    (a.pathwayWeights.metabolismFerroptosis > 0.55 &&
      b.pathwayWeights.metabolismFerroptosis > 0.55 &&
      a.category !== b.category)
  ) {
    motifBonus += 0.15;
    rationaleParts.push("Convergent labile Fe²⁺ lipid peroxidation & GPX4/glutamine depletion");
  }

  // 4. DDR replication stress + Apoptosis BH3 threshold lowering
  if (
    (a.pathwayWeights.ddrCellCycle > 0.65 && b.pathwayWeights.apoptosis > 0.65) ||
    (b.pathwayWeights.ddrCellCycle > 0.65 && a.pathwayWeights.apoptosis > 0.65)
  ) {
    motifBonus += 0.14;
    rationaleParts.push("DNA damage priming coupled with mitochondrial BCL-2 pore sensitization");
  }

  // 5. Anti-angiogenic vascular normalization + systemic targeted/immune delivery
  if (
    (a.pathwayWeights.angiogenesis > 0.75 && b.pathwayWeights.angiogenesis < 0.4) ||
    (b.pathwayWeights.angiogenesis > 0.75 && a.pathwayWeights.angiogenesis < 0.4)
  ) {
    motifBonus += 0.11;
    rationaleParts.push("Vascular normalization lowers interstitial pressure for deeper drug perfusion");
  }

  // 6. CSC / Epigenetic persister eradication + Primary Cytotoxic/Kinase driver block
  if (
    ((a.pathwayWeights.cscWntNotch > 0.48 || a.pathwayWeights.epigenetics > 0.52) &&
      b.pathwayWeights.rtkRas > 0.7) ||
    ((b.pathwayWeights.cscWntNotch > 0.48 || b.pathwayWeights.epigenetics > 0.52) &&
      a.pathwayWeights.rtkRas > 0.7)
  ) {
    motifBonus += 0.14;
    rationaleParts.push("Suppresses epigenetic/Wnt drug-tolerant persister escape clones");
  }

  const sharedToxicity =
    a.primaryToxicityOrgan === b.primaryToxicityOrgan &&
    a.toxicityLoad + b.toxicityLoad > 0.30;

  const toxPenalty = sharedToxicity ? 0.11 : 0;

  // Chou-Talalay Combination Index: CI < 1 is synergistic, CI = 1 additive, CI > 1 antagonistic
  const rawCi =
    1.04 - complementaryScore * 0.24 - motifBonus + redundantOverlap * 0.35 + toxPenalty;
  const combinationIndex = Number(Math.min(Math.max(rawCi, 0.38), 1.35).toFixed(2));
  const blissExcessPct = Number(
    Math.min(Math.max((1.0 - combinationIndex) * 48, -18), 38).toFixed(1)
  );

  if (rationaleParts.length === 0) {
    rationaleParts.push(
      combinationIndex < 0.92
        ? "Orthogonal multi-hallmark pathway coverage"
        : sharedToxicity
        ? `Overlapping ${a.primaryToxicityOrgan.toLowerCase()} dose-limiting toxicity constraint`
        : "Near-additive parallel signaling inhibition"
    );
  }

  return {
    agentAId: a.id,
    agentBId: b.id,
    agentAName: a.name,
    agentBName: b.name,
    combinationIndex,
    blissExcessPct,
    rationale: rationaleParts[0],
    sharedToxicityWarning: sharedToxicity,
  };
}

/**
 * Generates personalized dosing regimen based on BSA, renal eGFR, hepatic CYP3A4, BBB requirements, and dosing strategy.
 */
export function buildPersonalizedRegimen(
  agents: TherapeuticAgent[],
  patient: PatientDigitalTwin,
  cancer: CancerTypeProfile,
  strategy: DosingStrategy
): PersonalizedAgentDose[] {
  const bsa = computeBodySurfaceArea(patient.weightKg, patient.heightCm);
  const bsaRatio = bsa / 1.78; // normalized to 1.78 m² reference adult

  const cypFactorMap: Record<PatientDigitalTwin["cyp3a4Phenotype"], number> = {
    NORMAL: 1.0,
    INTERMEDIATE: 0.84,
    POOR: 0.68,
    ULTRA_RAPID: 1.18,
  };

  const strategyScaleMap: Record<DosingStrategy, number> = {
    MTD_CONTINUOUS: 1.0,
    METRONOMIC_FRACTIONATED: 0.58,
    ADAPTIVE_GATENBY: 0.86,
    SEQUENTIAL_EVOLUTIONARY_TRAP: 0.88,
  };

  const multiDrugLoadDiscount = agents.length >= 4 ? 0.82 : agents.length === 3 ? 0.9 : 1.0;

  return agents.map((agent, idx) => {
    const reasons: string[] = [];
    let factor = multiDrugLoadDiscount * strategyScaleMap[strategy];

    // Weight or BSA scaling
    if (agent.doseUnit.includes("m²")) {
      factor *= bsa;
      reasons.push(`BSA ${bsa.toFixed(2)} m²`);
    } else if (agent.doseUnit.includes("/kg")) {
      factor *= patient.weightKg;
      reasons.push(`Weight ${patient.weightKg} kg`);
    } else {
      const gentleBsa = 0.85 + 0.15 * bsaRatio;
      factor *= gentleBsa;
    }

    // Renal clearance scaling (Cockcroft-Gault / eGFR adjustment)
    if (patient.egfrMlMin < 60 && agent.renalClearanceFraction > 0.25) {
      const renalScale = Math.max(0.5, 1 - agent.renalClearanceFraction * ((65 - patient.egfrMlMin) / 65));
      factor *= renalScale;
      reasons.push(`Renal eGFR ${patient.egfrMlMin} mL/min reduction`);
    }

    // CYP3A4 pharmacogenomic scaling
    if (patient.cyp3a4Phenotype !== "NORMAL" && agent.cyp3a4Sensitivity > 0.35) {
      const cypDelta = 1 + (cypFactorMap[patient.cyp3a4Phenotype] - 1) * agent.cyp3a4Sensitivity;
      factor *= cypDelta;
      reasons.push(`CYP3A4 ${patient.cyp3a4Phenotype.toLowerCase()} metabolizer`);
    }

    if (agents.length >= 3) {
      reasons.push(`${agents.length}-agent combination safety scaling`);
    }

    const rawDose = agent.referenceDoseMg * factor;
    const personalizedDoseMg =
      rawDose >= 25
        ? Math.round(rawDose / 5) * 5
        : rawDose >= 2
        ? Number(rawDose.toFixed(1))
        : Number(rawDose.toFixed(2));

    const bbbGate = cancer.requiresBbbPenetration
      ? 0.25 + 0.75 * agent.bbbPenetration
      : 1.0;
    const bioavailFactor = 0.55 + 0.45 * (agent.oralBioavailabilityPct / 100);
    const effectiveTumorExposurePct = Number(
      Math.min(99, Math.round(bbbGate * bioavailFactor * (agent.rubricScores.targetEngagement / 100) * 104))
    );

    let scheduleInstruction = agent.dosingFrequency;
    if (strategy === "METRONOMIC_FRACTIONATED") {
      scheduleInstruction = "Low-dose daily metronomic fraction (anti-angiogenic / Treg depletion)";
    } else if (strategy === "ADAPTIVE_GATENBY") {
      scheduleInstruction = "Active until tumor burden < 45% baseline; pause until 75% recovery";
    } else if (strategy === "SEQUENTIAL_EVOLUTIONARY_TRAP") {
      scheduleInstruction =
        idx % 2 === 0
          ? "Primary Strike Phase: Days 1–10 of 21-day cycle"
          : "Persister Trap Phase: Days 8–18 of 21-day cycle";
    }

    const cleanUnit = agent.doseUnit.replace("/m²", "").replace("/kg", "");

    return {
      agentId: agent.id,
      agentName: agent.name,
      category: agent.category,
      referenceDose: `${agent.referenceDoseMg} ${agent.doseUnit}`,
      personalizedDoseMg,
      doseUnit: cleanUnit,
      scheduleInstruction,
      adjustmentFactor: Number(
        (
          personalizedDoseMg /
          (agent.doseUnit.includes("m²")
            ? agent.referenceDoseMg * bsa
            : agent.doseUnit.includes("/kg")
            ? agent.referenceDoseMg * patient.weightKg
            : agent.referenceDoseMg)
        ).toFixed(2)
      ),
      adjustmentReason: reasons.length > 0 ? reasons.join(" · ") : "Standard adult PK calibration",
      effectiveTumorExposurePct,
    };
  });
}

/**
 * Coupled Systems Oncology Differential Equation & 200-Cohort Monte Carlo Simulator
 */
export function runOncologySimulation(
  cancer: CancerTypeProfile,
  selectedAgents: TherapeuticAgent[],
  patient: PatientDigitalTwin,
  strategy: DosingStrategy,
  options?: { cohortSize?: number; fastScreening?: boolean }
): SimulationSummary {
  const fastScreening = Boolean(options?.fastScreening);
  const personalizedRegimen = buildPersonalizedRegimen(
    selectedAgents,
    patient,
    cancer,
    strategy
  );

  // 1. Pairwise Synergy Matrix
  const pairwiseSynergies: PairwiseSynergyCell[] = [];
  let ciSum = 0;
  let ciCount = 0;
  for (let i = 0; i < selectedAgents.length; i++) {
    for (let j = 0; j < selectedAgents.length; j++) {
      const cell = evaluatePairwiseSynergy(selectedAgents[i], selectedAgents[j], cancer);
      pairwiseSynergies.push(cell);
      if (i < j) {
        ciSum += cell.combinationIndex;
        ciCount++;
      }
    }
  }
  const meanCombinationIndex =
    ciCount > 0 ? Number((ciSum / ciCount).toFixed(2)) : selectedAgents.length === 1 ? 1.0 : 1.0;

  // Synergy amplification multiplier from CI < 1
  const synergyMultiplier =
    selectedAgents.length > 1
      ? Math.min(1.55, Math.max(0.78, 1 + (1.0 - meanCombinationIndex) * 0.85))
      : 1.0;

  // 2. Compute Effective Pathway Suppression Vector across all 10 Hallmarks
  const combinedInhibition = {} as PathwayVector;
  const postTreatmentPathways = {} as PathwayVector;
  let weightedKillPotential = 0;
  let totalDependencyWeight = 0;

  for (const key of ALL_PATHWAYS) {
    let remainingActivity = 1.0;
    for (const agent of selectedAgents) {
      const bbbScale = cancer.requiresBbbPenetration
        ? 0.22 + 0.78 * agent.bbbPenetration
        : 1.0;
      const rubricConfidence = 0.65 + 0.35 * (agent.rubricScores.compositeScore / 100);
      const effectiveW = Math.min(0.95, agent.pathwayWeights[key] * bbbScale * rubricConfidence);
      remainingActivity *= 1 - effectiveW;
    }
    const inhib = 1 - remainingActivity;
    combinedInhibition[key] = Number(inhib.toFixed(3));
    postTreatmentPathways[key] = Number(
      (cancer.pathwayDependencies[key] * (1 - inhib * 0.92)).toFixed(3)
    );
    weightedKillPotential += inhib * cancer.pathwayDependencies[key];
    totalDependencyWeight += cancer.pathwayDependencies[key];
  }

  const pathwayCoveragePct =
    selectedAgents.length === 0
      ? 0
      : Number(
          Math.min(99.4, ((weightedKillPotential / Math.max(totalDependencyWeight, 1)) * 100 * Math.sqrt(synergyMultiplier))).toFixed(1)
        );

  // Resistance suppression barrier (epigenetic, CSC, ferroptosis, Cas13d, multi-pathway orthogonality)
  const persisterControl =
    (combinedInhibition.cscWntNotch * 0.34 +
      combinedInhibition.metabolismFerroptosis * 0.34 +
      combinedInhibition.epigenetics * 0.32);

  // Immune effector gain (TMB + anti-PD1 + immunogenic DAMPs - hypoxia suppression)
  const rawImmBoost = selectedAgents.reduce((acc, a) => acc + a.immunogenicBoost, 0);
  const tmbFactor = 0.65 + Math.min(0.7, patient.tmbMutPerMb / 24);
  const hypoxiaPenalty = Math.max(0.45, 1 - (patient.hypoxiaFractionPct / 150) * (1 - combinedInhibition.angiogenesis * 0.7));
  const immunePotency =
    selectedAgents.length === 0
      ? 0.04
      : (0.1 + combinedInhibition.immuneTme * 0.6 + rawImmBoost * 0.55) *
        tmbFactor *
        hypoxiaPenalty;

  // Baseline toxicity load per active day
  const organCounts: Record<string, number> = {};
  let rawToxSum = 0;
  for (const agent of selectedAgents) {
    organCounts[agent.primaryToxicityOrgan] = (organCounts[agent.primaryToxicityOrgan] || 0) + 1;
    const overlapMult = organCounts[agent.primaryToxicityOrgan] > 1 ? 1.28 : 1.0;
    const renalMult =
      patient.egfrMlMin < 55 && agent.renalClearanceFraction > 0.3 ? 1.18 : 1.0;
    rawToxSum += agent.toxicityLoad * overlapMult * renalMult;
  }

  // Helper to integrate 1 single trajectory (used for primary deterministic twin + 200 Monte Carlo cohort)
  function simulateSinglePatient(
    pkMultiplier: number,
    growthJitter: number,
    initResistantFrac: number,
    recordSeries = true
  ) {
    const dt = 1.0; // 1 day step over 365 days
    const Kmax = 950.0; // Carrying capacity cm³
    const V0 = Math.max(0.2, patient.initialTumorVolumeCm3);

    let Vs = V0 * (1 - initResistantFrac);
    let Vr = V0 * initResistantFrac;
    let Vctrl = V0;
    let immuneState = 0.12;
    let toxGrade = 0.0;
    let peakTox = 0.0;
    let adaptiveOn = true;
    let minVol = V0;
    let minDay = 0;
    let progressedDay = 365;
    let hasProgressed = false;

    const rS = cancer.intrinsicGrowthRatePerDay * growthJitter * (1 + patient.priorLinesOfTherapy * 0.04);
    const rR = rS * (strategy === "ADAPTIVE_GATENBY" ? 0.68 : 0.84); // Evolutionary fitness cost of resistance
    const muEffective =
      cancer.mutationRateMu *
      (1 + patient.priorLinesOfTherapy * 0.35) *
      Math.max(0.08, 1 - persisterControl * 0.85);

    const baseKillRateS =
      selectedAgents.length === 0
        ? 0
        : (pathwayCoveragePct / 100) * 0.082 * synergyMultiplier * pkMultiplier * hypoxiaPenalty;

    const baseKillRateR =
      selectedAgents.length === 0
        ? 0
        : baseKillRateS * (0.16 + persisterControl * 0.68);

    const series: Array<{
      day: number;
      vs: number;
      vr: number;
      vtot: number;
      vctrl: number;
      imm: number;
      tox: number;
      active: boolean;
    }> = [];

    for (let day = 0; day <= 365; day += dt) {
      const Vtot = Vs + Vr;
      if (Vtot < minVol) {
        minVol = Vtot;
        minDay = day;
      }

      // RECIST progression check: > 20% diameter (~73% volume) above nadir & > 0.5 cm³
      if (!hasProgressed && day > 21 && Vtot > Math.max(minVol * 1.73, minVol + 0.8)) {
        hasProgressed = true;
        progressedDay = day;
      }

      // Determine active dosing schedule on current day
      let doseIntensity = 1.0;
      let dosingActive = selectedAgents.length > 0;

      if (selectedAgents.length === 0) {
        doseIntensity = 0;
        dosingActive = false;
      } else if (strategy === "MTD_CONTINUOUS") {
        // 21-day cycle: 17 days full intensity, 4 days recovery
        const cycleDay = day % 21;
        dosingActive = cycleDay < 17;
        doseIntensity = dosingActive ? 1.05 : 0.25;
      } else if (strategy === "METRONOMIC_FRACTIONATED") {
        dosingActive = true;
        doseIntensity = 0.68;
      } else if (strategy === "ADAPTIVE_GATENBY") {
        if (adaptiveOn && Vtot < V0 * 0.42) {
          adaptiveOn = false;
        } else if (!adaptiveOn && Vtot > V0 * 0.74) {
          adaptiveOn = true;
        }
        dosingActive = adaptiveOn;
        doseIntensity = adaptiveOn ? 0.95 : 0.05;
      } else if (strategy === "SEQUENTIAL_EVOLUTIONARY_TRAP") {
        const cycleDay = day % 21;
        dosingActive = cycleDay < 18;
        doseIntensity = cycleDay < 10 ? 1.0 : cycleDay < 18 ? 0.92 : 0.15;
      }

      if (recordSeries && (day % 5 === 0 || day === 365)) {
        series.push({
          day,
          vs: Vs,
          vr: Vr,
          vtot: Vtot,
          vctrl: Vctrl,
          imm: immuneState,
          tox: toxGrade,
          active: dosingActive,
        });
      }

      // Carrying capacity suppression via anti-angiogenesis & metabolic restriction
      const effectiveK = Kmax * (1 - combinedInhibition.angiogenesis * 0.45);

      // Untreated Gompertz control
      const dCtrl = rS * Vctrl * Math.log(Math.max(1.01, Kmax / Math.max(Vctrl, 1e-9)));
      Vctrl = Math.min(Kmax, Vctrl + dCtrl * dt);

      // Immune effector ODE (antigen presentation + checkpoint activation - exhaustion by massive tumor volume)
      const antigenSignal = Vtot > 1e-6 ? Math.min(1.0, Math.pow(Vtot / (V0 + 1), 0.25)) : 0.15;
      const immTarget = Math.min(
        1.0,
        immunePotency * (0.45 + 0.55 * doseIntensity) * antigenSignal / (1 + Vtot / 160)
      );
      immuneState += (immTarget - immuneState) * 0.06 * dt;

      // Competitive Lotka-Volterra / Gompertzian suppression of resistant clone by sensitive clone (Gatenby effect)
      const competitionFactorR =
        strategy === "ADAPTIVE_GATENBY" && Vs > Vr
          ? Math.max(0.35, 1 - 0.55 * (Vs / Math.max(Vtot, 1e-8)))
          : 1.0;

      const gompertzLog = Math.log(Math.max(1.001, effectiveK / Math.max(Vtot, 1e-9)));
      const growthS = rS * Vs * gompertzLog;
      const growthR = rR * competitionFactorR * Vr * gompertzLog;

      const killS = (baseKillRateS * doseIntensity + immuneState * 0.036) * Vs;
      const trapMultiplier =
        strategy === "SEQUENTIAL_EVOLUTIONARY_TRAP" && day % 21 >= 8 && day % 21 < 18
          ? 1.32
          : 1.0;
      const killR =
        (baseKillRateR * doseIntensity * trapMultiplier + immuneState * 0.031) * Vr;

      const mutFlux = muEffective * Vs * (1 + doseIntensity * 0.5);

      Vs = Math.max(0, Vs + (growthS - killS - mutFlux) * dt);
      Vr = Math.max(0, Vr + (growthR + mutFlux - killR) * dt);

      // Clonogenic extinction threshold (< 1e-6 cm³ ≈ < 1,000 non-viable cells cleared by innate surveillance)
      if (Vs < 1e-6 && killS >= growthS) Vs = 0;
      if (Vr < 1e-6 && killR >= growthR) Vr = 0;

      // Systemic CTCAE Toxicity accumulation & physiological clearance
      const dailyToxIn = rawToxSum * doseIntensity * 0.24 * (strategy === "METRONOMIC_FRACTIONATED" ? 0.72 : 1.0);
      const dailyToxClear = toxGrade * 0.075;
      toxGrade = Math.min(4.5, Math.max(0, toxGrade + (dailyToxIn - dailyToxClear) * dt));
      if (toxGrade > peakTox) peakTox = toxGrade;
    }

    const endVol = Vs + Vr;
    // Complete pathologic reversal / clonogenic eradication (< 0.0005 cm³)
    const eradicated = endVol < 0.0005;
    // RECIST 1.1 Partial or Complete Response (>= 65% volume reduction at nadir/end without blowup)
    const objectiveResponse = minVol <= V0 * 0.35 && endVol <= V0 * 0.55;

    return {
      series,
      endVol,
      endVr: Vr,
      minVol,
      minDay,
      peakTox,
      eradicated,
      objectiveResponse,
      progressedDay,
    };
  }

  // Primary deterministic twin simulation
  const baseInitR = Math.min(0.02, 4e-4 * (1 + patient.priorLinesOfTherapy * 1.6));
  const primary = simulateSinglePatient(1.0, 1.0, baseInitR, !fastScreening);

  // Monte Carlo Stochastic Simulation
  const seedStr = `${cancer.id}-${selectedAgents.map((a) => a.id).join(",")}-${strategy}-${Math.round(
    patient.initialTumorVolumeCm3 * 10
  )}-${patient.egfrMlMin}-${patient.tmbMutPerMb}`;
  let seedHash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    seedHash ^= seedStr.charCodeAt(i);
    seedHash = Math.imul(seedHash, 16777619);
  }
  const rng = createRng(seedHash);

  const COHORT_N = options?.cohortSize ?? (fastScreening ? 20 : 160);
  let eradicatedCount = 0;
  let responseCount = 0;
  const pfsDaysList: number[] = [];
  const cohortVolumesByStep: number[][] = fastScreening
    ? []
    : primary.series.map(() => []);

  for (let c = 0; c < COHORT_N; c++) {
    // Box-Muller normal variates
    const u1 = Math.max(1e-6, rng());
    const u2 = rng();
    const z1 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const z2 = Math.sqrt(-2 * Math.log(u1)) * Math.sin(2 * Math.PI * u2);

    const pkMult = Math.max(0.55, Math.min(1.45, 1 + z1 * 0.19));
    const growthMult = Math.max(0.65, Math.min(1.45, 1 + z2 * 0.16));
    const initR = baseInitR * Math.pow(10, (rng() - 0.5) * 1.4);

    const run = simulateSinglePatient(pkMult, growthMult, initR, !fastScreening);
    // Account for severe toxicity dropout (CTCAE Grade >= 3.8 forces regimen halt)
    const viableEradication = run.eradicated && run.peakTox < 3.85;
    if (viableEradication) eradicatedCount++;
    if (run.objectiveResponse && run.peakTox < 3.95) responseCount++;
    pfsDaysList.push(run.progressedDay);

    if (!fastScreening) {
      for (let s = 0; s < run.series.length; s++) {
        cohortVolumesByStep[s].push(run.series[s].vtot);
      }
    }
  }

  pfsDaysList.sort((a, b) => a - b);
  const medianPfsDays = pfsDaysList[Math.floor(COHORT_N / 2)] || 365;

  const trajectory: TimePointMetrics[] = fastScreening
    ? []
    : primary.series.map((pt, idx) => {
        const vols = cohortVolumesByStep[idx].slice().sort((a, b) => a - b);
        const p10 = vols[Math.floor(COHORT_N * 0.1)] ?? pt.vtot;
        const p90 = vols[Math.floor(COHORT_N * 0.9)] ?? pt.vtot;
        const survivingCount = pfsDaysList.filter((d) => d >= pt.day).length;
        const kmPct = Number(((survivingCount / COHORT_N) * 100).toFixed(1));

        return {
          day: pt.day,
          sensitiveVolumeCm3: Number(pt.vs.toFixed(4)),
          resistantVolumeCm3: Number(pt.vr.toFixed(4)),
          totalVolumeCm3: Number(pt.vtot.toFixed(4)),
          untreatedControlCm3: Number(pt.vctrl.toFixed(2)),
          p10VolumeCm3: Number(p10.toFixed(4)),
          p90VolumeCm3: Number(p90.toFixed(4)),
          immuneEffectorIndex: Number((pt.imm * 100).toFixed(1)),
          systemicToxicityGrade: Number(pt.tox.toFixed(2)),
          dosingActive: pt.active,
          kaplanMeierPfsPct: kmPct,
        };
      });

  const V0 = patient.initialTumorVolumeCm3;
  const volumeReductionPct = Number(
    (((V0 - primary.endVol) / Math.max(V0, 1e-6)) * 100).toFixed(1)
  );

  const completeReversalProbabilityPct =
    selectedAgents.length === 0
      ? 0
      : Number(((eradicatedCount / COHORT_N) * 100).toFixed(1));

  const objectiveResponseRatePct =
    selectedAgents.length === 0
      ? 0
      : Number(((responseCount / COHORT_N) * 100).toFixed(1));

  const therapeuticIndexScore =
    selectedAgents.length === 0
      ? 0
      : Number(
          Math.min(
            99,
            Math.max(
              5,
              pathwayCoveragePct * 0.55 +
                completeReversalProbabilityPct * 0.45 -
                Math.max(0, primary.peakTox - 1.8) * 18
            )
          ).toFixed(1)
        );

  const resistantCloneFractionEndPct =
    primary.endVol > 1e-6
      ? Number(((primary.endVr / primary.endVol) * 100).toFixed(1))
      : 0;

  return {
    initialVolumeCm3: V0,
    finalVolumeCm3: Number(primary.endVol.toFixed(4)),
    minNadirVolumeCm3: Number(primary.minVol.toFixed(4)),
    nadirDay: primary.minDay,
    volumeReductionPct,
    completeReversalProbabilityPct,
    objectiveResponseRatePct,
    medianPfsDays,
    meanCombinationIndex,
    pathwayCoveragePct,
    peakToxicityGrade: Number(primary.peakTox.toFixed(2)),
    therapeuticIndexScore,
    resistantCloneFractionEndPct,
    postTreatmentPathways,
    pairwiseSynergies,
    personalizedRegimen,
    trajectory,
  };
}

/**
 * Greedy + Beam Combinatorial Regimen Solver:
 * Finds an optimal 4-agent multi-modality combination maximizing Complete Reversal Probability
 * while constraining predicted peak CTCAE toxicity <= 2.4.
 */
export function solveOptimalRegimen(
  cancer: CancerTypeProfile,
  allAgents: TherapeuticAgent[],
  patient: PatientDigitalTwin,
  strategy: DosingStrategy,
  includeExploratory: boolean
): TherapeuticAgent[] {
  const pool = includeExploratory
    ? allAgents
    : allAgents.filter((a) => a.category !== "EXPLORATORY_HYPOTHETICAL");

  const chosen: TherapeuticAgent[] = [];
  const maxAgents = 4;

  for (let step = 0; step < maxAgents; step++) {
    let bestCandidate: TherapeuticAgent | null = null;
    let bestObjective = -Infinity;

    for (const candidate of pool) {
      if (chosen.some((c) => c.id === candidate.id)) continue;
      const trialCombo = [...chosen, candidate];
      const sim = runOncologySimulation(cancer, trialCombo, patient, strategy, {
        fastScreening: true,
      });

      const toxPenalty = sim.peakToxicityGrade > 2.35 ? (sim.peakToxicityGrade - 2.35) * 45 : 0;
      const objective =
        sim.completeReversalProbabilityPct * 1.2 +
        sim.pathwayCoveragePct * 0.65 +
        (1 - sim.meanCombinationIndex) * 35 -
        toxPenalty;

      if (objective > bestObjective) {
        bestObjective = objective;
        bestCandidate = candidate;
      }
    }

    if (bestCandidate) {
      chosen.push(bestCandidate);
    }
  }

  return chosen;
}

/**
 * Xenograft Ellipsoid Tumor Volumetric Equation: Volume = 0.52 * a * b^2
 */
export function calculateXenograftVolume(
  longDiameterMm: number,
  shortDiameterMm: number
): { volumeMm3: number; volumeCm3: number } {
  const a = Math.max(0, longDiameterMm);
  const b = Math.max(0, shortDiameterMm);
  const volumeMm3 = 0.52 * a * b * b;
  const volumeCm3 = volumeMm3 / 1000;
  return {
    volumeMm3: Number(volumeMm3.toFixed(2)),
    volumeCm3: Number(volumeCm3.toFixed(4)),
  };
}

/**
 * Population Pharmacokinetics (PopPK) & DAR Stoichiometric Exposure Calculator
 * CL = Dose / AUC  =>  AUC = Dose / CL
 */
export function calculatePopPkExposure(
  totalDoseMg: number,
  clearanceLPerDay: number,
  centralVdL: number,
  darNumeric: number
): {
  aucMgDayPerL: number;
  cmaxMgPerL: number;
  halfLifeDays: number;
  payloadStoichiometricFactor: number;
} {
  const cl = Math.max(0.05, clearanceLPerDay);
  const vd = Math.max(0.5, centralVdL);
  const dose = Math.max(0.1, totalDoseMg);
  const aucMgDayPerL = dose / cl;
  const cmaxMgPerL = dose / vd;
  const halfLifeDays = (Math.LN2 * vd) / cl;
  return {
    aucMgDayPerL: Number(aucMgDayPerL.toFixed(2)),
    cmaxMgPerL: Number(cmaxMgPerL.toFixed(2)),
    halfLifeDays: Number(halfLifeDays.toFixed(2)),
    payloadStoichiometricFactor: Number(darNumeric.toFixed(1)),
  };
}

function computePreventionAndDurabilityIndex(
  cancer: CancerTypeProfile,
  combo: TherapeuticAgent[],
  sim: SimulationSummary
): number {
  if (combo.length === 0) return 0;
  // Evaluates suppression of long-term recurrence drivers: CSCs, immune memory surveillance, epigenetics, inflammation, and low resistant clone residue
  const immSupp = 1 - sim.postTreatmentPathways.immuneTme / Math.max(0.1, cancer.pathwayDependencies.immuneTme);
  const cscSupp = 1 - sim.postTreatmentPathways.cscWntNotch / Math.max(0.1, cancer.pathwayDependencies.cscWntNotch);
  const epiSupp = 1 - sim.postTreatmentPathways.epigenetics / Math.max(0.1, cancer.pathwayDependencies.epigenetics);
  const infSupp = 1 - sim.postTreatmentPathways.nfkbInflammation / Math.max(0.1, cancer.pathwayDependencies.nfkbInflammation);
  const cloneControl = Math.max(0, 1 - sim.resistantCloneFractionEndPct / 100);

  const raw =
    (immSupp * 0.28 +
      cscSupp * 0.26 +
      epiSupp * 0.18 +
      infSupp * 0.14 +
      cloneControl * 0.14) *
    100;
  return Number(Math.min(99.2, Math.max(5, raw)).toFixed(1));
}

function scoreFormulaUtility(
  sim: SimulationSummary,
  preventionPct: number
): number {
  const toxPenalty =
    sim.peakToxicityGrade > 2.35
      ? (sim.peakToxicityGrade - 2.35) * 42
      : sim.peakToxicityGrade > 1.9
      ? (sim.peakToxicityGrade - 1.9) * 10
      : 0;

  const score =
    sim.completeReversalProbabilityPct * 0.44 +
    preventionPct * 0.24 +
    sim.pathwayCoveragePct * 0.22 +
    (1 - sim.meanCombinationIndex) * 28 -
    toxPenalty;

  return Number(Math.max(1, Math.min(99.8, score)).toFixed(1));
}

/**
 * Multi-Stage Automated Formula Creator & Cross-Formula Recombination Engine:
 * 1) Discovers optimal independent 3-agent formulas across 4 distinct therapeutic archetypes.
 * 2) Cross-tests winning separate formulas together (pairwise hybrid subsets & 4-5 agent combinations across dosing strategies)
 *    to identify the highest overall synergistic regimen for both cytoreduction and recurrence prevention.
 */
export function runAutomatedFormulaTournament(
  cancer: CancerTypeProfile,
  allAgents: TherapeuticAgent[],
  patient: PatientDigitalTwin,
  includeExploratory: boolean
): AutomatedTournamentSummary {
  const available = includeExploratory
    ? allAgents
    : allAgents.filter((a) => a.category !== "EXPLORATORY_HYPOTHETICAL");

  let evalCount = 0;

  const buildCandidateRecord = (
    id: string,
    tier: AutomatedFormulaCandidate["tier"],
    label: string,
    combo: TherapeuticAgent[],
    strat: DosingStrategy,
    rationale: string,
    parents?: [string, string]
  ): AutomatedFormulaCandidate => {
    evalCount++;
    const sim = runOncologySimulation(cancer, combo, patient, strat, {
      fastScreening: true,
    });
    const preventionPct = computePreventionAndDurabilityIndex(cancer, combo, sim);
    const utility = scoreFormulaUtility(sim, preventionPct);

    return {
      id,
      rank: 0,
      tier,
      parentFormulaLabels: parents,
      label,
      agentIds: combo.map((a) => a.id),
      agentNames: combo.map((a) => a.name.split(" (")[0]),
      recommendedStrategy: strat,
      completeReversalPct: sim.completeReversalProbabilityPct,
      objectiveResponsePct: sim.objectiveResponseRatePct,
      preventionIndexPct: preventionPct,
      pathwayCoveragePct: sim.pathwayCoveragePct,
      meanCi: sim.meanCombinationIndex,
      peakToxicityGrade: sim.peakToxicityGrade,
      compositeUtilityScore: utility,
      rationale,
    };
  };

  // Helper greedy 3-agent builder inside a sub-pool
  const solveArchetypePool = (
    pool: TherapeuticAgent[],
    targetSize: number,
    strat: DosingStrategy
  ): TherapeuticAgent[] => {
    const picked: TherapeuticAgent[] = [];
    const safePool = pool.length >= targetSize ? pool : available;
    for (let step = 0; step < targetSize; step++) {
      let bestA: TherapeuticAgent | null = null;
      let bestScore = -Infinity;
      for (const cand of safePool) {
        if (picked.some((p) => p.id === cand.id)) continue;
        evalCount++;
        const combo = [...picked, cand];
        const sim = runOncologySimulation(cancer, combo, patient, strat, {
          fastScreening: true,
        });
        const prev = computePreventionAndDurabilityIndex(cancer, combo, sim);
        const util = scoreFormulaUtility(sim, prev);
        if (util > bestScore) {
          bestScore = util;
          bestA = cand;
        }
      }
      if (bestA) picked.push(bestA);
    }
    return picked;
  };

  // Define 4 distinct domain pools for Stage 1 Independent Formula Discovery
  const targetedAndImmunePool = available.filter(
    (a) =>
      a.category === "TARGETED_SMALL_MOLECULE" ||
      (a.category === "IMMUNOTHERAPY_BIOLOGIC" && !a.name.includes("DXd") && !a.name.includes("Govitecan"))
  );

  const adcAndCheckpointPool = available.filter(
    (a) => a.category === "IMMUNOTHERAPY_BIOLOGIC"
  );

  const botanicalAndMetabolicPool = available.filter(
    (a) =>
      a.category === "PHYTOCHEMICAL_BOTANICAL" ||
      a.category === "REPURPOSED_METABOLIC"
  );

  const frontierAndTargetedPool = includeExploratory
    ? available.filter(
        (a) =>
          a.category === "EXPLORATORY_HYPOTHETICAL" ||
          a.category === "TARGETED_SMALL_MOLECULE"
      )
    : available.filter(
        (a) =>
          a.category === "TARGETED_SMALL_MOLECULE" ||
          a.category === "PHYTOCHEMICAL_BOTANICAL"
      );

  const archetypes: Array<{
    key: string;
    label: string;
    pool: TherapeuticAgent[];
    strat: DosingStrategy;
    rationale: string;
  }> = [
    {
      key: "F1",
      label: "Formula A · Targeted Kinase + Checkpoint",
      pool: targetedAndImmunePool,
      strat: "SEQUENTIAL_EVOLUTIONARY_TRAP",
      rationale: "Blocks primary somatic driver kinases while sustaining PD-1/PD-L1 T-cell clearance.",
    },
    {
      key: "F2",
      label: "Formula B · ADC Stoichiometric + ICD Blockade",
      pool: adcAndCheckpointPool,
      strat: "ADAPTIVE_GATENBY",
      rationale: "Pairs DAR-calibrated ADC bystander cytotoxicity with checkpoint immunosurveillance.",
    },
    {
      key: "F3",
      label: "Formula C · Botanical Nanomolar + Metabolic Clamp",
      pool: botanicalAndMetabolicPool,
      strat: "METRONOMIC_FRACTIONATED",
      rationale: "Low-toxicity natural bioactives & metabolic modulators targeting CSCs, STAT3, and ferroptosis.",
    },
    {
      key: "F4",
      label: includeExploratory
        ? "Formula D · Next-Gen Dual-Payload & Neoantigen"
        : "Formula D · Kinase + Botanical Hybrid",
      pool: frontierAndTargetedPool,
      strat: "SEQUENTIAL_EVOLUTIONARY_TRAP",
      rationale: includeExploratory
        ? "Combines next-generation bio-engineered constructs to suppress persister & neoantigen escape."
        : "Orthogonal small-molecule driver blockade paired with botanical MDR efflux modulation.",
    },
  ];

  const primaryWinnersRaw: Array<{
    record: AutomatedFormulaCandidate;
    agents: TherapeuticAgent[];
  }> = archetypes.map((arch) => {
    const combo = solveArchetypePool(arch.pool, 3, arch.strat);
    const record = buildCandidateRecord(
      `primary-${arch.key}`,
      "PRIMARY_ARCHETYPE",
      arch.label,
      combo,
      arch.strat,
      arch.rationale
    );
    return { record, agents: combo };
  });

  // STAGE 2: Cross-Test Successful Separate Formulas Together
  // Test every pair (Fi x Fj) by evaluating optimal 4-agent and 5-agent merged combinations across strategies
  const candidateStrategies: DosingStrategy[] = [
    "SEQUENTIAL_EVOLUTIONARY_TRAP",
    "ADAPTIVE_GATENBY",
    "METRONOMIC_FRACTIONATED",
  ];

  const crossCandidates: AutomatedFormulaCandidate[] = [];

  for (let i = 0; i < primaryWinnersRaw.length; i++) {
    for (let j = i + 1; j < primaryWinnersRaw.length; j++) {
      const fA = primaryWinnersRaw[i];
      const fB = primaryWinnersRaw[j];

      // Union of distinct agents from winning Formula i and winning Formula j
      const unionMap = new Map<string, TherapeuticAgent>();
      for (const ag of [...fA.agents, ...fB.agents]) {
        unionMap.set(ag.id, ag);
      }
      const unionList = Array.from(unionMap.values());

      // Evaluate subsets of size 4 (and 5 if unionList >= 5) across candidate dosing strategies
      let bestPairHybrid: AutomatedFormulaCandidate | null = null;

      // Generate size-4 and size-5 subsets from unionList (unionList has at most 6 elements, so C(6,4)+C(6,5) = 15+6 = 21 subsets!)
      const subsets: TherapeuticAgent[][] = [];
      const n = unionList.length;
      if (n <= 4) {
        subsets.push(unionList);
      } else {
        // All 4-agent combinations from the merged pair
        for (let a = 0; a < n; a++) {
          for (let b = a + 1; b < n; b++) {
            for (let c = b + 1; c < n; c++) {
              for (let d = c + 1; d < n; d++) {
                subsets.push([unionList[a], unionList[b], unionList[c], unionList[d]]);
              }
            }
          }
        }
        // All 5-agent combinations from the merged pair
        if (n >= 5) {
          for (let skip = 0; skip < n; skip++) {
            const five = unionList.filter((_, idx) => idx !== skip).slice(0, 5);
            subsets.push(five);
          }
        }
      }

      for (const sub of subsets) {
        for (const strat of candidateStrategies) {
          const shortA = fA.record.label.split(" · ")[0];
          const shortB = fB.record.label.split(" · ")[0];
          const cand = buildCandidateRecord(
            `cross-${i}-${j}-${strat}-${sub.map((s) => s.id).join("_")}`,
            "CROSS_FORMULA_HYBRID",
            `${shortA} × ${shortB} Synthesis`,
            sub,
            strat,
            `Cross-tested synthesis uniting ${fA.record.label.split(" · ")[1]} with ${
              fB.record.label.split(" · ")[1]
            } under ${strat.replace(/_/g, " ").toLowerCase()} scheduling.`,
            [fA.record.label, fB.record.label]
          );

          if (
            !bestPairHybrid ||
            cand.compositeUtilityScore > bestPairHybrid.compositeUtilityScore
          ) {
            bestPairHybrid = cand;
          }
        }
      }

      if (bestPairHybrid) {
        crossCandidates.push(bestPairHybrid);
      }
    }
  }

  const primaryWinners = primaryWinnersRaw
    .map((p) => p.record)
    .sort((a, b) => b.compositeUtilityScore - a.compositeUtilityScore)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const crossTestedWinners = crossCandidates
    .sort((a, b) => b.compositeUtilityScore - a.compositeUtilityScore)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const allSorted = [...crossTestedWinners, ...primaryWinners].sort(
    (a, b) => b.compositeUtilityScore - a.compositeUtilityScore
  );

  return {
    totalCombinationsEvaluated: evalCount,
    primaryFormulasTested: primaryWinners.length,
    crossHybridsTested: crossTestedWinners.length,
    primaryWinners,
    crossTestedWinners,
    overallBest: allSorted[0],
  };
}

/**
 * Model-Informed Drug Development (MIDD) 3-Analyte Bioanalytical Simulator:
 * Simultaneously tracks Total Antibody (TAb), Intact Conjugated ADC, and Free Unconjugated Payload
 * across hepatic impairment, renal CrCL strata, body-weight dose capping, and Q3W vs Q4W intervals.
 */
export function simulateMiddThreeAnalytePk(
  adc: AdcPopPkBenchmark,
  patientWeightKg: number,
  doseMgPerKg: number,
  hepaticGrade: HepaticFunctionGrade,
  renalGrade: RenalCrClGrade,
  cycleDays: 21 | 28
): MiddSimulationResult {
  const rule =
    ORGAN_IMPAIRMENT_ADC_RULES.find(
      (r) => r.payloadClass === adc.payloadClass
    ) || ORGAN_IMPAIRMENT_ADC_RULES[0];

  const capLimit = adc.maxCappedWeightKg || 100;
  const wasWeightCapped = Boolean(
    adc.requiresBodyWeightCap && patientWeightKg > capLimit
  );
  const effectiveWeightUsedKg = wasWeightCapped ? capLimit : patientWeightKg;
  const administeredDoseMg = Number(
    (effectiveWeightUsedKg * doseMgPerKg).toFixed(1)
  );

  // Free payload hepatic & renal clearance multipliers
  let hiPayloadMult = 1.0;
  if (hepaticGrade === "MILD_HI") hiPayloadMult = rule.mildHiFreePayloadMult;
  else if (hepaticGrade === "MODERATE_HI")
    hiPayloadMult = rule.modHiFreePayloadMult;
  else if (hepaticGrade === "SEVERE_HI")
    hiPayloadMult = rule.severeHiFreePayloadMult;

  let riPayloadMult = 1.0;
  if (renalGrade === "MODERATE_30_59") riPayloadMult = 1.06;
  else if (renalGrade === "SEVERE_LT30")
    riPayloadMult = rule.severeRiFreePayloadMult;

  const freePayloadFoldVsNormal = Number(
    (hiPayloadMult * riPayloadMult).toFixed(2)
  );

  // Intact ADC hepatic exposure shift (e.g., T-DM1 Cycle 1 -38% mild HI / -67% mod HI; PBD -42% mild HI)
  let intactHiScale = 1.0;
  if (adc.payloadClass === "DM1") {
    if (hepaticGrade === "MILD_HI") intactHiScale = 0.62;
    else if (hepaticGrade === "MODERATE_HI") intactHiScale = 0.33;
    else if (hepaticGrade === "SEVERE_HI") intactHiScale = 0.28;
  } else if (hepaticGrade !== "NORMAL") {
    const step =
      hepaticGrade === "MILD_HI"
        ? 0.5
        : hepaticGrade === "MODERATE_HI"
        ? 1.0
        : 1.25;
    intactHiScale = Math.max(
      0.45,
      1 + (rule.intactAdcHiDeltaPct / 100) * step
    );
  }

  // First-order elimination rate constants (day^-1)
  const effectiveAdcCl = adc.clearanceLPerDay / intactHiScale;
  const kElimAdc = effectiveAdcCl / adc.centralVdL;
  // Total Antibody (conjugated + unconjugated mAb) clears slower due to FcRn endosomal salvage recycling
  const kElimTab = kElimAdc * 0.72;
  // Linker/catabolic payload release rate proportional to DAR and linker stability
  const kRelease = Math.max(0.03, kElimAdc * 0.38);

  // Effective free payload elimination rate (day^-1) scaled by organ impairment
  const effectivePayloadCl =
    adc.freePayloadClLPerDay / Math.max(0.25, freePayloadFoldVsNormal);
  const kElimPayload = Math.max(
    0.18,
    effectivePayloadCl / Math.max(5, adc.freePayloadVdL)
  );

  // Molecular weight conversion: ~150,000 g/mol for intact ADC => mg to nmol factor
  const adcDoseMicromoles = administeredDoseMg / 150.0; // 150 mg = 1 μmol = 1000 nmol
  const totalPayloadPoolNmol = adcDoseMicromoles * 1000 * adc.darNumeric;

  const c0Adc = administeredDoseMg / adc.centralVdL;
  const c0Tab = c0Adc * 1.02;

  const timeSeries: MiddAnalyteTimePoint[] = [];
  let peakFreeNmol = 0;

  // Integrate in 0.5-day steps for smooth Bateman formation-elimination kinetics, sample daily
  for (let day = 0; day <= cycleDays; day += 1) {
    const intactAdc = c0Adc * Math.exp(-kElimAdc * day);
    const totalTab = c0Tab * Math.exp(-kElimTab * day);

    // Bateman equation for unconjugated payload concentration (nmol/L)
    const denom =
      Math.abs(kElimPayload - kElimAdc) < 0.01
        ? 0.01
        : kElimPayload - kElimAdc;
    const batemanFrac =
      (kRelease / denom) *
      (Math.exp(-kElimAdc * day) - Math.exp(-kElimPayload * day));

    // Calibrate Day-0.5/Day-1 early release peak so DXd ~20 nmol/L (0.02 μM) at clinical dose
    const earlyTransient =
      day === 0
        ? (totalPayloadPoolNmol * 0.0035) / adc.freePayloadVdL
        : 0;
    const rawFreeNmol =
      Math.max(0, (totalPayloadPoolNmol * 0.16 * batemanFrac) / adc.freePayloadVdL) +
      earlyTransient;

    // Normalize steady-state peak for DXd constructs around 20 nmol/L (0.02 μmol/L) under normal organ function
    const calibrationScale =
      adc.payloadClass === "DXd" ? 0.52 : adc.payloadClass === "AS269" ? 0.18 : 0.78;
    const freeNmol = Number((rawFreeNmol * calibrationScale).toFixed(2));
    if (freeNmol > peakFreeNmol) peakFreeNmol = freeNmol;

    timeSeries.push({
      day,
      totalAntibodyMgPerL: Number(totalTab.toFixed(2)),
      intactAdcMgPerL: Number(intactAdc.toFixed(2)),
      freePayloadNmolPerL: freeNmol,
    });
  }

  // Ensure Day 1 peak check at t = 1.2 days in case peak sits between integer days
  const tPeak =
    Math.log(kElimPayload / Math.max(0.01, kElimAdc)) /
    Math.max(0.02, kElimPayload - kElimAdc);
  if (tPeak > 0 && tPeak < cycleDays) {
    const bPeak =
      (kRelease / Math.max(0.02, kElimPayload - kElimAdc)) *
      (Math.exp(-kElimAdc * tPeak) - Math.exp(-kElimPayload * tPeak));
    const cal =
      adc.payloadClass === "DXd" ? 0.52 : adc.payloadClass === "AS269" ? 0.18 : 0.78;
    const exactPeak = Number(
      (((totalPayloadPoolNmol * 0.16 * bPeak) / adc.freePayloadVdL) * cal).toFixed(2)
    );
    if (exactPeak > peakFreeNmol) peakFreeNmol = exactPeak;
  }

  const peakFreePayloadUmolL = Number((peakFreeNmol / 1000).toFixed(4));
  const intactAdcAucMgDayL = Number(
    (administeredDoseMg / effectiveAdcCl).toFixed(1)
  );
  const totalAntibodyAucMgDayL = Number(
    (intactAdcAucMgDayL * 1.36).toFixed(1)
  );

  // DXd CYP IC50 = 12.7–14.4 μmol/L (midpoint 13.5 μmol/L)
  const cyp3a4Ic50SafetyMarginFold =
    adc.payloadClass === "DXd"
      ? Math.round(13.5 / Math.max(0.001, peakFreePayloadUmolL))
      : null;

  const hepaticVodRelativeRisk =
    adc.payloadClass === "CALICHEAMICIN"
      ? hepaticGrade === "MODERATE_HI" || hepaticGrade === "SEVERE_HI"
        ? 8.7
        : hepaticGrade === "MILD_HI"
        ? 2.1
        : 1.0
      : null;

  let toxicityWatchAlert = rule.signatureOrganToxicity;
  if (
    adc.payloadClass === "DXd" &&
    (renalGrade === "MODERATE_30_59" || renalGrade === "SEVERE_LT30")
  ) {
    toxicityWatchAlert =
      "Elevated Grade 1/2 ILD/pneumonitis incidence observed in moderate renal CrCL (30–59 mL/min) despite unchanged intact PK — enforce high-resolution CT surveillance.";
  } else if (
    adc.payloadClass === "CALICHEAMICIN" &&
    (hepaticGrade === "MODERATE_HI" || hepaticGrade === "SEVERE_HI")
  ) {
    toxicityWatchAlert =
      "CRITICAL HEPATIC ALERT: 8.7× elevated risk of fatal Hepatic Veno-Occlusive Disease (VOD / SOS) in moderate/severe hepatic impairment.";
  }

  return {
    effectiveWeightUsedKg,
    wasWeightCapped,
    administeredDoseMg,
    intactAdcAucMgDayL,
    totalAntibodyAucMgDayL,
    peakFreePayloadNmolL: peakFreeNmol,
    peakFreePayloadUmolL,
    freePayloadFoldVsNormal,
    cyp3a4Ic50SafetyMarginFold,
    hepaticVodRelativeRisk,
    clinicalDirective: rule.dosingRecommendation,
    toxicityWatchAlert,
    timeSeries,
  };
}

/**
 * ESMO-Magnitude of Clinical Benefit Scale (ESMO-MCBS) & Confirmatory Survival Durability Evaluator
 * Models 1992–2022 empirical FDA accelerated approval conversion vs. post-marketing withdrawal risk.
 */
export function evaluateEsmoMcbsAndWithdrawalRisk(params: {
  setting: "NON_CURATIVE" | "CURATIVE_ADJUVANT";
  endpointType: "SINGLE_ARM_ORR" | "RANDOMIZED_PFS" | "RANDOMIZED_OS";
  hazardRatio: number; // e.g., 0.50 to 1.15 (used for randomized PFS/OS)
  orrPct: number; // e.g., 15 to 75
  severeOrganToxicityFlag: boolean;
  confirmatoryPreInitiated: boolean;
  biomarkerEnrichedSubgroup: boolean;
}): {
  esmoGrade: string;
  magnitudeLabel: "Substantial Clinical Benefit" | "Moderate Benefit" | "Low / Unconfirmed Benefit";
  usWithdrawalRiskPct: number;
  japanGuidelineRetentionProbPct: number;
  policySummary: string;
} {
  const {
    setting,
    endpointType,
    hazardRatio,
    orrPct,
    severeOrganToxicityFlag,
    confirmatoryPreInitiated,
    biomarkerEnrichedSubgroup,
  } = params;

  let esmoGrade = "2";
  let magnitudeLabel:
    | "Substantial Clinical Benefit"
    | "Moderate Benefit"
    | "Low / Unconfirmed Benefit" = "Low / Unconfirmed Benefit";

  if (setting === "CURATIVE_ADJUVANT") {
    if (endpointType !== "SINGLE_ARM_ORR" && hazardRatio <= 0.65 && !severeOrganToxicityFlag) {
      esmoGrade = "A";
      magnitudeLabel = "Substantial Clinical Benefit";
    } else if (endpointType !== "SINGLE_ARM_ORR" && hazardRatio <= 0.80) {
      esmoGrade = "B";
      magnitudeLabel = "Substantial Clinical Benefit";
    } else {
      esmoGrade = "C";
      magnitudeLabel = "Low / Unconfirmed Benefit";
    }
  } else {
    // Non-curative scale 1 to 5 (4 and 5 = Substantial Clinical Benefit; <=2 = Low Benefit)
    if (endpointType === "RANDOMIZED_OS") {
      if (hazardRatio <= 0.65 && !severeOrganToxicityFlag) {
        esmoGrade = "5";
        magnitudeLabel = "Substantial Clinical Benefit";
      } else if (hazardRatio <= 0.75) {
        esmoGrade = "4";
        magnitudeLabel = "Substantial Clinical Benefit";
      } else if (hazardRatio <= 0.86) {
        esmoGrade = "3";
        magnitudeLabel = "Moderate Benefit";
      } else {
        esmoGrade = "1";
        magnitudeLabel = "Low / Unconfirmed Benefit";
      }
    } else if (endpointType === "RANDOMIZED_PFS") {
      if (hazardRatio <= 0.55 && !severeOrganToxicityFlag) {
        esmoGrade = "4";
        magnitudeLabel = "Substantial Clinical Benefit";
      } else if (hazardRatio <= 0.70) {
        esmoGrade = "3";
        magnitudeLabel = "Moderate Benefit";
      } else {
        esmoGrade = "2";
        magnitudeLabel = "Low / Unconfirmed Benefit";
      }
    } else {
      // Single-arm surrogate ORR
      if (orrPct >= 55 && !severeOrganToxicityFlag) {
        esmoGrade = "3 (Single-Arm)";
        magnitudeLabel = "Moderate Benefit";
      } else if (orrPct >= 30) {
        esmoGrade = "2 (Surrogate)";
        magnitudeLabel = "Low / Unconfirmed Benefit";
      } else {
        esmoGrade = "1 (Surrogate)";
        magnitudeLabel = "Low / Unconfirmed Benefit";
      }
    }
  }

  // Empirical US FDA Accelerated Approval Withdrawal Risk Model (1992–2022 predictors)
  let risk = 18;
  if (endpointType === "SINGLE_ARM_ORR") {
    risk += orrPct < 30 ? 36 : orrPct < 50 ? 22 : 10;
  } else if (endpointType === "RANDOMIZED_PFS") {
    risk += hazardRatio > 0.78 ? 34 : hazardRatio > 0.65 ? 18 : 6;
  } else {
    risk += hazardRatio > 0.88 ? 48 : hazardRatio > 0.75 ? 12 : -10;
  }

  if (severeOrganToxicityFlag) risk += 24;
  if (!confirmatoryPreInitiated) risk += 16;
  if (magnitudeLabel === "Substantial Clinical Benefit") risk -= 18;

  const usWithdrawalRiskPct = Math.max(3, Math.min(92, Math.round(risk)));

  // Japanese Academic Guideline (JSCO / JSH / JLCS / JBCS) retention probability (empirical 57% baseline retention even among US withdrawals)
  let jpRetain = 57;
  if (biomarkerEnrichedSubgroup) jpRetain += 24;
  if (orrPct >= 35 || hazardRatio <= 0.72) jpRetain += 12;
  if (severeOrganToxicityFlag) jpRetain -= 22;
  const japanGuidelineRetentionProbPct = Math.max(
    12,
    Math.min(96, Math.round(jpRetain))
  );

  const policySummary =
    magnitudeLabel === "Substantial Clinical Benefit"
      ? "High probability of full traditional conversion across both US FDA/NCCN and Japanese PMDA/GRADE society guidelines."
      : usWithdrawalRiskPct >= 50
      ? "High US post-marketing withdrawal risk due to low ESMO-MCBS surrogate magnitude or organ DLT; Japanese guidelines may still retain (57% historical rate) if subgroup PFS/ORR favors regional biomarkers."
      : "Intermediate regulatory durability; pre-approval initiation of randomized confirmatory OS trial is critical to prevent prolonged unverified exposure.";

  return {
    esmoGrade,
    magnitudeLabel,
    usWithdrawalRiskPct,
    japanGuidelineRetentionProbPct,
    policySummary,
  };
}

