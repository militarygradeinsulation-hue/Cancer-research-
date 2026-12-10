import { PathwayKey } from "../types/oncology";

export type TrialResultOutcome = "Positive" | "Negative" | "Mixed";

export type PrimaryEndpointCategory =
  | "Overall Survival (OS)"
  | "Progression-Free Survival (PFS)"
  | "Objective Response Rate (ORR)";

export interface SourceCitation {
  label: string;
  url: string;
}

export interface PublishedDrugEvidenceRecord {
  id: string;
  drugName: string;
  mechanismClass: string;
  indication: string;
  pivotalTrialName: string;
  nctId: string;
  phase: "Phase III" | "Phase II";
  resultOutcome: TrialResultOutcome;
  primaryEndpoint: PrimaryEndpointCategory;
  sampleSizeN: number;
  // Standardized effect metric for Evidence Map X/Y plotting (e.g., % relative risk reduction 1 - HR, or ORR % normalized)
  effectMetricLabel: string;
  effectPointEstimate: number; // e.g., 0.47 for HR 0.47, or 43.3 for ORR 43.3%
  effectCi95Lower: number;
  effectCi95Upper: number;
  standardizedEffectMagnitudePct: number; // 0 to 65 scale for scatter map X-axis
  standardizedEffectUncertaintyPct: number; // +/- error bar half-width
  evidenceStrengthScore: number; // 0 to 100 empirical evidence score (OS > PFS > single-arm ORR, penalized for wide CI / failed confirmatory)
  evidenceUncertaintyHalfWidth: number;
  regulatorStatusSummary: string;
  uncertaintyStatement: string;
  pathwayTargets: PathwayKey[];
  primarySource: SourceCitation;
  confirmatorySecondSource: SourceCitation;
}

export interface RegulatoryTimelineMilestone {
  id: string;
  date: string;
  yearNumeric: number;
  drugName: string;
  indication: string;
  agency: "FDA" | "EMA" | "FDA & EMA" | "PMDA";
  actionType:
    | "Traditional / Confirmatory Approval"
    | "Accelerated / Conditional Approval"
    | "Indication Withdrawal / Non-Renewal"
    | "Advisory / Confirmatory Failure";
  metricSnapshot: string;
  metricSourceUrl: string;
  uncertaintyNote: string;
  primarySource: SourceCitation;
  secondSource: SourceCitation;
}

export interface DailyEvidenceFeedItem {
  id: string;
  recordedDate: string;
  drug: string;
  eventType:
    | "FDA / EMA Approval"
    | "Indication Withdrawal"
    | "Phase III Trial Readout"
    | "Trial Readout Posted"
    | "Registry Update";
  phase: string;
  endpointLabel: string;
  resultSummary: string;
  uncertaintyNote: string;
  primarySourceLabel: string;
  primarySourceUrl: string;
  secondarySourceLabel: string;
  secondarySourceTitle?: string;
  secondarySourceUrl: string;
  dualConfirmed: boolean;
}

export interface DisciplinaryReviewerEntry {
  discipline:
    | "Clinical Oncology"
    | "Pharmacology"
    | "Evolutionary Biology"
    | "Immunology"
    | "Biostatistics";
  positionHeadline: string;
  detailedCritique: string;
  challengedDiscipline: string;
  namedAssumptionChallenged: string;
  supportingCitation: SourceCitation;
}

export interface MultiDisciplineDebateCase {
  evidenceId: string;
  topicTitle: string;
  consensusPoints: string[];
  disagreementPoints: string[];
  uncertaintySummary: string;
  reviewers: DisciplinaryReviewerEntry[];
}

export interface CrossDisciplineConcept {
  id: string;
  fieldOrigin: "Ecology" | "Game Theory" | "Control Theory" | "Statistical Physics";
  conceptTitle: string;
  maturityLabel: "Established" | "Emerging" | "Speculative";
  oncologyApplication: string;
  challengedOrthodoxAssumption: string;
  quantitativeMetricText: string;
  quantitativeSource: SourceCitation;
  confirmatorySource: SourceCitation;
  uncertaintyCaveat: string;
}

