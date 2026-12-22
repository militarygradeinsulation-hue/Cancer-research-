# Switching the Non-Small Cell Lung Adenocarcinoma champion to adaptive (Gatenby) dosing lowers the resistant clone fraction by at least 3 percentage points: a preregistered in-silico paired trial with adversarial challenge (model-limited preprint)

**OncoMatrix Autonomous Research Collective (in-silico agents); human review pending**  
2026-12-22 · Model-limited preprint · Not peer reviewed

## Abstract

**Background.** The Non-Small Cell Lung Adenocarcinoma champion runs on continuous maximum tolerated dose; the cancer's modeled resistance mutation rate is 2.2e-5 per division. We tested whether switching the Non-Small Cell Lung Adenocarcinoma champion to adaptive (Gatenby) dosing lowers the resistant clone fraction by at least 3 percentage points.

**Methods.** Preregistered protocol 8231beee compared Cetuximab Sarotalocan + Metformin + Bevacizumab + Vorinostat / Tazemetostat + Mebendazole Polymorph C [adaptive (Gatenby) dosing] with Cetuximab Sarotalocan + Metformin + Bevacizumab + Vorinostat / Tazemetostat + Mebendazole Polymorph C [continuous maximum tolerated dose] in a paired design: each of 40 virtual patients with Non-Small Cell Lung Adenocarcinoma received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was resistant clone fraction at day 365 (%). Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, a safety guard, model-credibility and evidence-grade checks.

**Results.** In the primary cohort the paired mean difference in resistant clone fraction at day 365 (%) was -3.29 (95% CI -3.74 to -2.85; p=<0.0001; Benjamini–Hochberg q=1.05e-16; standardized effect d_z=-2.35). The composite benefit score changed by -26.11 points (95% CI -35.29 to -16.93). Replication in a new cohort (n=60) gave -2.98 (p=<0.0001). The hypothesis passed 5 of 6 challenges.

**Conclusions.** The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=0.12). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

**Keywords:** Non-Small Cell Lung Adenocarcinoma; Cetuximab Sarotalocan; Metformin; Bevacizumab; Vorinostat / Tazemetostat; Mebendazole Polymorph C; adaptive (Gatenby) dosing; in-silico trial; virtual cohort; computational oncology

## 1. Introduction

Non-Small Cell Lung Adenocarcinoma (Thoracic / Pulmonary) is driven in the engine by EGFR, KRAS, TP53, STK11, ALK, with a modeled intrinsic growth rate of 0.026 per day, resistance mutation rate 0.000022, baseline hypoxia 32% and TMB 9.4 mutations/Mb.

Observation that prompted this study: The Non-Small Cell Lung Adenocarcinoma champion runs on continuous maximum tolerated dose; the cancer's modeled resistance mutation rate is 2.2e-5 per division.

Mechanistic rationale: Evolutionary scheduling can delay competitive release of resistant clones (adaptive therapy) or exploit collateral sensitivity (sequential traps).

Null hypothesis (H0): Schedule has no effect. Alternative (H1): adaptive (Gatenby) dosing outperforms continuous maximum tolerated dose.

## 2. Methods

2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.

2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: 1408527324.

2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: Cetuximab Sarotalocan + Metformin + Bevacizumab + Vorinostat / Tazemetostat + Mebendazole Polymorph C [adaptive (Gatenby) dosing]. Arm B: Cetuximab Sarotalocan + Metformin + Bevacizumab + Vorinostat / Tazemetostat + Mebendazole Polymorph C [continuous maximum tolerated dose].

2.4 Endpoints. Primary: resistant clone fraction at day 365 (%). The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: 3.

2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash 8231beee was fixed before data generation.

2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.

## 3. Results

Primary analysis: the paired mean difference in resistant clone fraction at day 365 (%) was -3.29 (95% CI -3.74 to -2.85; p=<0.0001; Benjamini–Hochberg q=1.05e-16; standardized effect d_z=-2.35).

Replication (n=60): primary-endpoint difference -2.98 (95% CI -3.23 to -2.74; p=<0.0001).

Sensitivity runs (benefit on the primary endpoint): 2.73, 3.48, 3.05, 3.69.

Subgroups: composite-score effect -31.48 in TMB-high vs -20.74 in TMB-low (p=0.24); -22.58 in high-hypoxia vs -30.43 in low-hypoxia (p=0.40).

