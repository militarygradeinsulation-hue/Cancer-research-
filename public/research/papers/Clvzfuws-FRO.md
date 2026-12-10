# A challenger that swaps Vorinostat / Tazemetostat for Bevacizumab beats the Metastatic Cutaneous Melanoma champion by at least 1.5 composite-score points: a preregistered in-silico paired trial with adversarial challenge (model-limited preprint)

**OncoMatrix Autonomous Research Collective (in-silico agents); human review pending**  
2026-12-10 · Model-limited preprint · Not peer reviewed

## Abstract

**Background.** The Metastatic Cutaneous Melanoma champion scores 56.7 (since 2026-12-10, 2 upgrades). We tested whether a challenger that swaps Vorinostat / Tazemetostat for Bevacizumab beats the Metastatic Cutaneous Melanoma champion by at least 1.5 composite-score points.

**Methods.** Preregistered protocol a621603b compared Cetuximab Sarotalocan + Datopotamab Deruxtecan + Trastuzumab Duocarmazine + Bevacizumab + Alpelisib / Paxalisib [metronomic fractionated dosing] with Cetuximab Sarotalocan + Datopotamab Deruxtecan + Trastuzumab Duocarmazine + Vorinostat / Tazemetostat + Alpelisib / Paxalisib [metronomic fractionated dosing] in a paired design: each of 40 virtual patients with Metastatic Cutaneous Melanoma received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was composite benefit score (0–100). Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, a safety guard, model-credibility and evidence-grade checks.

**Results.** In the primary cohort the paired mean difference in composite benefit score (0–100) was 8.43 (95% CI 2.08 to 14.77; p=0.011; Benjamini–Hochberg q=0.0178; standardized effect d_z=0.42). The composite benefit score changed by 8.43 points (95% CI 2.08 to 14.77). Replication in a new cohort (n=60) gave 6.78 (p=0.00082). The hypothesis passed 5 of 6 challenges.

**Conclusions.** The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.05). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

**Keywords:** Metastatic Cutaneous Melanoma; Cetuximab Sarotalocan; Datopotamab Deruxtecan; Trastuzumab Duocarmazine; Bevacizumab; Alpelisib / Paxalisib; metronomic fractionated dosing; in-silico trial; virtual cohort; computational oncology

## 1. Introduction

Metastatic Cutaneous Melanoma (Dermatologic / Neural Crest) is driven in the engine by BRAF, NRAS, CDKN2A, PTEN, TERT, with a modeled intrinsic growth rate of 0.029 per day, resistance mutation rate 0.000021, baseline hypoxia 28% and TMB 18.6 mutations/Mb.

Observation that prompted this study: The Metastatic Cutaneous Melanoma champion scores 56.7 (since 2026-12-10, 2 upgrades).

Mechanistic rationale: Evolutionary search over regimens; every upgrade must survive the full challenge battery.

Null hypothesis (H0): Challenger and champion are equivalent. Alternative (H1): Challenger is superior.

## 2. Methods

2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.

2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: 362476024.

2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: Cetuximab Sarotalocan + Datopotamab Deruxtecan + Trastuzumab Duocarmazine + Bevacizumab + Alpelisib / Paxalisib [metronomic fractionated dosing]. Arm B: Cetuximab Sarotalocan + Datopotamab Deruxtecan + Trastuzumab Duocarmazine + Vorinostat / Tazemetostat + Alpelisib / Paxalisib [metronomic fractionated dosing].

2.4 Endpoints. Primary: composite benefit score (0–100). The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: 1.5.

2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash a621603b was fixed before data generation.

2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.

## 3. Results

Primary analysis: the paired mean difference in composite benefit score (0–100) was 8.43 (95% CI 2.08 to 14.77; p=0.011; Benjamini–Hochberg q=0.0178; standardized effect d_z=0.42).

Replication (n=60): primary-endpoint difference 6.78 (95% CI 2.93 to 10.62; p=0.00082).

Sensitivity runs (benefit on the primary endpoint): 3.00, 5.68, 8.32, 1.47.

Subgroups: composite-score effect 8.41 in TMB-high vs 8.44 in TMB-low (p=1.0); 5.99 in high-hypoxia vs 11.41 in low-hypoxia (p=0.40).

*Primary cohort (n=40, paired). A = Cetuximab Sarotalocan + Datopotamab Deruxtecan + Trastuzumab Duocarmazine + Bevacizumab + Alpelisib / Paxalisib [metronomic fractionated dosing]; B = Cetuximab Sarotalocan + Datopotamab Deruxtecan + Trastuzumab Duocarmazine + Vorinostat / Tazemetostat + Alpelisib / Paxalisib [metronomic fractionated dosing].*

