# Replacing Trastuzumab Deruxtecan with ARX788 in the Colorectal Adenocarcinoma champion lowers peak toxicity grade without losing more than 3 composite-score points: a preregistered in-silico paired trial with adversarial challenge (model-limited preprint)

**OncoMatrix Autonomous Research Collective (in-silico agents); human review pending**  
2026-12-16 · Model-limited preprint · Not peer reviewed

## Abstract

**Background.** Trastuzumab Deruxtecan carries the highest modeled toxicity load (0.22) in the Colorectal Adenocarcinoma champion; ARX788 has pathway-profile cosine similarity 1.00 at load 0.16. We tested whether replacing Trastuzumab Deruxtecan with ARX788 in the Colorectal Adenocarcinoma champion lowers peak toxicity grade without losing more than 3 composite-score points.

**Methods.** Preregistered protocol a7200e0d compared Cetuximab Sarotalocan + Disulfiram + Copper Gluconate + ARX788 + Vorinostat / Tazemetostat + Bevacizumab [metronomic fractionated dosing] with Cetuximab Sarotalocan + Disulfiram + Copper Gluconate + Trastuzumab Deruxtecan + Vorinostat / Tazemetostat + Bevacizumab [metronomic fractionated dosing] in a paired design: each of 40 virtual patients with Colorectal Adenocarcinoma received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was peak CTCAE toxicity grade. Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, a safety guard, model-credibility and evidence-grade checks.

**Results.** In the primary cohort the paired mean difference in peak CTCAE toxicity grade was -0.12 (95% CI -0.12 to -0.12; p=<0.0001; Benjamini–Hochberg q=0; standardized effect d_z=0.00). The composite benefit score changed by -0.14 points (95% CI -0.16 to -0.11). Replication in a new cohort (n=60) gave -0.12 (p=<0.0001). The hypothesis passed 5 of 6 challenges.

**Conclusions.** The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.18). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

**Keywords:** Colorectal Adenocarcinoma; Cetuximab Sarotalocan; Disulfiram + Copper Gluconate; ARX788; Vorinostat / Tazemetostat; Bevacizumab; metronomic fractionated dosing; in-silico trial; virtual cohort; computational oncology

## 1. Introduction

Colorectal Adenocarcinoma (Gastrointestinal) is driven in the engine by APC, KRAS, TP53, BRAF, PIK3CA, with a modeled intrinsic growth rate of 0.023 per day, resistance mutation rate 0.000019, baseline hypoxia 35% and TMB 11.2 mutations/Mb.

Observation that prompted this study: Trastuzumab Deruxtecan carries the highest modeled toxicity load (0.22) in the Colorectal Adenocarcinoma champion; ARX788 has pathway-profile cosine similarity 1.00 at load 0.16.

Mechanistic rationale: Similar pathway coverage at lower toxicity load could widen the therapeutic window.

Null hypothesis (H0): The substitution does not lower toxicity, or it loses efficacy beyond the non-inferiority margin. Alternative (H1): Toxicity falls and efficacy is non-inferior (margin 3 points).

## 2. Methods

2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.

2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: 1199355452.

2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: Cetuximab Sarotalocan + Disulfiram + Copper Gluconate + ARX788 + Vorinostat / Tazemetostat + Bevacizumab [metronomic fractionated dosing]. Arm B: Cetuximab Sarotalocan + Disulfiram + Copper Gluconate + Trastuzumab Deruxtecan + Vorinostat / Tazemetostat + Bevacizumab [metronomic fractionated dosing].

2.4 Endpoints. Primary: peak CTCAE toxicity grade. The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: 0.1; non-inferiority margin on the composite score: 3 points.

2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash a7200e0d was fixed before data generation.

2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.

## 3. Results

Primary analysis: the paired mean difference in peak CTCAE toxicity grade was -0.12 (95% CI -0.12 to -0.12; p=<0.0001; Benjamini–Hochberg q=0; standardized effect d_z=0.00).

Replication (n=60): primary-endpoint difference -0.12 (95% CI -0.12 to -0.12; p=<0.0001).