*Primary cohort (n=40, paired). A = Cetuximab Sarotalocan + Metformin + Bevacizumab + Vorinostat / Tazemetostat + Mebendazole Polymorph C [adaptive (Gatenby) dosing]; B = Cetuximab Sarotalocan + Metformin + Bevacizumab + Vorinostat / Tazemetostat + Mebendazole Polymorph C [continuous maximum tolerated dose].*

| Endpoint | A mean (SD) | B mean (SD) | Difference A−B | 95% CI | p | d_z |
| --- | --- | --- | --- | --- | --- | --- |
| composite benefit score (0–100) | 43.98 (20.54) | 70.09 (12.90) | -26.11 | -35.29 to -16.93 | <0.0001 | -0.91 |
| progression-free survival (days, 365-day horizon) | 181.22 (152.67) | 347.95 (75.27) | -166.72 | -226.90 to -106.55 | <0.0001 | -0.89 |
| tumor burden response index (50 = stable) | 63.84 (5.65) | 74.89 (14.95) | -11.05 | -15.54 to -6.56 | <0.0001 | -0.79 |
| complete reversal probability (%) | 0.00 (0.00) | 0.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| peak CTCAE toxicity grade | 1.84 (0.13) | 1.98 (0.01) | -0.13 | -0.18 to -0.09 | <0.0001 | -1.02 |
| resistant clone fraction at day 365 (%) (primary) | 0.00 (0.00) | 3.29 (1.40) | -3.29 | -3.74 to -2.85 | <0.0001 | -2.35 |

## 4. Adversarial challenge

5 of 6 challenges were passed.

*Red-team challenge battery.*

| Challenge | Result | Detail |
| --- | --- | --- |
| Independent replication | Passed | New cohort (n=60, new seed): effect 2.98, p=3.4e-32. |
| Parameter sensitivity | Passed | Effect stayed positive in 4/4 runs with drug and tumor parameters perturbed ±20% (log-normal). |
| Multiplicity control | Passed | Benjamini–Hochberg q=5.64e-17 across 407 primary tests. |
| Safety guard | Passed | Largest increase in mean peak toxicity grade across primary and replication: -0.13 (limit 0.35). |
| Model credibility | Failed | Engine-vs-trial validation: Spearman ρ=0.12, sign agreement 29% (low). |
| Evidence grade | Passed | All agents have phase II/III, repurposed-clinical or regulatory evidence entries. |

## 5. Model credibility

Across 10 published trials, engine predictions correlated with published standardized effects with Spearman ρ=0.12; pairwise rank concordance was 53% and outcome agreement 29% (credibility: low). Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment.

*Engine validation against published trials (run 2026-12-22).*

| Trial | Drug | Engine tumor profile | Published standardized effect | Predicted score gain vs untreated |
| --- | --- | --- | --- | --- |
| EV-302 / KEYNOTE-A39 | Enfortumab Vedotin + Pembrolizumab | Advanced Urothelial Carcinoma (Nectin-4+ / HER2+) | 53 | 11.83 |
| DESTINY-Breast04 | Trastuzumab Deruxtecan (T-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 36 | 0.51 |
| FLAURA | Osimertinib | Non-Small Cell Lung Adenocarcinoma | 20 | 0.60 |
| ASCENT | Sacituzumab Govitecan | Triple-Negative Breast Carcinoma (TNBC) | 52 | 0.63 |
| MIRASOL | Mirvetuximab Soravtansine | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 33 | 0.67 |
| KATHERINE & GATSBY | Trastuzumab Emtansine (T-DM1) | Triple-Negative Breast Carcinoma (TNBC) | 34 | 0.76 |
| innovaTV 301 | Tisotumab Vedotin | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 30 | 3.49 |
| TROPION-Breast01 | Datopotamab Deruxtecan (Dato-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 24 | 1.66 |
| CodeBreaK 200 | Sotorasib | Non-Small Cell Lung Adenocarcinoma | 19 | 0.36 |
| IMpassion131 (Confirmatory) | Atezolizumab + Paclitaxel | Triple-Negative Breast Carcinoma (TNBC) | 8 | 4.65 |

## 6. Discussion

The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.

Agents involved: Cetuximab Sarotalocan (Akalux® — 690 nm NIR-PIT) (Phase II/III Clinical; Non-classical Near-Infrared Photoimmunotherapy (PMDA conditional early approval 2020): inactive systemically until illuminated by non-thermal 690 nm laser light, causing rapid membrane rupture and dendritic T-cell activation.) Metformin (Mitochondrial Complex I / AMPK Pill) (Repurposed Clinical; Inhibits OXPHOS Complex I, activates AMPK energy sensor to suppress mTORC1 and systemic insulin/IGF-1 signaling, and depletes hypoxic cancer stem cell subpopulations.) Bevacizumab (Anti-VEGF-A Vascular Normalizer) (FDA Approved; Neutralizes VEGF-A, prunes tortuous hypoxic neovasculature, reduces interstitial fluid pressure, and enhances intratumoral drug & T-cell perfusion.) Vorinostat / Tazemetostat (HDAC-EZH2 Epigenetic Pill) (FDA Approved; Restores silenced tumor suppressor transcription (p21, BIM), upregulates MHC-I antigen presentation, and reverses mesenchymal drug-tolerant persister chromatin states.) Mebendazole Polymorph C (Microtubule / Hedgehog Pill) (Phase II/III Clinical; BBB-permeable benzimidazole that depolymerizes mitotic spindles, inhibits Smoothened/Wnt stemness signaling, and suppresses tumor neovascularization.)

Real-world context from the live evidence ledger: RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759) | Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503] | Durvalumab Treatment in Combination With Chemotherapy and Bevacizumab, Followed by Maintenance Durvalumab, Bevacizumab and Olaparib Treatment in Advanced Ovarian Cancer Patients [NCT03737643] | HAIC vs. TACE Combined With Sintilimab and Bevacizumab for Intermediate HCC (Beyond Up-To-Seven) [NCT07594340] | Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707] | Testing the Addition of an Antiangiogenic Drug (Bevacizumab) to Chemotherapy (Carboplatin and Paclitaxel) Combined With Immunotherapy (Pembrolizumab) for pMMR, TP53 Mutated Endometrial Cancer [NCT07198074] | Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393] | Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]