export const PUBLISHED_EVIDENCE_RECORDS: PublishedDrugEvidenceRecord[] = [
  {
    id: "ev-pembro-ev302",
    drugName: "Enfortumab Vedotin + Pembrolizumab",
    mechanismClass: "Nectin-4 vc-MMAE ADC + Anti-PD-1 mAb",
    indication: "Untreated Locally Advanced or Metastatic Urothelial Carcinoma",
    pivotalTrialName: "EV-302 / KEYNOTE-A39",
    nctId: "NCT04223856",
    phase: "Phase III",
    resultOutcome: "Positive",
    primaryEndpoint: "Overall Survival (OS)",
    sampleSizeN: 886,
    effectMetricLabel: "OS HR 0.47 (95% CI 0.38–0.58 · mOS 31.5 vs 16.1 mo)",
    effectPointEstimate: 0.47,
    effectCi95Lower: 0.38,
    effectCi95Upper: 0.58,
    standardizedEffectMagnitudePct: 53,
    standardizedEffectUncertaintyPct: 10,
    evidenceStrengthScore: 96,
    evidenceUncertaintyHalfWidth: 3,
    regulatorStatusSummary: "FDA Full Approval (Dec 2023) · EMA Approved (Aug 2024)",
    uncertaintyStatement:
      "Open-label design; 55.9% Grade ≥3 TRAEs (peripheral sensory neuropathy & maculopapular rash) limit long-term treatment duration in frail cohorts.",
    pathwayTargets: ["ddrCellCycle", "immuneTme", "apoptosis"],
    primarySource: {
      label: "NEJM 2024 (PMID 38446675)",
      url: "https://pubmed.ncbi.nlm.nih.gov/38446675/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT04223856)",
      url: "https://clinicaltrials.gov/study/NCT04223856",
    },
  },
  {
    id: "tdxd-destiny-breast04",
    drugName: "Trastuzumab Deruxtecan (T-DXd)",
    mechanismClass: "HER2-Directed GGFG-DXd Topo I ADC (DAR 8)",
    indication: "HER2-Low Unresectable or Metastatic Breast Cancer",
    pivotalTrialName: "DESTINY-Breast04",
    nctId: "NCT03734029",
    phase: "Phase III",
    resultOutcome: "Positive",
    primaryEndpoint: "Overall Survival (OS)",
    sampleSizeN: 557,
    effectMetricLabel: "OS HR 0.64 (95% CI 0.49–0.84 · mOS 23.9 vs 17.5 mo)",
    effectPointEstimate: 0.64,
    effectCi95Lower: 0.49,
    effectCi95Upper: 0.84,
    standardizedEffectMagnitudePct: 36,
    standardizedEffectUncertaintyPct: 17.5,
    evidenceStrengthScore: 94,
    evidenceUncertaintyHalfWidth: 4,
    regulatorStatusSummary: "FDA Approved (Aug 2022) · EMA EPAR Approved (Jan 2023)",
    uncertaintyStatement:
      "Inter-pathologist concordance between HER2 IHC 0 and IHC 1+ is modest; drug-related ILD/pneumonitis occurred in 12.1% (0.8% fatal Grade 5 events).",
    pathwayTargets: ["rtkRas", "ddrCellCycle", "apoptosis", "immuneTme"],
    primarySource: {
      label: "NEJM 2022 (PMID 35665782)",
      url: "https://pubmed.ncbi.nlm.nih.gov/35665782/",
    },
    confirmatorySecondSource: {
      label: "EMA Enhertu EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/enhertu",
    },
  },
  {
    id: "osimertinib-flaura",
    drugName: "Osimertinib",
    mechanismClass: "3rd-Generation Irreversible EGFR Kinase Inhibitor",
    indication: "Untreated EGFR Ex19del / L858R Advanced NSCLC",
    pivotalTrialName: "FLAURA",
    nctId: "NCT02296125",
    phase: "Phase III",
    resultOutcome: "Positive",
    primaryEndpoint: "Overall Survival (OS)",
    sampleSizeN: 556,
    effectMetricLabel: "OS HR 0.80 (95% CI 0.64–1.00 · mOS 38.6 vs 31.8 mo)",
    effectPointEstimate: 0.80,
    effectCi95Lower: 0.64,
    effectCi95Upper: 1.00,
    standardizedEffectMagnitudePct: 20,
    standardizedEffectUncertaintyPct: 18,
    evidenceStrengthScore: 91,
    evidenceUncertaintyHalfWidth: 5,
    regulatorStatusSummary: "FDA & EMA First-Line Full Approval",
    uncertaintyStatement:
      "Upper 95% CI boundary of OS HR reaches 1.00 (P = 0.046); exploratory Asian subgroup OS HR was 1.00 (95% CI 0.75–1.32) amidst high post-progression crossover.",
    pathwayTargets: ["rtkRas", "pi3kMtor", "apoptosis"],
    primarySource: {
      label: "NEJM 2020 (PMID 31751012)",
      url: "https://pubmed.ncbi.nlm.nih.gov/31751012/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT02296125)",
      url: "https://clinicaltrials.gov/study/NCT02296125",
    },
  },
  {
    id: "sg-ascent",
    drugName: "Sacituzumab Govitecan",
    mechanismClass: "Trop-2 Hydrolyzable CL2A-SN-38 ADC (DAR 7.6)",
    indication: "Relapsed or Refractory Metastatic Triple-Negative Breast Cancer",
    pivotalTrialName: "ASCENT",
    nctId: "NCT02574455",
    phase: "Phase III",
    resultOutcome: "Positive",
    primaryEndpoint: "Overall Survival (OS)",
    sampleSizeN: 468,
    effectMetricLabel: "OS HR 0.48 (95% CI 0.38–0.59 · mOS 12.1 vs 6.7 mo)",
    effectPointEstimate: 0.48,
    effectCi95Lower: 0.38,
    effectCi95Upper: 0.59,
    standardizedEffectMagnitudePct: 52,
    standardizedEffectUncertaintyPct: 10.5,
    evidenceStrengthScore: 90,
    evidenceUncertaintyHalfWidth: 4,
    regulatorStatusSummary: "FDA Confirmatory Conversion (Apr 2021) · EMA EPAR (Nov 2021)",
    uncertaintyStatement:
      "Primary analysis excluded baseline brain metastases; open-label single-agent chemotherapy control; UGT1A1*28/*28 genotype elevates Grade ≥3 neutropenia and febrile risk.",
    pathwayTargets: ["ddrCellCycle", "apoptosis", "cscWntNotch"],
    primarySource: {
      label: "NEJM 2021 (PMID 33882206)",
      url: "https://pubmed.ncbi.nlm.nih.gov/33882206/",
    },
    confirmatorySecondSource: {
      label: "EMA Trodelvy EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/trodelvy",
    },
  },
  {
    id: "mirvetuximab-mirasol",
    drugName: "Mirvetuximab Soravtansine",
    mechanismClass: "FRα-Targeted Sulfo-SPDB DM4 ADC (DAR 3.4)",
    indication: "FRα-High Platinum-Resistant Epithelial Ovarian Cancer",
    pivotalTrialName: "MIRASOL",
    nctId: "NCT04209855",
    phase: "Phase III",
    resultOutcome: "Positive",
    primaryEndpoint: "Overall Survival (OS)",
    sampleSizeN: 453,
    effectMetricLabel: "OS HR 0.67 (95% CI 0.50–0.89 · mOS 16.46 vs 12.75 mo)",
    effectPointEstimate: 0.67,
    effectCi95Lower: 0.50,
    effectCi95Upper: 0.89,
    standardizedEffectMagnitudePct: 33,
    standardizedEffectUncertaintyPct: 19.5,
    evidenceStrengthScore: 88,
    evidenceUncertaintyHalfWidth: 5,
    regulatorStatusSummary: "FDA Full Conversion (Mar 2024) · EMA Approved (Nov 2024)",
    uncertaintyStatement:
      "Benefit confirmed strictly in VENTANA FOLR1 PS2+ ≥75% tumors (earlier FORWARD I trial with broader scoring failed primary PFS); 41–56% ocular keratopathy/blurred vision.",
    pathwayTargets: ["ddrCellCycle", "apoptosis"],
    primarySource: {
      label: "NEJM 2023 (PMID 38060803)",
      url: "https://pubmed.ncbi.nlm.nih.gov/38060803/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT04209855)",
      url: "https://clinicaltrials.gov/study/NCT04209855",
    },
  },
  {
    id: "tdm1-katherine-gatsby",
    drugName: "Trastuzumab Emtansine (T-DM1)",
    mechanismClass: "HER2 Non-Cleavable SMCC-DM1 ADC (DAR 3.5)",
    indication: "Residual Invasive HER2+ Breast (Positive) vs HER2+ Gastric (Negative)",
    pivotalTrialName: "KATHERINE & GATSBY",
    nctId: "NCT01772472",
    phase: "Phase III",
    resultOutcome: "Mixed",
    primaryEndpoint: "Progression-Free Survival (PFS)",
    sampleSizeN: 1486,
    effectMetricLabel: "Breast IDFS HR 0.50 (0.39–0.64) vs Gastric OS HR 1.15 (0.87–1.51)",
    effectPointEstimate: 0.50,
    effectCi95Lower: 0.39,
    effectCi95Upper: 0.64,
    standardizedEffectMagnitudePct: 34,
    standardizedEffectUncertaintyPct: 16,
    evidenceStrengthScore: 84,
    evidenceUncertaintyHalfWidth: 6,
    regulatorStatusSummary: "FDA/EMA Approved in HER2+ Breast · Negative / Unapproved in Gastric",
    uncertaintyStatement:
      "Tissue-context divergence: charged Lys-SMCC-DM1 catabolite lacks bystander diffusion, losing efficacy in spatially heterogeneous HER2+ gastric carcinomas (GATSBY).",
    pathwayTargets: ["rtkRas", "ddrCellCycle", "apoptosis"],
    primarySource: {
      label: "NEJM 2019 KATHERINE (PMID 30516102)",
      url: "https://pubmed.ncbi.nlm.nih.gov/30516102/",
    },
    confirmatorySecondSource: {
      label: "Lancet Oncol 2017 GATSBY (PMID 28341206)",
      url: "https://pubmed.ncbi.nlm.nih.gov/28341206/",
    },
  },
  {
    id: "tisotumab-innovatv301",
    drugName: "Tisotumab Vedotin",
    mechanismClass: "Tissue Factor (CD142) vc-MMAE ADC (DAR 4.0)",
    indication: "Second- or Third-Line Recurrent or Metastatic Cervical Cancer",
    pivotalTrialName: "innovaTV 301",
    nctId: "NCT04697628",
    phase: "Phase III",
    resultOutcome: "Positive",
    primaryEndpoint: "Overall Survival (OS)",
    sampleSizeN: 502,
    effectMetricLabel: "OS HR 0.70 (95% CI 0.54–0.89 · mOS 11.5 vs 9.5 mo)",
    effectPointEstimate: 0.70,
    effectCi95Lower: 0.54,
    effectCi95Upper: 0.89,
    standardizedEffectMagnitudePct: 30,
    standardizedEffectUncertaintyPct: 17.5,
    evidenceStrengthScore: 83,
    evidenceUncertaintyHalfWidth: 5,
    regulatorStatusSummary: "FDA Full Approval Conversion (Apr 2024) · EMA CHMP Positive (2025)",
    uncertaintyStatement:
      "Absolute median survival gain is 2.0 months with wide CI upper bound (0.89), accompanied by conjunctivitis/keratitis (53% in Phase II) and epistaxis.",
    pathwayTargets: ["ddrCellCycle", "angiogenesis", "apoptosis"],
    primarySource: {
      label: "NEJM 2024 (PMID 38963844)",
      url: "https://pubmed.ncbi.nlm.nih.gov/38963844/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT04697628)",
      url: "https://clinicaltrials.gov/study/NCT04697628",
    },
  },
  {
    id: "datodxd-tropion-breast01",
    drugName: "Datopotamab Deruxtecan (Dato-DXd)",
    mechanismClass: "Trop-2 GGFG-DXd Topo I ADC (DAR 4.0)",
    indication: "Inoperable or Metastatic HR+/HER2- Breast Cancer",
    pivotalTrialName: "TROPION-Breast01",
    nctId: "NCT05104866",
    phase: "Phase III",
    resultOutcome: "Mixed",
    primaryEndpoint: "Progression-Free Survival (PFS)",
    sampleSizeN: 732,
    effectMetricLabel: "PFS HR 0.63 (0.52–0.76) · Final OS HR 1.01 (0.83–1.22, Null)",
    effectPointEstimate: 0.63,
    effectCi95Lower: 0.52,
    effectCi95Upper: 0.76,
    standardizedEffectMagnitudePct: 24,
    standardizedEffectUncertaintyPct: 14,
    evidenceStrengthScore: 73,
    evidenceUncertaintyHalfWidth: 8,
    regulatorStatusSummary: "FDA Approved HR+/HER2- mBC (Jan 2025) based on PFS; OS Co-Primary Null",
    uncertaintyStatement:
      "Demonstrates PFS-to-OS surrogate dissociation: statistically significant 2.0-month median PFS improvement (6.9 vs 4.9 mo) did not translate into an Overall Survival advantage (HR 1.01).",
    pathwayTargets: ["ddrCellCycle", "apoptosis", "immuneTme"],
    primarySource: {
      label: "J Clin Oncol 2024 (PMID 39288389)",
      url: "https://pubmed.ncbi.nlm.nih.gov/39288389/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT05104866)",
      url: "https://clinicaltrials.gov/study/NCT05104866",
    },
  },
  {
    id: "sotorasib-codebreak200",
    drugName: "Sotorasib",
    mechanismClass: "Covalent KRAS G12C GDP-State Inhibitor",
    indication: "Previously Treated KRAS G12C-Mutated Advanced NSCLC",
    pivotalTrialName: "CodeBreaK 200",
    nctId: "NCT04303780",
    phase: "Phase III",
    resultOutcome: "Mixed",
    primaryEndpoint: "Progression-Free Survival (PFS)",
    sampleSizeN: 345,
    effectMetricLabel: "PFS HR 0.66 (0.51–0.86 · Δ 1.1 mo) · OS HR 1.01 (0.77–1.33)",
    effectPointEstimate: 0.66,
    effectCi95Lower: 0.51,
    effectCi95Upper: 0.86,
    standardizedEffectMagnitudePct: 19,
    standardizedEffectUncertaintyPct: 17.5,
    evidenceStrengthScore: 62,
    evidenceUncertaintyHalfWidth: 10,
    regulatorStatusSummary: "FDA ODAC Voted 10–2 PFS Unreliable (Oct 2023); Remains Conditional",
    uncertaintyStatement:
      "High methodological uncertainty: asymmetric early dropout in docetaxel arm, 5-week imaging interval vs 1.1-month mPFS difference, and 34% crossover confounded OS (HR 1.01).",
    pathwayTargets: ["rtkRas", "metabolismFerroptosis"],
    primarySource: {
      label: "Lancet 2023 (PMID 36764316)",
      url: "https://pubmed.ncbi.nlm.nih.gov/36764316/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT04303780)",
      url: "https://clinicaltrials.gov/study/NCT04303780",
    },
  },
  {
    id: "akalux-nirpit-rm1929",
    drugName: "Cetuximab Sarotalocan (Akalux®)",
    mechanismClass: "Anti-EGFR + IRDye700DX 690 nm Photoimmunotherapy",
    indication: "Unresectable Locally Recurrent Head & Neck Squamous Carcinoma",
    pivotalTrialName: "RM-1929-101 (LUZERA-301 Ongoing)",
    nctId: "NCT02422979",
    phase: "Phase II",
    resultOutcome: "Positive",
    primaryEndpoint: "Objective Response Rate (ORR)",
    sampleSizeN: 30,
    effectMetricLabel: "ORR 43.3% (95% CI 25.5–62.6% · CR 13.3%)",
    effectPointEstimate: 43.3,
    effectCi95Lower: 25.5,
    effectCi95Upper: 62.6,
    standardizedEffectMagnitudePct: 28,
    standardizedEffectUncertaintyPct: 18.5,
    evidenceStrengthScore: 54,
    evidenceUncertaintyHalfWidth: 14,
    regulatorStatusSummary: "PMDA Conditional Early Approval (Sep 2020) · FDA/EMA Phase III Pending",
    uncertaintyStatement:
      "Single-arm Phase I/IIa cohort (N = 30) creates wide ±18.5% confidence bounds and lacks randomized survival control until Phase III LUZERA-301 completes.",
    pathwayTargets: ["rtkRas", "immuneTme", "apoptosis"],
    primarySource: {
      label: "Head Neck 2021 (PMID 34176759)",
      url: "https://pubmed.ncbi.nlm.nih.gov/34176759/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT02422979)",
      url: "https://clinicaltrials.gov/study/NCT02422979",
    },
  },
  {
    id: "atezolizumab-impassion131",
    drugName: "Atezolizumab + Paclitaxel",
    mechanismClass: "Anti-PD-L1 IgG1 mAb + Taxane Chemotherapy",
    indication: "PD-L1+ Metastatic Triple-Negative Breast Cancer",
    pivotalTrialName: "IMpassion131 (Confirmatory)",
    nctId: "NCT03125902",
    phase: "Phase III",
    resultOutcome: "Negative",
    primaryEndpoint: "Progression-Free Survival (PFS)",
    sampleSizeN: 651,
    effectMetricLabel: "PFS HR 0.82 (95% CI 0.60–1.12, P = 0.20) · OS HR 1.11 (0.76–1.64)",
    effectPointEstimate: 0.82,
    effectCi95Lower: 0.60,
    effectCi95Upper: 1.12,
    standardizedEffectMagnitudePct: 8,
    standardizedEffectUncertaintyPct: 21,
    evidenceStrengthScore: 38,
    evidenceUncertaintyHalfWidth: 11,
    regulatorStatusSummary: "US FDA Indication Voluntarily Withdrawn (Aug 2021) · Retained w/ Nab-Pac in EU/JP",
    uncertaintyStatement:
      "Failed confirmatory PFS and trended adversely on OS (HR 1.11); discordant with IMpassion130 (Nab-Paclitaxel), potentially confounded by steroid premedication.",
    pathwayTargets: ["immuneTme", "ddrCellCycle"],
    primarySource: {
      label: "Ann Oncol 2021 (PMID 34375741)",
      url: "https://pubmed.ncbi.nlm.nih.gov/34375741/",
    },
    confirmatorySecondSource: {
      label: "ClinicalTrials.gov (NCT03125902)",
      url: "https://clinicaltrials.gov/study/NCT03125902",
    },
  },
  {
    id: "belantamab-dreamm3",
    drugName: "Belantamab Mafodotin Monotherapy",
    mechanismClass: "BCMA Non-Cleavable MMAF ADC",
    indication: "Relapsed or Refractory Multiple Myeloma (≥3 Prior Lines)",
    pivotalTrialName: "DREAMM-3 (Confirmatory Monotherapy)",
    nctId: "NCT04162210",
    phase: "Phase III",
    resultOutcome: "Negative",
    primaryEndpoint: "Progression-Free Survival (PFS)",
    sampleSizeN: 325,
    effectMetricLabel: "PFS HR 1.03 (95% CI 0.72–1.47) · Corneal Keratopathy 71%",
    effectPointEstimate: 1.03,
    effectCi95Lower: 0.72,
    effectCi95Upper: 1.47,
    standardizedEffectMagnitudePct: 3,
    standardizedEffectUncertaintyPct: 22,
    evidenceStrengthScore: 34,
    evidenceUncertaintyHalfWidth: 10,
    regulatorStatusSummary: "US FDA Monotherapy Withdrawn (Nov 2022) · EMA Conditional Non-Renewal (Dec 2023)",
    uncertaintyStatement:
      "Non-proportional hazards (early progression in monotherapy vs pomalidomide-dex); later combination trials (DREAMM-7/8) showed positive triplet PFS/OS, highlighting monotherapy vs triplet divergence.",
    pathwayTargets: ["ddrCellCycle", "apoptosis"],
    primarySource: {
      label: "Lancet Haematol 2023 (PMID 37816112)",
      url: "https://pubmed.ncbi.nlm.nih.gov/37816112/",
    },
    confirmatorySecondSource: {
      label: "EMA Blenrep EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/blenrep",
    },
  },
];