| Endpoint | A mean (SD) | B mean (SD) | Difference A−B | 95% CI | p | d_z |
| --- | --- | --- | --- | --- | --- | --- |
| composite benefit score (0–100) (primary) | 57.84 (21.75) | 49.41 (26.73) | 8.43 | 2.08 to 14.77 | 0.011 | 0.42 |
| progression-free survival (days, 365-day horizon) | 305.35 (131.17) | 254.15 (161.80) | 51.20 | 4.82 to 97.58 | 0.031 | 0.35 |
| tumor burden response index (50 = stable) | 53.37 (18.48) | 48.65 (18.75) | 4.72 | 4.22 to 5.21 | <0.0001 | 3.04 |
| complete reversal probability (%) | 0.00 (0.00) | 0.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| peak CTCAE toxicity grade | 1.49 (0.00) | 1.49 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| resistant clone fraction at day 365 (%) | 24.21 (6.63) | 2.69 (0.93) | 21.52 | 19.70 to 23.35 | <0.0001 | 3.77 |

## 4. Adversarial challenge

5 of 6 challenges were passed.

*Red-team challenge battery.*

| Challenge | Result | Detail |
| --- | --- | --- |
| Independent replication | Passed | New cohort (n=60, new seed): effect 6.78, p=0.00082. |
| Parameter sensitivity | Passed | Effect stayed positive in 4/4 runs with drug and tumor parameters perturbed ±20% (log-normal). |
| Multiplicity control | Passed | Benjamini–Hochberg q=0.0196 across 500 primary tests. |
| Safety guard | Passed | Largest increase in mean peak toxicity grade across primary and replication: 0.00 (limit 0.35). |
| Model credibility | Failed | Engine-vs-trial validation: Spearman ρ=-0.05, sign agreement 43% (low). |
| Evidence grade | Passed | All agents have phase II/III, repurposed-clinical or regulatory evidence entries. |

## 5. Model credibility

Across 10 published trials, engine predictions correlated with published standardized effects with Spearman ρ=-0.05; pairwise rank concordance was 47% and outcome agreement 43% (credibility: low). Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment.

*Engine validation against published trials (run 2026-12-10).*

| Trial | Drug | Engine tumor profile | Published standardized effect | Predicted score gain vs untreated |
| --- | --- | --- | --- | --- |
| EV-302 / KEYNOTE-A39 | Enfortumab Vedotin + Pembrolizumab | Advanced Urothelial Carcinoma (Nectin-4+ / HER2+) | 53 | 11.01 |
| DESTINY-Breast04 | Trastuzumab Deruxtecan (T-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 36 | 0.91 |
| FLAURA | Osimertinib | Non-Small Cell Lung Adenocarcinoma | 20 | 0.32 |
| ASCENT | Sacituzumab Govitecan | Triple-Negative Breast Carcinoma (TNBC) | 52 | 0.30 |
| MIRASOL | Mirvetuximab Soravtansine | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 33 | 2.16 |
| KATHERINE & GATSBY | Trastuzumab Emtansine (T-DM1) | Triple-Negative Breast Carcinoma (TNBC) | 34 | 0.50 |
| innovaTV 301 | Tisotumab Vedotin | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 30 | 0.94 |
| TROPION-Breast01 | Datopotamab Deruxtecan (Dato-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 24 | 0.56 |
| CodeBreaK 200 | Sotorasib | Non-Small Cell Lung Adenocarcinoma | 19 | 1.37 |
| IMpassion131 (Confirmatory) | Atezolizumab + Paclitaxel | Triple-Negative Breast Carcinoma (TNBC) | 8 | 1.54 |

## 6. Discussion

The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.

Agents involved: Cetuximab Sarotalocan (Akalux® — 690 nm NIR-PIT) (Phase II/III Clinical; Non-classical Near-Infrared Photoimmunotherapy (PMDA conditional early approval 2020): inactive systemically until illuminated by non-thermal 690 nm laser light, causing rapid membrane rupture and dendritic T-cell activation.) Datopotamab Deruxtecan (Dato-DXd / DS-1062) (FDA Approved; Trop-2-directed ADC maintaining defined DAR of 4 and low linear clearance (0.416 L/day). Demonstrated improved PFS (6.9 vs 4.9 mo) and lower Grade ≥3 TRAEs (20.8% vs 44.7%) in TROPION-Breast01, and 79% ORR with Durvalumab in BEGONIA.) Trastuzumab Duocarmazine (SYD985 — Seco-DUBA Alkylator ADC) (Phase II/III Clinical; Cleavable valine-citrulline linker releasing picomolar duocarmazine (DUBA) active against both dividing and quiescent/dormant tumor cells (Phase III TULIP mPFS 7.0 vs 4.9 mo in pretreated HER2+ mBC).) Bevacizumab (Anti-VEGF-A Vascular Normalizer) (FDA Approved; Neutralizes VEGF-A, prunes tortuous hypoxic neovasculature, reduces interstitial fluid pressure, and enhances intratumoral drug & T-cell perfusion.) Alpelisib / Paxalisib (CNS PI3K-mTOR Inhibitor) (FDA Approved; Blocks PI3Kα catalytic p110α subunit and mTORC1/2 feedback loop, shutting down GLUT1 glucose uptake and cap-dependent translation.) Vorinostat / Tazemetostat (HDAC-EZH2 Epigenetic Pill) (FDA Approved; Restores silenced tumor suppressor transcription (p21, BIM), upregulates MHC-I antigen presentation, and reverses mesenchymal drug-tolerant persister chromatin states.)

Real-world context from the live evidence ledger: DESTINY-Breast04 (NCT03734029): Trastuzumab Deruxtecan (T-DXd), HER2-Low Unresectable or Metastatic Breast Cancer. NEJM 2022 (PMID 35665782) | KATHERINE & GATSBY (NCT01772472): Trastuzumab Emtansine (T-DM1), Residual Invasive HER2+ Breast (Positive) vs HER2+ Gastric (Negative). NEJM 2019 KATHERINE (PMID 30516102) | TROPION-Breast01 (NCT05104866): Datopotamab Deruxtecan (Dato-DXd), Inoperable or Metastatic HR+/HER2- Breast Cancer. J Clin Oncol 2024 (PMID 39288389) | RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759) | Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503] | Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]