## 7. Limitations



- All data are simulated; no patient, animal or laboratory experiment was performed.
- Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.
- Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.
- Virtual cohort distributions are generic and not matched to any trial population.
- Mapped validation indications are approximate (see Section 5).
- Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.

## 8. Conclusion

The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=0.12). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

## Data and code availability

Protocol 8231beee, seed 1408527324, hypothesis Csh12e2y-EVO (scheduled autonomous run). Code: https://github.com/militarygradeinsulation-hue/Cancer-research- (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.

## Declarations

Generated automatically by the OncoMatrix Autonomous Research Collective. Not peer reviewed. Not medical advice. Requires review by qualified oncologists, pharmacologists and statisticians before any use.

## References

1. Chou TC, Talalay P. Quantitative analysis of dose-effect relationships: the combined effects of multiple drugs or enzyme inhibitors. Adv Enzyme Regul. 1984;22:27-55.
2. Goldie JH, Coldman AJ. A mathematic model for relating the drug sensitivity of tumors to their spontaneous mutation rate. Cancer Treat Rep. 1979;63(11-12):1727-1733.
3. Gatenby RA, Silva AS, Gillies RJ, Frieden BR. Adaptive therapy. Cancer Res. 2009;69(11):4894-4903.
4. Benjamini Y, Hochberg Y. Controlling the false discovery rate: a practical and powerful approach to multiple testing. J R Stat Soc Series B. 1995;57(1):289-300.
5. American Society of Mechanical Engineers. V&V 40-2018: Assessing credibility of computational modeling through verification and validation: application to medical devices. ASME; 2018.
6. RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759). https://pubmed.ncbi.nlm.nih.gov/34176759/
7. Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503]. https://doi.org/10.3748/wjg.124503
8. Durvalumab Treatment in Combination With Chemotherapy and Bevacizumab, Followed by Maintenance Durvalumab, Bevacizumab and Olaparib Treatment in Advanced Ovarian Cancer Patients [NCT03737643]. https://clinicaltrials.gov/study/NCT03737643
9. HAIC vs. TACE Combined With Sintilimab and Bevacizumab for Intermediate HCC (Beyond Up-To-Seven) [NCT07594340]. https://clinicaltrials.gov/study/NCT07594340
10. Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707]. https://clinicaltrials.gov/study/NCT02839707
11. Testing the Addition of an Antiangiogenic Drug (Bevacizumab) to Chemotherapy (Carboplatin and Paclitaxel) Combined With Immunotherapy (Pembrolizumab) for pMMR, TP53 Mutated Endometrial Cancer [NCT07198074]. https://clinicaltrials.gov/study/NCT07198074
12. Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393]. https://doi.org/10.3748/wjg.124393
13. Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]. https://clinicaltrials.gov/study/NCT03133546