Sensitivity runs (benefit on the primary endpoint): 0.12, 0.08, -0.02, 0.20.

Subgroups: composite-score effect -0.11 in TMB-high vs -0.16 in TMB-low (p=0.039); -0.15 in high-hypoxia vs -0.11 in low-hypoxia (p=0.10).

*Primary cohort (n=40, paired). A = Cetuximab Sarotalocan + Disulfiram + Copper Gluconate + ARX788 + Vorinostat / Tazemetostat + Bevacizumab [metronomic fractionated dosing]; B = Cetuximab Sarotalocan + Disulfiram + Copper Gluconate + Trastuzumab Deruxtecan + Vorinostat / Tazemetostat + Bevacizumab [metronomic fractionated dosing].*

| Endpoint | A mean (SD) | B mean (SD) | Difference A−B | 95% CI | p | d_z |
| --- | --- | --- | --- | --- | --- | --- |
| composite benefit score (0–100) | 72.46 (4.69) | 72.60 (4.71) | -0.14 | -0.16 to -0.11 | <0.0001 | -1.68 |
| progression-free survival (days, 365-day horizon) | 365.00 (0.00) | 365.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| tumor burden response index (50 = stable) | 74.88 (15.63) | 75.33 (15.70) | -0.45 | -0.54 to -0.36 | <0.0001 | -1.68 |
| complete reversal probability (%) | 0.00 (0.00) | 0.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| peak CTCAE toxicity grade (primary) | 1.28 (0.00) | 1.40 (0.00) | -0.12 | -0.12 to -0.12 | <0.0001 | 0.00 |
| resistant clone fraction at day 365 (%) | 2.44 (0.89) | 2.23 (0.81) | 0.22 | 0.19 to 0.25 | <0.0001 | 2.49 |

## 4. Adversarial challenge

5 of 6 challenges were passed.

*Red-team challenge battery.*

| Challenge | Result | Detail |
| --- | --- | --- |
| Independent replication | Passed | New cohort (n=60, new seed): effect 0.12, p=0.0. |
| Parameter sensitivity | Passed | Effect stayed positive in 3/4 runs with drug and tumor parameters perturbed ±20% (log-normal). |
| Multiplicity control | Passed | Benjamini–Hochberg q=0 across 440 primary tests. |
| Safety guard | Passed | Largest increase in mean peak toxicity grade across primary and replication: -0.12 (limit 0.35). |
| Model credibility | Failed | Engine-vs-trial validation: Spearman ρ=-0.18, sign agreement 29% (low). |
| Evidence grade | Passed | All agents have phase II/III, repurposed-clinical or regulatory evidence entries. |

## 5. Model credibility

Across 10 published trials, engine predictions correlated with published standardized effects with Spearman ρ=-0.18; pairwise rank concordance was 40% and outcome agreement 29% (credibility: low). Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment.

*Engine validation against published trials (run 2026-12-16).*