## 7. Limitations



- All data are simulated; no patient, animal or laboratory experiment was performed.
- Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.
- Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.
- Virtual cohort distributions are generic and not matched to any trial population.
- Mapped validation indications are approximate (see Section 5).
- Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.

## 8. Conclusion

The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.05). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

## Data and code availability

Protocol a621603b, seed 362476024, hypothesis Clvzfuws-FRO (scheduled autonomous run). Code: https://github.com/militarygradeinsulation-hue/Cancer-research- (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.

## Declarations

Generated automatically by the OncoMatrix Autonomous Research Collective. Not peer reviewed. Not medical advice. Requires review by qualified oncologists, pharmacologists and statisticians before any use.

## References

1. Chou TC, Talalay P. Quantitative analysis of dose-effect relationships: the combined effects of multiple drugs or enzyme inhibitors. Adv Enzyme Regul. 1984;22:27-55.
2. Goldie JH, Coldman AJ. A mathematic model for relating the drug sensitivity of tumors to their spontaneous mutation rate. Cancer Treat Rep. 1979;63(11-12):1727-1733.
3. Gatenby RA, Silva AS, Gillies RJ, Frieden BR. Adaptive therapy. Cancer Res. 2009;69(11):4894-4903.
4. Benjamini Y, Hochberg Y. Controlling the false discovery rate: a practical and powerful approach to multiple testing. J R Stat Soc Series B. 1995;57(1):289-300.
5. American Society of Mechanical Engineers. V&V 40-2018: Assessing credibility of computational modeling through verification and validation: application to medical devices. ASME; 2018.
6. DESTINY-Breast04 (NCT03734029): Trastuzumab Deruxtecan (T-DXd), HER2-Low Unresectable or Metastatic Breast Cancer. NEJM 2022 (PMID 35665782). https://pubmed.ncbi.nlm.nih.gov/35665782/
7. KATHERINE & GATSBY (NCT01772472): Trastuzumab Emtansine (T-DM1), Residual Invasive HER2+ Breast (Positive) vs HER2+ Gastric (Negative). NEJM 2019 KATHERINE (PMID 30516102). https://pubmed.ncbi.nlm.nih.gov/30516102/
8. TROPION-Breast01 (NCT05104866): Datopotamab Deruxtecan (Dato-DXd), Inoperable or Metastatic HR+/HER2- Breast Cancer. J Clin Oncol 2024 (PMID 39288389). https://pubmed.ncbi.nlm.nih.gov/39288389/
9. RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759). https://pubmed.ncbi.nlm.nih.gov/34176759/
10. Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503]. https://doi.org/10.3748/wjg.124503
11. Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]. https://clinicaltrials.gov/study/NCT03133546