export const REGULATORY_TIMELINE_EVENTS: RegulatoryTimelineMilestone[] = [
  {
    id: "tl-2010-mylotarg",
    date: "2010-06-21",
    yearNumeric: 2010.5,
    drugName: "Gemtuzumab Ozogamicin",
    indication: "CD33+ Acute Myeloid Leukemia (6 mg/m² Regimen)",
    agency: "FDA",
    actionType: "Indication Withdrawal / Non-Renewal",
    metricSnapshot: "SWOG S0106 OS HR 1.19 · Fatal Toxicity 5.5% vs 1.4%",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/23435411/",
    uncertaintyNote:
      "Retained by JSH in Japan; fractionated 3 mg/m² D1,4,7 schedule later re-approved in 2017 after ALFA-0701.",
    primarySource: {
      label: "Blood 2013 SWOG S0106 (PMID 23435411)",
      url: "https://pubmed.ncbi.nlm.nih.gov/23435411/",
    },
    secondSource: {
      label: "ClinicalTrials.gov (NCT00085709)",
      url: "https://clinicaltrials.gov/study/NCT00085709",
    },
  },
  {
    id: "tl-2011-bevacizumab-mbc",
    date: "2011-11-18",
    yearNumeric: 2011.9,
    drugName: "Bevacizumab",
    indication: "HER2-Negative Metastatic Breast Cancer",
    agency: "FDA",
    actionType: "Indication Withdrawal / Non-Renewal",
    metricSnapshot: "AVADO / RIBBON-1 ΔPFS 0.9–2.9 mo · Null OS Benefit",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/20439641/",
    uncertaintyNote:
      "Revoked in US due to lack of OS benefit and Grade 3–5 vascular toxicity; retained in EMA EPAR and JBCS Japan guidelines.",
    primarySource: {
      label: "J Clin Oncol 2010 AVADO (PMID 20439641)",
      url: "https://pubmed.ncbi.nlm.nih.gov/20439641/",
    },
    secondSource: {
      label: "EMA Avastin EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/avastin",
    },
  },
  {
    id: "tl-2021-atezo-tnbc",
    date: "2021-08-27",
    yearNumeric: 2021.6,
    drugName: "Atezolizumab",
    indication: "PD-L1+ Metastatic TNBC",
    agency: "FDA",
    actionType: "Indication Withdrawal / Non-Renewal",
    metricSnapshot: "IMpassion131 PFS HR 0.82 (95% CI 0.60–1.12) · OS HR 1.11",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/34375741/",
    uncertaintyNote:
      "Voluntary US withdrawal after solvent-paclitaxel confirmatory failure; EMA and JBCS retained Nab-Paclitaxel combination.",
    primarySource: {
      label: "Ann Oncol 2021 (PMID 34375741)",
      url: "https://pubmed.ncbi.nlm.nih.gov/34375741/",
    },
    secondSource: {
      label: "ClinicalTrials.gov (NCT03125902)",
      url: "https://clinicaltrials.gov/study/NCT03125902",
    },
  },
  {
    id: "tl-2022-tdxd-her2low",
    date: "2022-08-05",
    yearNumeric: 2022.6,
    drugName: "Trastuzumab Deruxtecan",
    indication: "HER2-Low Metastatic Breast Cancer",
    agency: "FDA & EMA",
    actionType: "Traditional / Confirmatory Approval",
    metricSnapshot: "DESTINY-Breast04 OS HR 0.64 (95% CI 0.49–0.84)",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/35665782/",
    uncertaintyNote:
      "Established HER2-low bystander targeting; requires active monitoring for 12.1% ILD/pneumonitis incidence.",
    primarySource: {
      label: "NEJM 2022 (PMID 35665782)",
      url: "https://pubmed.ncbi.nlm.nih.gov/35665782/",
    },
    secondSource: {
      label: "EMA Enhertu EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/enhertu",
    },
  },
  {
    id: "tl-2022-belantamab-wd",
    date: "2022-11-22",
    yearNumeric: 2022.9,
    drugName: "Belantamab Mafodotin",
    indication: "Relapsed/Refractory Multiple Myeloma Monotherapy",
    agency: "FDA & EMA",
    actionType: "Indication Withdrawal / Non-Renewal",
    metricSnapshot: "DREAMM-3 PFS HR 1.03 (95% CI 0.72–1.47)",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/37816112/",
    uncertaintyNote:
      "FDA withdrawal Nov 2022 and EMA conditional non-renewal Dec 2023 following failed single-agent superiority.",
    primarySource: {
      label: "Lancet Haematol 2023 (PMID 37816112)",
      url: "https://pubmed.ncbi.nlm.nih.gov/37816112/",
    },
    secondSource: {
      label: "EMA Blenrep EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/blenrep",
    },
  },
  {
    id: "tl-2023-sotorasib-odac",
    date: "2023-10-05",
    yearNumeric: 2023.75,
    drugName: "Sotorasib",
    indication: "KRAS G12C-Mutated NSCLC (CodeBreaK 200 Review)",
    agency: "FDA",
    actionType: "Advisory / Confirmatory Failure",
    metricSnapshot: "ODAC 10–2 Vote: ΔPFS 1.1 mo · OS HR 1.01 (0.77–1.33)",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/36764316/",
    uncertaintyNote:
      "FDA rejected sNDA for full conversion due to informative censoring bias; required new confirmatory study by 2028.",
    primarySource: {
      label: "Lancet 2023 (PMID 36764316)",
      url: "https://pubmed.ncbi.nlm.nih.gov/36764316/",
    },
    secondSource: {
      label: "ClinicalTrials.gov (NCT04303780)",
      url: "https://clinicaltrials.gov/study/NCT04303780",
    },
  },
  {
    id: "tl-2023-ev-pembro",
    date: "2023-12-15",
    yearNumeric: 2023.95,
    drugName: "Enfortumab Vedotin + Pembrolizumab",
    indication: "First-Line Locally Advanced / Metastatic Urothelial Cancer",
    agency: "FDA & EMA",
    actionType: "Traditional / Confirmatory Approval",
    metricSnapshot: "EV-302 OS HR 0.47 (95% CI 0.38–0.58 · mOS 31.5 mo)",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/38446675/",
    uncertaintyNote:
      "Converted accelerated cohort into full first-line approval across FDA (Dec 2023) and EMA (Aug 2024).",
    primarySource: {
      label: "NEJM 2024 (PMID 38446675)",
      url: "https://pubmed.ncbi.nlm.nih.gov/38446675/",
    },
    secondSource: {
      label: "EMA Padcev EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/padcev",
    },
  },
  {
    id: "tl-2024-mirv-conversion",
    date: "2024-03-22",
    yearNumeric: 2024.25,
    drugName: "Mirvetuximab Soravtansine",
    indication: "FRα-Positive Platinum-Resistant Ovarian Cancer",
    agency: "FDA & EMA",
    actionType: "Traditional / Confirmatory Approval",
    metricSnapshot: "MIRASOL OS HR 0.67 (95% CI 0.50–0.89 · P = 0.0046)",
    metricSourceUrl: "https://pubmed.ncbi.nlm.nih.gov/38060803/",
    uncertaintyNote:
      "Converted SORAYA single-arm ORR accelerated approval into full OS-verified approval; EMA approved Nov 2024.",
    primarySource: {
      label: "NEJM 2023 (PMID 38060803)",
      url: "https://pubmed.ncbi.nlm.nih.gov/38060803/",
    },
    secondSource: {
      label: "EMA Elahere EPAR",
      url: "https://www.ema.europa.eu/en/medicines/human/EPAR/elahere",
    },
  },
];