| Trial | Drug | Engine tumor profile | Published standardized effect | Predicted score gain vs untreated |
| --- | --- | --- | --- | --- |
| EV-302 / KEYNOTE-A39 | Enfortumab Vedotin + Pembrolizumab | Advanced Urothelial Carcinoma (Nectin-4+ / HER2+) | 53 | 14.99 |
| DESTINY-Breast04 | Trastuzumab Deruxtecan (T-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 36 | 0.70 |
| FLAURA | Osimertinib | Non-Small Cell Lung Adenocarcinoma | 20 | 0.58 |
| ASCENT | Sacituzumab Govitecan | Triple-Negative Breast Carcinoma (TNBC) | 52 | 0.35 |
| MIRASOL | Mirvetuximab Soravtansine | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 33 | 0.67 |
| KATHERINE & GATSBY | Trastuzumab Emtansine (T-DM1) | Triple-Negative Breast Carcinoma (TNBC) | 34 | 0.71 |
| innovaTV 301 | Tisotumab Vedotin | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 30 | 0.83 |
| TROPION-Breast01 | Datopotamab Deruxtecan (Dato-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 24 | 1.14 |
| CodeBreaK 200 | Sotorasib | Non-Small Cell Lung Adenocarcinoma | 19 | 0.78 |
| IMpassion131 (Confirmatory) | Atezolizumab + Paclitaxel | Triple-Negative Breast Carcinoma (TNBC) | 8 | 3.69 |

## 6. Discussion

The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.

Agents involved: Cetuximab Sarotalocan (Akalux® — 690 nm NIR-PIT) (Phase II/III Clinical; Non-classical Near-Infrared Photoimmunotherapy (PMDA conditional early approval 2020): inactive systemically until illuminated by non-thermal 690 nm laser light, causing rapid membrane rupture and dendritic T-cell activation.) Disulfiram + Copper Gluconate (NPL4-p97 Inhibitor) (Repurposed Clinical; Forms intratumoral CuET metabolite that immobilizes NPL4-p97 ubiquitin-proteasome segregase, triggering unfolded protein stress, ALDH+ CSC collapse, and immunogenic cell death.) ARX788 (Site-Specific pAcF Amberstatin AS269 ADC) (Phase II/III Clinical; Site-specifically conjugates non-cleavable Amberstatin (AS269) to engineered non-natural amino acid pAcF (12.5-day animal t½, negligible premature plasma deconjugation; ACE-Breast-01 66% ORR; Phase III NCT05426486).) Vorinostat / Tazemetostat (HDAC-EZH2 Epigenetic Pill) (FDA Approved; Restores silenced tumor suppressor transcription (p21, BIM), upregulates MHC-I antigen presentation, and reverses mesenchymal drug-tolerant persister chromatin states.) Bevacizumab (Anti-VEGF-A Vascular Normalizer) (FDA Approved; Neutralizes VEGF-A, prunes tortuous hypoxic neovasculature, reduces interstitial fluid pressure, and enhances intratumoral drug & T-cell perfusion.) Trastuzumab Deruxtecan (T-DXd / Enhertu) (FDA Approved; HER2-directed ADC with cleavable tetrapeptide linker and membrane-permeable DXd payload (steady-state free Cmax ~0.02 μmol/L, CL 0.418 L/day), driving receptor endocytosis, bystander killing, and secondary ICD.)

Real-world context from the live evidence ledger: DESTINY-Breast04 (NCT03734029): Trastuzumab Deruxtecan (T-DXd), HER2-Low Unresectable or Metastatic Breast Cancer. NEJM 2022 (PMID 35665782) | KATHERINE & GATSBY (NCT01772472): Trastuzumab Emtansine (T-DM1), Residual Invasive HER2+ Breast (Positive) vs HER2+ Gastric (Negative). NEJM 2019 KATHERINE (PMID 30516102) | RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759) | Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503] | Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707] | Testing the Addition of an Antiangiogenic Drug (Bevacizumab) to Chemotherapy (Carboplatin and Paclitaxel) Combined With Immunotherapy (Pembrolizumab) for pMMR, TP53 Mutated Endometrial Cancer [NCT07198074] | Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393] | Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]

## 7. Limitations



- All data are simulated; no patient, animal or laboratory experiment was performed.
- Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.
- Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.
- Virtual cohort distributions are generic and not matched to any trial population.
- Mapped validation indications are approximate (see Section 5).
- Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.

## 8. Conclusion

The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.18). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

## Data and code availability

Protocol a7200e0d, seed 1199355452, hypothesis Cefx683w-PHA (scheduled autonomous run). Code: https://github.com/militarygradeinsulation-hue/Cancer-research- (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.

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
8. RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759). https://pubmed.ncbi.nlm.nih.gov/34176759/
9. Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503]. https://doi.org/10.3748/wjg.124503
10. Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707]. https://clinicaltrials.gov/study/NCT02839707
11. Testing the Addition of an Antiangiogenic Drug (Bevacizumab) to Chemotherapy (Carboplatin and Paclitaxel) Combined With Immunotherapy (Pembrolizumab) for pMMR, TP53 Mutated Endometrial Cancer [NCT07198074]. https://clinicaltrials.gov/study/NCT07198074
12. Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393]. https://doi.org/10.3748/wjg.124393
13. Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]. https://clinicaltrials.gov/study/NCT03133546
