export type PathwayKey =
  | "rtkRas"
  | "pi3kMtor"
  | "ddrCellCycle"
  | "apoptosis"
  | "immuneTme"
  | "angiogenesis"
  | "metabolismFerroptosis"
  | "epigenetics"
  | "cscWntNotch"
  | "nfkbInflammation";

export type PathwayVector = Record<PathwayKey, number>;

export interface PathwayNodeMeta {
  key: PathwayKey;
  label: string;
  shortLabel: string;
  hallmark: string;
  keyGenes: string[];
  x: number;
  y: number;
  connections: PathwayKey[];
}

export type AgentCategory =
  | "TARGETED_SMALL_MOLECULE"
  | "IMMUNOTHERAPY_BIOLOGIC"
  | "REPURPOSED_METABOLIC"
  | "PHYTOCHEMICAL_BOTANICAL"
  | "EXPLORATORY_HYPOTHETICAL";

export type OrganToxicityAxis =
  | "HEMATOLOGIC"
  | "HEPATIC"
  | "RENAL"
  | "CARDIAC"
  | "NEUROLOGIC"
  | "IMMUNE_IRAE";

export interface HypothesisRubricScores {
  targetEngagement: number;
  selectivityIndex: number;
  bioavailability: number;
  resistanceBarrier: number;
  clinicalPlausibility: number;
  compositeScore: number;
}

export interface TherapeuticAgent {
  id: string;
  name: string;
  category: AgentCategory;
  sourceOrFormula: string;
  evidenceLevel: "FDA Approved" | "Phase II/III Clinical" | "Repurposed Clinical" | "Preclinical / Botanical" | "Exploratory Hypothesis";
  primaryTargets: string[];
  mechanismSummary: string;
  referenceDoseMg: number;
  doseUnit: string;
  dosingFrequency: string;
  ec50MicroMolar: number;
  halfLifeHours: number;
  oralBioavailabilityPct: number;
  bbbPenetration: number; // 0 to 1
  cyp3a4Sensitivity: number; // 0 to 1
  renalClearanceFraction: number; // 0 to 1
  toxicityLoad: number; // 0.02 to 0.50 baseline per standard dose
  primaryToxicityOrgan: OrganToxicityAxis;
  immunogenicBoost: number; // 0 to 0.5
  pathwayWeights: PathwayVector;
  rubricScores: HypothesisRubricScores;
  isCustom?: boolean;
}

export interface CancerTypeProfile {
  id: string;
  name: string;
  organSystem: string;
  etiologiesAndCauses: string[];
  canonicalDrivers: string[];
  intrinsicGrowthRatePerDay: number; // r_0
  mutationRateMu: number; // Goldie-Coldman resistance mutation rate
  requiresBbbPenetration: boolean;
  baselineHypoxiaPct: number;
  baselineTmb: number; // mutations / Mb
  pathwayDependencies: PathwayVector;
}

export type Cyp3a4Phenotype = "NORMAL" | "INTERMEDIATE" | "POOR" | "ULTRA_RAPID";

export type DosingStrategy =
  | "MTD_CONTINUOUS"
  | "METRONOMIC_FRACTIONATED"
  | "ADAPTIVE_GATENBY"
  | "SEQUENTIAL_EVOLUTIONARY_TRAP";

export interface PatientDigitalTwin {
  age: number;
  weightKg: number;
  heightCm: number;
  egfrMlMin: number;
  cyp3a4Phenotype: Cyp3a4Phenotype;
  initialTumorVolumeCm3: number;
  tmbMutPerMb: number;
  hypoxiaFractionPct: number;
  priorLinesOfTherapy: number;
  syncedGenomicSymbol?: string;
}

export interface PairwiseSynergyCell {
  agentAId: string;
  agentBId: string;
  agentAName: string;
  agentBName: string;
  combinationIndex: number; // Chou-Talalay CI: < 0.85 strong synergy, ~1.0 additive, > 1.15 antagonistic
  blissExcessPct: number;
  rationale: string;
  sharedToxicityWarning: boolean;
}

export interface PersonalizedAgentDose {
  agentId: string;
  agentName: string;
  category: AgentCategory;
  referenceDose: string;
  personalizedDoseMg: number;
  doseUnit: string;
  scheduleInstruction: string;
  adjustmentFactor: number;
  adjustmentReason: string;
  effectiveTumorExposurePct: number;
}

export interface TimePointMetrics {
  day: number;
  sensitiveVolumeCm3: number;
  resistantVolumeCm3: number;
  totalVolumeCm3: number;
  untreatedControlCm3: number;
  p10VolumeCm3: number;
  p90VolumeCm3: number;
  immuneEffectorIndex: number;
  systemicToxicityGrade: number; // 0 to 4.5 CTCAE scale
  dosingActive: boolean;
  kaplanMeierPfsPct: number;
}

export interface SimulationSummary {
  initialVolumeCm3: number;
  finalVolumeCm3: number;
  minNadirVolumeCm3: number;
  nadirDay: number;
  volumeReductionPct: number;
  completeReversalProbabilityPct: number;
  objectiveResponseRatePct: number;
  medianPfsDays: number;
  meanCombinationIndex: number;
  pathwayCoveragePct: number;
  peakToxicityGrade: number;
  therapeuticIndexScore: number;
  resistantCloneFractionEndPct: number;
  postTreatmentPathways: PathwayVector;
  pairwiseSynergies: PairwiseSynergyCell[];
  personalizedRegimen: PersonalizedAgentDose[];
  trajectory: TimePointMetrics[];
}