export const CURATED_DAILY_FINDINGS: DailyEvidenceFeedItem[] = [
  {
    id: "feed-mirv-ema",
    recordedDate: "2024-11-18",
    drug: "Mirvetuximab Soravtansine (Elahere)",
    eventType: "FDA / EMA Approval",
    phase: "Phase III (MIRASOL)",
    endpointLabel: "Overall Survival & PFS",
    resultSummary:
      "European Commission granted EU marketing authorization following FDA March 2024 traditional conversion: OS HR 0.67 (95% CI 0.50–0.89) and PFS HR 0.65 in FRα-high ovarian cancer.",
    uncertaintyNote:
      "Requires validated VENTANA FOLR1 IHC ≥75% PS2+ diagnostic staining; 41–56% ocular adverse event incidence.",
    primarySourceLabel: "EMA Elahere EPAR",
    primarySourceUrl: "https://www.ema.europa.eu/en/medicines/human/EPAR/elahere",
    secondarySourceLabel: "NEJM MIRASOL (PMID 38060803)",
    secondarySourceUrl: "https://pubmed.ncbi.nlm.nih.gov/38060803/",
    dualConfirmed: true,
  },
  {
    id: "feed-datodxd-os",
    recordedDate: "2024-09-23",
    drug: "Datopotamab Deruxtecan (Dato-DXd)",
    eventType: "Phase III Trial Readout",
    phase: "Phase III (TROPION-Breast01)",
    endpointLabel: "Dual Primary PFS & Overall Survival",
    resultSummary:
      "Met primary PFS endpoint (HR 0.63; 95% CI 0.52–0.76; mPFS 6.9 vs 4.9 mo), but final Overall Survival co-primary analysis did not reach statistical significance (HR 1.01; 95% CI 0.83–1.22).",
    uncertaintyNote:
      "Subsequent T-DXd / Sacituzumab Govitecan crossover in 24% of control patients versus 12% of experimental arm likely attenuated OS separation.",
    primarySourceLabel: "J Clin Oncol (PMID 39288389)",
    primarySourceUrl: "https://pubmed.ncbi.nlm.nih.gov/39288389/",
    secondarySourceLabel: "ClinicalTrials.gov (NCT05104866)",
    secondarySourceUrl: "https://clinicaltrials.gov/study/NCT05104866",
    dualConfirmed: true,
  },
  {
    id: "feed-tivdak-full",
    recordedDate: "2024-04-29",
    drug: "Tisotumab Vedotin (Tivdak)",
    eventType: "FDA / EMA Approval",
    phase: "Phase III (innovaTV 301)",
    endpointLabel: "Overall Survival (OS)",
    resultSummary:
      "FDA converted accelerated approval to traditional approval for recurrent/metastatic cervical cancer based on 30% reduction in risk of death (OS HR 0.70; 95% CI 0.54–0.89; P = 0.004).",
    uncertaintyNote:
      "Median OS improvement is 2.0 months (11.5 vs 9.5 mo); mandatory ophthalmic prophylaxis required due to corneal & conjunctival toxicity.",
    primarySourceLabel: "NEJM innovaTV 301 (PMID 38963844)",
    primarySourceUrl: "https://pubmed.ncbi.nlm.nih.gov/38963844/",
    secondarySourceLabel: "ClinicalTrials.gov (NCT04697628)",
    secondarySourceUrl: "https://clinicaltrials.gov/study/NCT04697628",
    dualConfirmed: true,
  },
  {
    id: "feed-blenrep-withdrawal",
    recordedDate: "2023-12-19",
    drug: "Belantamab Mafodotin Monotherapy (Blenrep)",
    eventType: "Indication Withdrawal",
    phase: "Phase III (DREAMM-3)",
    endpointLabel: "Progression-Free Survival (PFS)",
    resultSummary:
      "European Commission confirmed non-renewal of conditional marketing authorization (following US FDA Nov 2022 withdrawal) after monotherapy failed superiority vs pomalidomide-dexamethasone (PFS HR 1.03).",
    uncertaintyNote:
      "Subsequent combination trials (DREAMM-7/DREAMM-8) reported positive PFS/OS HRs in 2024, illustrating regimen-dependent efficacy shifts.",
    primarySourceLabel: "EMA Blenrep EPAR",
    primarySourceUrl: "https://www.ema.europa.eu/en/medicines/human/EPAR/blenrep",
    secondarySourceLabel: "Lancet Haematol (PMID 37816112)",
    secondarySourceUrl: "https://pubmed.ncbi.nlm.nih.gov/37816112/",
    dualConfirmed: true,
  },
];

