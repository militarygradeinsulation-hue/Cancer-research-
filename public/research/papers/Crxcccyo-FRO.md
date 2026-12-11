# A challenger that swaps Mebendazole Polymorph C for ARX788 beats the Acute Myeloid Leukemia (AML) champion by at least 1.5 composite-score points: a preregistered in-silico paired trial with adversarial challenge (model-limited preprint)

**OncoMatrix Autonomous Research Collective (in-silico agents); human review pending**  
2026-12-11 · Model-limited preprint · Not peer reviewed

## Abstract

**Background.** The Acute Myeloid Leukemia (AML) champion scores 39.1 (since 2026-12-10, 2 upgrades). We tested whether a challenger that swaps Mebendazole Polymorph C for ARX788 beats the Acute Myeloid Leukemia (AML) champion by at least 1.5 composite-score points.

**Methods.** Preregistered protocol 77dcd96b compared ARX788 + Cetuximab Sarotalocan + Vorinostat / Tazemetostat + Bevacizumab [adaptive (Gatenby) dosing] with Mebendazole Polymorph C + Cetuximab Sarotalocan + Vorinostat / Tazemetostat + Bevacizumab [adaptive (Gatenby) dosing] in a paired design: each of 40 virtual patients with Acute Myeloid Leukemia (AML) received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was composite benefit score (0–100). Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, a safety guard, model-credibility and evidence-grade checks.

**Results.** In the primary cohort the paired mean difference in composite benefit score (0–100) was 9.61 (95% CI 3.33 to 15.89; p=0.0036; Benjamini–Hochberg q=0.00779; standardized effect d_z=0.49). The composite benefit score changed by 9.61 points (95% CI 3.33 to 15.89). Replication in a new cohort (n=60) gave 8.65 (p=0.0048). The hypothesis passed 5 of 6 challenges.

**Conclusions.** The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=0.01). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

**Keywords:** Acute Myeloid Leukemia (AML); ARX788; Cetuximab Sarotalocan; Vorinostat / Tazemetostat; Bevacizumab; adaptive (Gatenby) dosing; in-silico trial; virtual cohort; computational oncology

## 1. Introduction

Acute Myeloid Leukemia (AML) (Hematologic / Bone Marrow) is driven in the engine by FLT3, BCL2, NPM1, DNMT3A, IDH2, with a modeled intrinsic growth rate of 0.041 per day, resistance mutation rate 0.000026, baseline hypoxia 24% and TMB 1.9 mutations/Mb.

Observation that prompted this study: The Acute Myeloid Leukemia (AML) champion scores 39.1 (since 2026-12-10, 2 upgrades).

Mechanistic rationale: Evolutionary search over regimens; every upgrade must survive the full challenge battery.

Null hypothesis (H0): Challenger and champion are equivalent. Alternative (H1): Challenger is superior.

## 2. Methods

2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.

2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: 1110131530.

2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: ARX788 + Cetuximab Sarotalocan + Vorinostat / Tazemetostat + Bevacizumab [adaptive (Gatenby) dosing]. Arm B: Mebendazole Polymorph C + Cetuximab Sarotalocan + Vorinostat / Tazemetostat + Bevacizumab [adaptive (Gatenby) dosing].

2.4 Endpoints. Primary: composite benefit score (0–100). The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: 1.5.

2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash 77dcd96b was fixed before data generation.

2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.

## 3. Results

Primary analysis: the paired mean difference in composite benefit score (0–100) was 9.61 (95% CI 3.33 to 15.89; p=0.0036; Benjamini–Hochberg q=0.00779; standardized effect d_z=0.49).

Replication (n=60): primary-endpoint difference 8.65 (95% CI 2.74 to 14.56; p=0.0048).

Sensitivity runs (benefit on the primary endpoint): 2.28, 3.26, 0.90, 2.53.

Subgroups: composite-score effect 10.27 in TMB-high vs 8.88 in TMB-low (p=0.82); 9.36 in high-hypoxia vs 9.94 in low-hypoxia (p=0.93).

*Primary cohort (n=40, paired). A = ARX788 + Cetuximab Sarotalocan + Vorinostat / Tazemetostat + Bevacizumab [adaptive (Gatenby) dosing]; B = Mebendazole Polymorph C + Cetuximab Sarotalocan + Vorinostat / Tazemetostat + Bevacizumab [adaptive (Gatenby) dosing].*

| Endpoint | A mean (SD) | B mean (SD) | Difference A−B | 95% CI | p | d_z |
| --- | --- | --- | --- | --- | --- | --- |
| composite benefit score (0–100) (primary) | 45.73 (25.97) | 36.12 (27.46) | 9.61 | 3.33 to 15.89 | 0.0036 | 0.49 |
| progression-free survival (days, 365-day horizon) | 241.93 (161.87) | 180.68 (169.54) | 61.25 | 15.60 to 106.90 | 0.0099 | 0.43 |
| tumor burden response index (50 = stable) | 42.88 (17.72) | 37.89 (18.74) | 4.99 | 4.11 to 5.87 | <0.0001 | 1.82 |
| complete reversal probability (%) | 0.00 (0.00) | 0.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| peak CTCAE toxicity grade | 2.01 (0.01) | 1.73 (0.00) | 0.28 | 0.27 to 0.28 | <0.0001 | 24.15 |
| resistant clone fraction at day 365 (%) | 0.04 (0.05) | 0.04 (0.05) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |

## 4. Adversarial challenge

5 of 6 challenges were passed.

*Red-team challenge battery.*