export interface LiveClinicalTrial {
  nctId: string;
  title: string;
  overallStatus: string;
  phases: string[];
  enrollment: number;
  conditions: string[];
  interventions: Array<{ type: string; name: string; description: string }>;
  primaryOutcomes: string[];
  sponsor: string;
  startDate: string;
  lastUpdated: string;
  url: string;
}

export interface LivePubMedArticle {
  pmid: string;
  title: string;
  journal: string;
  pubDate: string;
  authors: string[];
  doi: string;
  url: string;
}

export interface LiveGenomicProfile {
  symbol: string;
  name: string;
  entrezId: string;
  ensemblId: string;
  locus: string;
  geneType: string;
  summary: string;
  reactomePathways: string[];
  tractability: string[];
  diseaseAssociations: Array<{ disease: string; score: number }>;
  knownDrugs: Array<{
    drugName: string;
    drugType: string;
    phase: number;
    mechanismOfAction: string;
  }>;
}

export type AdcPayloadClass =
  | "DXd"
  | "MMAE"
  | "SN38"
  | "DM1"
  | "DM4"
  | "DUAL_MMAEF"
  | "CALICHEAMICIN"
  | "PBD_SG3199"
  | "NIR_IR700"
  | "GRM"
  | "AS269"
  | "DUOCARMAZINE"
  | "AF_HPA";

export type HepaticFunctionGrade =
  | "NORMAL"
  | "MILD_HI"
  | "MODERATE_HI"
  | "SEVERE_HI";

export type RenalCrClGrade =
  | "NORMAL_GE90"
  | "MILD_60_89"
  | "MODERATE_30_59"
  | "SEVERE_LT30";

export interface AdcPopPkBenchmark {
  id: string;
  name: string;
  approvalCategory:
    | "FDA Approved Solid-Tumor"
    | "FDA Approved Hematologic"
    | "PMDA Approved (NIR-PIT)"
    | "Phase III / Clinical Pipeline"
    | "Next-Gen / Non-Classical";
  targetAntigen: string;
  payload: string;
  payloadClass: AdcPayloadClass;
  linkerType: string;
  darLabel: string;
  darNumeric: number;
  bystanderProfile: string;
  clearanceLPerDay: number;
  centralVdL: number;
  freePayloadVdL: number;
  freePayloadClLPerDay: number;
  referenceDoseMgPerKg: number;
  requiresBodyWeightCap?: boolean;
  maxCappedWeightKg?: number;
  payloadVdL?: string;
  steadyStateFreePayloadCmaxUm?: number;
  pivotalTrialsSummary: string;
  clinicalHighlights: string;
  safetyMonitoringNote: string;
  linkedAgentId: string;
  defaultCancerId: string;
}

export interface OrganImpairmentAdcRule {
  payloadClass: AdcPayloadClass;
  classLabel: string;
  representativeAdcs: string;
  mildHiFreePayloadMult: number;
  modHiFreePayloadMult: number;
  severeHiFreePayloadMult: number;
  intactAdcHiDeltaPct: number;
  mildModRiPkEffect: string;
  severeRiFreePayloadMult: number;
  cypDdiMarginSummary: string;
  dosingRecommendation: string;
  signatureOrganToxicity: string;
}

export interface MiddAnalyteTimePoint {
  day: number;
  totalAntibodyMgPerL: number;
  intactAdcMgPerL: number;
  freePayloadNmolPerL: number;
}

export interface MiddSimulationResult {
  effectiveWeightUsedKg: number;
  wasWeightCapped: boolean;
  administeredDoseMg: number;
  intactAdcAucMgDayL: number;
  totalAntibodyAucMgDayL: number;
  peakFreePayloadNmolL: number;
  peakFreePayloadUmolL: number;
  freePayloadFoldVsNormal: number;
  cyp3a4Ic50SafetyMarginFold: number | null;
  hepaticVodRelativeRisk: number | null;
  clinicalDirective: string;
  toxicityWatchAlert: string;
  timeSeries: MiddAnalyteTimePoint[];
}

export interface RegulatoryDiscrepancyCase {
  id: string;
  agentOrRegimen: string;
  modalityAndTarget: string;
  indication: string;
  cancerArchetypeId: string;
  linkedAgentIds: string[];
  initialSurrogateEndpoint: string;
  confirmatoryTrialResult: string;
  usFdaAndNccnStatus: string;
  japaneseSociety: "JSH" | "JLCS" | "JBCS" | "PMDA / JSCO";
  japaneseGuidelineGrade: string;
  esmoMcbsClassification: string;
  regulatoryDivergenceAnalysis: string;
}

export interface BotanicalIc50Entry {
  compoundCode: string;
  botanicalSource: string;
  plantFamily: string;
  targetCellLines: string;
  reportedIc50Nm: string;
  minIc50Nm: number;
  primaryMechanism: string;
  cancerContextId: string;
}

export interface AutomatedFormulaCandidate {
  id: string;
  rank: number;
  tier: "PRIMARY_ARCHETYPE" | "CROSS_FORMULA_HYBRID";
  parentFormulaLabels?: [string, string];
  label: string;
  agentIds: string[];
  agentNames: string[];
  recommendedStrategy: DosingStrategy;
  completeReversalPct: number;
  objectiveResponsePct: number;
  preventionIndexPct: number;
  pathwayCoveragePct: number;
  meanCi: number;
  peakToxicityGrade: number;
  compositeUtilityScore: number;
  rationale: string;
}

export interface AutomatedTournamentSummary {
  totalCombinationsEvaluated: number;
  primaryFormulasTested: number;
  crossHybridsTested: number;
  primaryWinners: AutomatedFormulaCandidate[];
  crossTestedWinners: AutomatedFormulaCandidate[];
  overallBest: AutomatedFormulaCandidate;
}