export const DISCIPLINARY_DEBATE_CASES: MultiDisciplineDebateCase[] = [
  {
    evidenceId: "tdxd-destiny-breast04",
    topicTitle:
      "Bystander Topo-I ADCs in Antigen-Low Solid Tumors (T-DXd DESTINY-Breast04 & Dato-DXd TROPION-Breast01)",
    consensusPoints: [
      "Cleavable GGFG tetrapeptide linkers releasing uncharged lipophilic DXd overcome spatial antigen heterogeneity that defeated non-cleavable T-DM1 in low/heterogeneous tumors.",
      "Randomized Overall Survival in DESTINY-Breast04 (HR 0.64; 95% CI 0.49–0.84) provides high-tier empirical validation, whereas PFS-only gains without OS confirmation (TROPION-Breast01 OS HR 1.01) carry lower evidentiary weight.",
      "Drug-related interstitial lung disease (12.1% incidence, 0.8% fatal) represents a genuine biological boundary requiring radiographic monitoring.",
    ],
    disagreementPoints: [
      "Whether IHC 1+ / 2+ ISH-negative defines a true biological threshold or an artifact of chromogenic IHC sensitivity (Clinical Oncology vs. Pharmacology).",
      "Whether continuous maximum-tolerated Q3W exposure accelerates Topo-I target mutation / efflux persistence compared with response-guided de-escalation (Clinical Oncology vs. Evolutionary Biology).",
      "Whether PFS should remain an acceptable co-primary registration endpoint in HR+/HER2- disease when post-progression ADC crossover masks OS (Clinical Oncology vs. Biostatistics).",
    ],
    uncertaintySummary:
      "Key unresolved uncertainties include poor inter-laboratory κ-agreement between HER2 IHC 0 and IHC 1+, cross-resistance when sequencing two Topo-I ADCs (T-DXd followed by Sacituzumab Govitecan or Dato-DXd), and alveolar macrophage FcγR-driven ILD pathogenesis.",
    reviewers: [
      {
        discipline: "Clinical Oncology",
        positionHeadline:
          "6.4-month median OS gain in DESTINY-Breast04 redefined clinical taxonomy for ~50% of metastatic breast cancers.",
        detailedCritique:
          "Across 557 randomized patients, T-DXd reduced mortality by 36% (HR 0.64) and nearly doubled mPFS (9.9 vs 5.1 mo) over physician's choice chemotherapy, establishing clear clinical superiority.",
        challengedDiscipline: "Evolutionary Biology",
        namedAssumptionChallenged:
          "Challenges the assumption that treatment holidays or adaptive dose-pausing are safe in rapidly proliferating visceral metastases where loss of disease control causes irreversible clinical deterioration.",
        supportingCitation: {
          label: "NEJM 2022 (PMID 35665782)",
          url: "https://pubmed.ncbi.nlm.nih.gov/35665782/",
        },
      },
      {
        discipline: "Pharmacology",
        positionHeadline:
          "DAR 8 stoichiometry + <1% tumor localization means alveolar macrophage catabolism drives ILD independent of tumor HER2.",
        detailedCritique:
          "Steady-state free plasma DXd remains low (~0.02 μmol/L, >600× below CYP IC50), proving plasma stability; however, Fc-mediated uptake of intact DAR 8 IgG1 by pulmonary macrophages concentrates DXd in lung parenchyma.",
        challengedDiscipline: "Clinical Oncology",
        namedAssumptionChallenged:
          "Challenges the assumption that 'HER2-low' IHC 1+ is a discrete pharmacological receptor threshold—quantitative mass spectrometry shows continuous ultralow ERBB2 expression even in IHC 0 responders.",
        supportingCitation: {
          label: "Clin Pharmacokinet PopPK (PMID 34716561)",
          url: "https://pubmed.ncbi.nlm.nih.gov/34716561/",
        },
      },
      {
        discipline: "Evolutionary Biology",
        positionHeadline:
          "Continuous high-DAR Topo-I selection sweeps sensitive clones and selects for TOP1 point mutations and ABCG2 efflux.",
        detailedCritique:
          "Sequential real-world studies show markedly attenuated PFS when a second Topo-I ADC (Sacituzumab Govitecan) follows T-DXd, indicating shared payload evolutionary cross-resistance rather than simple antigen loss.",
        challengedDiscipline: "Pharmacology",
        namedAssumptionChallenged:
          "Challenges the assumption that maximizing initial intracellular payload Cmax via uninterrupted MTD dosing maximizes long-term survival, ignoring competitive release of pre-existing TOP1/ABCG2-resistant subclones.",
        supportingCitation: {
          label: "Ann Oncol ADC Resistance (PMID 37774857)",
          url: "https://pubmed.ncbi.nlm.nih.gov/37774857/",
        },
      },
      {
        discipline: "Immunology",
        positionHeadline:
          "DXd topoisomerase-I DNA damage triggers dendritic MHC-I upregulation and cGAS-STING immunogenic priming.",
        detailedCritique:
          "Preclinical and BEGONIA Phase Ib/II (Dato-DXd + Durvalumab, 79% ORR) evidence demonstrates that DXd induces immunogenic cell death without depleting intratumoral CD8+ T cells.",
        challengedDiscipline: "Biostatistics",
        namedAssumptionChallenged:
          "Challenges the proportional-hazards assumption in standard Cox regression for ADC + checkpoint combinations, where delayed clonotypic T-cell memory produces late Kaplan-Meier tail plateaus.",
        supportingCitation: {
          label: "Cancer Res DXd ICD (PMID 31551365)",
          url: "https://pubmed.ncbi.nlm.nih.gov/31551365/",
        },
      },
      {
        discipline: "Biostatistics",
        positionHeadline:
          "TROPION-Breast01 (PFS HR 0.63 vs OS HR 1.01) proves PFS surrogacy cannot substitute for mature Overall Survival.",
        detailedCritique:
          "In open-label ADC trials, informative censoring and unblinded toxicity cues can inflate modest 1–2 month PFS gains while failing to improve Overall Survival or global Quality of Life.",
        challengedDiscipline: "Clinical Oncology",
        namedAssumptionChallenged:
          "Challenges the assumption that radiographic RECIST PFS improvement reliably predicts patient survival or net clinical benefit when post-progression crossover and cumulative Grade ≥3 toxicity occur.",
        supportingCitation: {
          label: "J Clin Oncol TROPION-B01 (PMID 39288389)",
          url: "https://pubmed.ncbi.nlm.nih.gov/39288389/",
        },
      },
    ],
  },
  {
    evidenceId: "sotorasib-codebreak200",
    topicTitle:
      "Surrogate PFS Fragility & Censoring Bias in Targeted Kinase Trials (Sotorasib CodeBreaK 200 & Accelerated Withdrawals)",
    consensusPoints: [
      "Covalent KRAS G12C GDP-pocket locking achieved a historic structural biology milestone for a previously undruggable GTPase.",
      "CodeBreaK 200 demonstrated zero Overall Survival difference versus docetaxel (OS HR 1.01; 95% CI 0.77–1.33) and only a 5-week median PFS delta (5.6 vs 4.5 mo).",
      "Asymmetric early withdrawal in open-label control arms introduces severe informative censoring risk.",
    ],
    disagreementPoints: [
      "Whether oral tolerability and CNS penetration justify retaining conditional access despite null OS (Clinical Oncology vs. Biostatistics).",
      "Whether adaptive SHP2/RTK feedback reactivation occurs too rapidly for single-agent G12C blockade to ever alter OS (Pharmacology vs. Evolutionary Biology).",
    ],
    uncertaintySummary:
      "FDA ODAC voted 10–2 (Oct 2023) that CodeBreaK 200 PFS could not be reliably interpreted because 23 patients randomized to docetaxel withdrew consent before receiving therapy versus 2 in the sotorasib arm.",
    reviewers: [
      {
        discipline: "Biostatistics",
        positionHeadline:
          "Differential post-randomization dropout invalidates a 1.1-month mPFS difference measured on 6-week scan intervals.",
        detailedCritique:
          "When patients disappointed with open-label docetaxel assignment drop out early, non-random censoring biases BICR PFS in favor of the experimental pill; OS HR 1.01 confirms zero survival benefit.",
        challengedDiscipline: "Clinical Oncology",
        namedAssumptionChallenged:
          "Challenges the assumption that censoring at consent withdrawal is non-informative ('missing completely at random') in unblinded oncology trials.",
        supportingCitation: {
          label: "Lancet CodeBreaK 200 (PMID 36764316)",
          url: "https://pubmed.ncbi.nlm.nih.gov/36764316/",
        },
      },
      {
        discipline: "Clinical Oncology",
        positionHeadline:
          "Oral outpatient profile and lower alopecia/febrile neutropenia offer symptomatic trade-offs vs IV docetaxel.",
        detailedCritique:
          "Confirmed ORR was doubled (28.1% vs 13.2%) with faster symptom stabilization, though 33% Grade ≥3 hepatotoxicity—especially post-anti-PD-1 immunotherapy—complicates real-world sequencing.",
        challengedDiscipline: "Biostatistics",
        namedAssumptionChallenged:
          "Challenges the assumption that ITT OS HR 1.01 reflects intrinsic drug inactivity when 34% of control-arm patients crossed over to KRAS G12C inhibitors.",
        supportingCitation: {
          label: "Lancet 2023 (PMID 36764316)",
          url: "https://pubmed.ncbi.nlm.nih.gov/36764316/",
        },
      },
      {
        discipline: "Pharmacology",
        positionHeadline:
          "GDP-state-only covalent trapping leaves active GTP-bound KRAS and wild-type NRAS/HRAS feedback uninhibited.",
        detailedCritique:
          "Sotorasib exhibits nonlinear saturable absorption above 360–960 mg (dose-comparison PMR showed 240 mg had nearly identical ORR to 960 mg with lower GI/hepatic toxicity) and strong CYP3A4 induction liability.",
        challengedDiscipline: "Clinical Oncology",
        namedAssumptionChallenged:
          "Challenges the legacy cytotoxic assumption that maximum tolerated dose (960 mg) yields superior target occupancy over lower biologically optimal exposure (240 mg).",
        supportingCitation: {
          label: "J Thorac Oncol Dose Comparison (PMID 37977389)",
          url: "https://pubmed.ncbi.nlm.nih.gov/37977389/",
        },
      },
      {
        discipline: "Evolutionary Biology",
        positionHeadline:
          "Polyclonal secondary mutations (KRAS Y96D, G12D/V, MET amplification) emerge within 4–6 months under monotherapy.",
        detailedCritique:
          "Circulating tumor DNA profiling reveals convergent polyclonal MAPK reactivation across >60% of progressing patients, proving monotherapy selection cannot contain high-TMB NSCLC diversity.",
        challengedDiscipline: "Pharmacology",
        namedAssumptionChallenged:
          "Challenges the assumption that higher irreversible covalent kon/inactivation kinetics on G12C alone can prevent escape when upstream EGFR/SHP2 bypasses G12C entirely.",
        supportingCitation: {
          label: "NEJM KRAS Resistance (PMID 34161704)",
          url: "https://pubmed.ncbi.nlm.nih.gov/34161704/",
        },
      },
      {
        discipline: "Immunology",
        positionHeadline:
          "Prior or concurrent PD-1 blockade sensitizes hepatocytes to severe immune-mediated sotorasib hepatitis.",
        detailedCritique:
          "While KRAS G12C inhibition restores MHC-I and CXCL9/10 T-cell chemokines in murine models, clinical combination or <90-day sequencing after checkpoint blockade triggered >30–50% Grade ≥3 transaminitis.",
        challengedDiscipline: "Evolutionary Biology",
        namedAssumptionChallenged:
          "Challenges the assumption that upfront simultaneous MAPK + PD-1 combination is clinically feasible without accounting for off-tumor hepatic immune priming.",
        supportingCitation: {
          label: "J Thorac Oncol CodeBreaK 100/101 (PMID 36349464)",
          url: "https://pubmed.ncbi.nlm.nih.gov/36349464/",
        },
      },
    ],
  },
  {
    evidenceId: "ev-pembro-ev302",
    topicTitle:
      "ADC + Checkpoint Immunotherapy Synergy Replacing Platinum Chemotherapy (EV-302 Enfortumab Vedotin + Pembrolizumab)",
    consensusPoints: [
      "Doubling median Overall Survival from 16.1 to 31.5 months (HR 0.47; 95% CI 0.38–0.58; N = 886) represents the strongest empirical survival shift in modern urothelial oncology.",
      "MMAE-induced endoplasmic reticulum stress and immunogenic cell death synergize mechanistically with PD-1 checkpoint blockade.",
      "Cumulative peripheral sensory neuropathy (50% all-grade) requires proactive dose-interruption criteria.",
    ],
    disagreementPoints: [
      "How much of the OS HR 0.47 was magnified by sub-optimal maintenance avelumab uptake (30.4%) in the platinum control arm (Biostatistics vs. Clinical Oncology).",
      "Whether indefinite continuation until progression is necessary in the 29.1% of patients achieving Complete Response (Evolutionary Biology vs. Clinical Oncology).",
    ],
    uncertaintySummary:
      "Uncertainty persists around optimal duration post-CR, diabetic ketoacidosis / severe cutaneous adverse reaction (SJS/TEN) predictors, and performance against a 100% maintenance-checkpoint control cohort.",
    reviewers: [
      {
        discipline: "Clinical Oncology",
        positionHeadline:
          "29.1% Complete Response rate and 31.5-month mOS displaced 40 years of first-line cisplatin/gemcitabine.",
        detailedCritique:
          "Consistent survival benefit across cisplatin-eligible and ineligible strata, liver metastases, and PD-L1 CPS subgroups establishes an unambiguous first-line standard.",
        challengedDiscipline: "Biostatistics",
        namedAssumptionChallenged:
          "Challenges the critique that control-arm maintenance under-represents real-world practice, noting 32% of control patients received maintenance or second-line PD-1/L1 therapy.",
        supportingCitation: {
          label: "NEJM EV-302 (PMID 38446675)",
          url: "https://pubmed.ncbi.nlm.nih.gov/38446675/",
        },
      },
      {
        discipline: "Immunology",
        positionHeadline:
          "Auristatin microtubule disruption induces calreticulin exposure, ATP/HMGB1 release, and dendritic cross-priming.",
        detailedCritique:
          "Unlike lymphodepleting platinum doublets, targeted Nectin-4 delivery of MMAE preserves systemic lymphoid architecture while converting immunologically cold urothelial beds into T-cell-inflamed lesions.",
        challengedDiscipline: "Pharmacology",
        namedAssumptionChallenged:
          "Challenges purely pharmacokinetic exposure-response models that ignore host TCR repertoire expansion as the primary driver of the 29.1% durable CR tail.",
        supportingCitation: {
          label: "NEJM 2024 (PMID 38446675)",
          url: "https://pubmed.ncbi.nlm.nih.gov/38446675/",
        },
      },
      {
        discipline: "Pharmacology",
        positionHeadline:
          "Skin keratinocytes co-express Nectin-4, creating an on-target/off-tumor cutaneous toxicity ceiling.",
        detailedCritique:
          "Epidermal Nectin-4 binding plus CYP3A4-cleared unconjugated MMAE (apparent Vd 79.8–125 L; mandatory 100 kg dose cap) explains synergistic maculopapular/bullous skin toxicity when paired with PD-1 blockade.",
        challengedDiscipline: "Immunology",
        namedAssumptionChallenged:
          "Challenges attributing severe cutaneous rash solely to immune-related adverse events (irAEs), demonstrating direct Nectin-4 epidermal payload delivery.",
        supportingCitation: {
          label: "J Invest Dermatol Nectin-4 (PMID 34627796)",
          url: "https://pubmed.ncbi.nlm.nih.gov/34627796/",
        },
      },
      {
        discipline: "Biostatistics",
        positionHeadline:
          "Control-arm avelumab maintenance (30.4%) may mildly widen HR, though sensitivity bounds remain highly robust.",
        detailedCritique:
          "Even under conservative counterfactual modeling assuming higher JAVELIN Bladder 100 maintenance uptake in non-progressing control patients, the upper 95% CI (0.58) remains decisively <1.0.",
        challengedDiscipline: "Clinical Oncology",
        namedAssumptionChallenged:
          "Challenges unadjusted cross-trial median OS comparisons when post-platinum maintenance access varies geographically across trial sites.",
        supportingCitation: {
          label: "ClinicalTrials.gov (NCT04223856)",
          url: "https://clinicaltrials.gov/study/NCT04223856",
        },
      },
      {
        discipline: "Evolutionary Biology",
        positionHeadline:
          "NECTIN4 copy-number loss and mesenchymal plasticity drive late secondary progression.",
        detailedCritique:
          "Metastatic biopsies at progression show down-modulation of membranous Nectin-4 compared with matched primaries, indicating Darwinian selection for Nectin-4-low/mesenchymal phenotypes.",
        challengedDiscipline: "Clinical Oncology",
        namedAssumptionChallenged:
          "Challenges assuming archival primary bladder tissue reflects metastatic Nectin-4 expression across later lines of progression.",
        supportingCitation: {
          label: "Clin Cancer Res NECTIN4 (PMID 36219496)",
          url: "https://pubmed.ncbi.nlm.nih.gov/36219496/",
        },
      },
    ],
  },
];