| Challenge | Result | Detail |
| --- | --- | --- |
| Independent replication | Passed | New cohort (n=60, new seed): effect 8.65, p=0.0048. |
| Parameter sensitivity | Passed | Effect stayed positive in 4/4 runs with drug and tumor parameters perturbed ±20% (log-normal). |
| Multiplicity control | Passed | Benjamini–Hochberg q=0.00789 across 500 primary tests. |
| Safety guard | Passed | Largest increase in mean peak toxicity grade across primary and replication: 0.28 (limit 0.35). |
| Model credibility | Failed | Engine-vs-trial validation: Spearman ρ=0.01, sign agreement 29% (low). |
| Evidence grade | Passed | All agents have phase II/III, repurposed-clinical or regulatory evidence entries. |

## 5. Model credibility

Across 10 published trials, engine predictions correlated with published standardized effects with Spearman ρ=0.01; pairwise rank concordance was 44% and outcome agreement 29% (credibility: low). Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment.

*Engine validation against published trials (run 2026-12-11).*

| Trial | Drug | Engine tumor profile | Published standardized effect | Predicted score gain vs untreated |
| --- | --- | --- | --- | --- |
| EV-302 / KEYNOTE-A39 | Enfortumab Vedotin + Pembrolizumab | Advanced Urothelial Carcinoma (Nectin-4+ / HER2+) | 53 | 8.66 |
| DESTINY-Breast04 | Trastuzumab Deruxtecan (T-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 36 | 0.41 |
| FLAURA | Osimertinib | Non-Small Cell Lung Adenocarcinoma | 20 | 0.86 |
| ASCENT | Sacituzumab Govitecan | Triple-Negative Breast Carcinoma (TNBC) | 52 | 0.39 |
| MIRASOL | Mirvetuximab Soravtansine | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 33 | 0.43 |
| KATHERINE & GATSBY | Trastuzumab Emtansine (T-DM1) | Triple-Negative Breast Carcinoma (TNBC) | 34 | 0.94 |
| innovaTV 301 | Tisotumab Vedotin | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 30 | 0.58 |
| TROPION-Breast01 | Datopotamab Deruxtecan (Dato-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 24 | 0.75 |
| CodeBreaK 200 | Sotorasib | Non-Small Cell Lung Adenocarcinoma | 19 | 0.19 |
| IMpassion131 (Confirmatory) | Atezolizumab + Paclitaxel | Triple-Negative Breast Carcinoma (TNBC) | 8 | 3.24 |

## 6. Discussion

The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.

Agents involved: ARX788 (Site-Specific pAcF Amberstatin AS269 ADC) (Phase II/III Clinical; Site-specifically conjugates non-cleavable Amberstatin (AS269) to engineered non-natural amino acid pAcF (12.5-day animal t½, negligible premature plasma deconjugation; ACE-Breast-01 66% ORR; Phase III NCT05426486).) Cetuximab Sarotalocan (Akalux® — 690 nm NIR-PIT) (Phase II/III Clinical; Non-classical Near-Infrared Photoimmunotherapy (PMDA conditional early approval 2020): inactive systemically until illuminated by non-thermal 690 nm laser light, causing rapid membrane rupture and dendritic T-cell activation.) Vorinostat / Tazemetostat (HDAC-EZH2 Epigenetic Pill) (FDA Approved; Restores silenced tumor suppressor transcription (p21, BIM), upregulates MHC-I antigen presentation, and reverses mesenchymal drug-tolerant persister chromatin states.) Bevacizumab (Anti-VEGF-A Vascular Normalizer) (FDA Approved; Neutralizes VEGF-A, prunes tortuous hypoxic neovasculature, reduces interstitial fluid pressure, and enhances intratumoral drug & T-cell perfusion.) Mebendazole Polymorph C (Microtubule / Hedgehog Pill) (Phase II/III Clinical; BBB-permeable benzimidazole that depolymerizes mitotic spindles, inhibits Smoothened/Wnt stemness signaling, and suppresses tumor neovascularization.)

Real-world context from the live evidence ledger: RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759) | Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393] | Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503] | Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707] | Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]

## 7. Limitations



- All data are simulated; no patient, animal or laboratory experiment was performed.
- Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.
- Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.
- Virtual cohort distributions are generic and not matched to any trial population.
- Mapped validation indications are approximate (see Section 5).
- Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.

## 8. Conclusion

The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=0.01). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

## Data and code availability

Protocol 77dcd96b, seed 1110131530, hypothesis Crxcccyo-FRO (scheduled autonomous run). Code: https://github.com/militarygradeinsulation-hue/Cancer-research- (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.

## Declarations

Generated automatically by the OncoMatrix Autonomous Research Collective. Not peer reviewed. Not medical advice. Requires review by qualified oncologists, pharmacologists and statisticians before any use.

## References

1. Chou TC, Talalay P. Quantitative analysis of dose-effect relationships: the combined effects of multiple drugs or enzyme inhibitors. Adv Enzyme Regul. 1984;22:27-55.
2. Goldie JH, Coldman AJ. A mathematic model for relating the drug sensitivity of tumors to their spontaneous mutation rate. Cancer Treat Rep. 1979;63(11-12):1727-1733.
3. Gatenby RA, Silva AS, Gillies RJ, Frieden BR. Adaptive therapy. Cancer Res. 2009;69(11):4894-4903.
4. Benjamini Y, Hochberg Y. Controlling the false discovery rate: a practical and powerful approach to multiple testing. J R Stat Soc Series B. 1995;57(1):289-300.
5. American Society of Mechanical Engineers. V&V 40-2018: Assessing credibility of computational modeling through verification and validation: application to medical devices. ASME; 2018.
6. RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759). https://pubmed.ncbi.nlm.nih.gov/34176759/
7. Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393]. https://doi.org/10.3748/wjg.124393
8. Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503]. https://doi.org/10.3748/wjg.124503
9. Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707]. https://clinicaltrials.gov/study/NCT02839707
10. Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]. https://clinicaltrials.gov/study/NCT03133546