export const CROSS_DISCIPLINE_CONCEPTS: CrossDisciplineConcept[] = [
  {
    id: "xd-ecology-competitive-release",
    fieldOrigin: "Ecology",
    conceptTitle: "Lotka-Volterra Niche Competition & Competitive Release in Adaptive Therapy",
    maturityLabel: "Emerging",
    oncologyApplication:
      "Applies pest-management ecology to intratumoral subpopulations: drug-sensitive cancer cells carry higher proliferative fitness in untreated niches due to the metabolic ATP cost of resistance pumps/bypass pathways. Preserving a residual sensitive population competitively suppresses drug-resistant clones.",
    challengedOrthodoxAssumption:
      "Challenges Norton-Simon Maximum Tolerated Dose (MTD) continuous eradication when pre-existing resistant subclones are present in incurable metastatic disease.",
    quantitativeMetricText:
      "Pilot mCRPC Adaptive Abiraterone Trial (NCT02415621, N = 11–16): median radiographic TTP 33.5 vs 14.3 mo historical cohort using 46% cumulative drug dose.",
    quantitativeSource: {
      label: "Nat Commun 2017 Gatenby Pilot (PMID 29180468)",
      url: "https://pubmed.ncbi.nlm.nih.gov/29180468/",
    },
    confirmatorySource: {
      label: "ClinicalTrials.gov (NCT02415621)",
      url: "https://clinicaltrials.gov/study/NCT02415621",
    },
    uncertaintyCaveat:
      "Non-randomized small Phase Ib pilot vs contemporaneous control; large randomized Phase II/III trials (e.g., ANZadapt NCT05393791) are still accruing to confirm OS safety.",
  },
  {
    id: "xd-gametheory-stackelberg",
    fieldOrigin: "Game Theory",
    conceptTitle: "Stackelberg Evolutionary Leader-Follower Games & Double-Bind Traps",
    maturityLabel: "Emerging",
    oncologyApplication:
      "Models oncology regimens as asymmetric Stackelberg games where the clinician/protocol acts as a rational 'Leader' anticipating Darwinian 'Follower' tumor adaptation (Nash equilibrium), versus standard fixed schedules where repeated identical moves allow tumor evolutionary counter-optimization.",
    challengedOrthodoxAssumption:
      "Challenges fixed-cycle treatment-until-RECIST-progression protocols, which only switch regimens after resistant clones have expanded by orders of magnitude.",
    quantitativeMetricText:
      "Published evolutionary game-theoretic framework quantifying collateral sensitivity & predator-prey sucker's gambit dynamics across metastatic resistance trajectories.",
    quantitativeSource: {
      label: "JAMA Oncol Stackelberg Review (PMID 30088196)",
      url: "https://pubmed.ncbi.nlm.nih.gov/30088196/",
    },
    confirmatorySource: {
      label: "Cancer Res Evolutionary Therapy (PMID 19483195)",
      url: "https://pubmed.ncbi.nlm.nih.gov/19483195/",
    },
    uncertaintyCaveat:
      "Requires reproducible collateral-sensitivity trade-offs in human tumors, which frequently vary across patients due to polyclonal spatial heterogeneity.",
  },
  {
    id: "xd-control-closed-loop",
    fieldOrigin: "Control Theory",
    conceptTitle: "Closed-Loop Feedback Stabilization & Kalman State Estimation on Serial ctDNA",
    maturityLabel: "Speculative",
    oncologyApplication:
      "Treats tumor subclonal dynamics as a partially observable nonlinear dynamical system. Uses serial liquid-biopsy ctDNA variant allele fractions (VAF) as noisy state sensors to compute receding-horizon model-predictive control bounds before macroscopic radiographic relapse.",
    challengedOrthodoxAssumption:
      "Challenges open-loop 8–12 week CT imaging intervals that introduce long sensor-delay phase lag relative to exponential subclonal doubling times.",
    quantitativeMetricText:
      "Published optimal control & observability bounds on subclonal state estimation from longitudinal plasma ctDNA & PSA trajectories.",
    quantitativeSource: {
      label: "Cancer Res Control Theory Oncology (PMID 35418569)",
      url: "https://pubmed.ncbi.nlm.nih.gov/35418569/",
    },
    confirmatorySource: {
      label: "NPJ Syst Biol Appl MPC Oncology (PMID 34645831)",
      url: "https://pubmed.ncbi.nlm.nih.gov/34645831/",
    },
    uncertaintyCaveat:
      "Highly speculative for clinical implementation: non-shedding CNS/visceral metastases, clonal hematopoiesis of indeterminate potential (CHIP) noise, and assay turnaround latency limit real-time observability.",
  },
  {
    id: "xd-ecology-goldie-coldman",
    fieldOrigin: "Statistical Physics",
    conceptTitle: "Luria-Delbrück Branching Processes & Goldie-Coldman Mutation Thresholds",
    maturityLabel: "Established",
    oncologyApplication:
      "Derives the analytical probability P_0 = exp(-μ·N) of zero resistant mutants existing in a tumor of size N cells with somatic point-mutation rate μ (~10⁻⁷–10⁻⁵ per division), explaining mathematically why non-cross-resistant multi-pathway combinations succeed in adjuvant minimal residual disease.",
    challengedOrthodoxAssumption:
      "Replaced early empirical trial-and-error single-agent sequential chemotherapy with orthogonal multi-agent combination principles.",
    quantitativeMetricText:
      "Foundational stochastic branching formulation predicting abrupt transition from high curability to near-certain single-agent resistance between 10⁵ and 10⁸ tumor cells.",
    quantitativeSource: {
      label: "Cancer Treat Rep Goldie-Coldman (PMID 455317)",
      url: "https://pubmed.ncbi.nlm.nih.gov/455317/",
    },
    confirmatorySource: {
      label: "PNAS Bozic Evolutionary Dynamics (PMID 23716684)",
      url: "https://pubmed.ncbi.nlm.nih.gov/23716684/",
    },
    uncertaintyCaveat:
      "Assumes well-mixed exponential/Gompertzian branching and underestimates non-genetic epigenetic persister plasticity and spatial vascular diffusion gradients.",
  },
];
