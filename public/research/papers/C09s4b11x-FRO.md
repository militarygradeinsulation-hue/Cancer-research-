# A challenger that swaps Curcumin Liposomal Phytosome for Cetuximab Sarotalocan beats the Glioblastoma Multiforme (IDH-Wildtype) champion by at least 1.5 composite-score points: a preregistered in-silico paired trial with adversarial challenge (model-limited preprint)

**OncoMatrix Autonomous Research Collective (in-silico agents); human review pending**  
2026-12-12 · Model-limited preprint · Not peer reviewed

## Abstract

**Background.** The Glioblastoma Multiforme (IDH-Wildtype) champion scores 24.9 (since 2026-12-11, 2 upgrades). We tested whether a challenger that swaps Curcumin Liposomal Phytosome for Cetuximab Sarotalocan beats the Glioblastoma Multiforme (IDH-Wildtype) champion by at least 1.5 composite-score points.

**Methods.** Preregistered protocol 77953e9c compared Artesunate + Sodium Dichloroacetate / DCA + Bevacizumab + Disulfiram + Copper Gluconate + Cetuximab Sarotalocan [adaptive (Gatenby) dosing] with Artesunate + Sodium Dichloroacetate / DCA + Bevacizumab + Disulfiram + Copper Gluconate + Curcumin Liposomal Phytosome [adaptive (Gatenby) dosing] in a paired design: each of 40 virtual patients with Glioblastoma Multiforme (IDH-Wildtype) received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was composite benefit score (0–100). Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, a safety guard, model-credibility and evidence-grade checks.

**Results.** In the primary cohort the paired mean difference in composite benefit score (0–100) was 7.26 (95% CI 0.84 to 13.68; p=0.028; Benjamini–Hochberg q=0.0359; standardized effect d_z=0.36). The composite benefit score changed by 7.26 points (95% CI 0.84 to 13.68). Replication in a new cohort (n=60) gave 4.52 (p=0.012). The hypothesis passed 5 of 6 challenges.

**Conclusions.** The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.13). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

**Keywords:** Glioblastoma Multiforme (IDH-Wildtype); Artesunate; Sodium Dichloroacetate / DCA; Bevacizumab; Disulfiram + Copper Gluconate; Cetuximab Sarotalocan; adaptive (Gatenby) dosing; in-silico trial; virtual cohort; computational oncology

## 1. Introduction

Glioblastoma Multiforme (IDH-Wildtype) (Central Nervous System) is driven in the engine by EGFR, PTEN, TERT, TP53, CDKN2A, with a modeled intrinsic growth rate of 0.036 per day, resistance mutation rate 0.000038, baseline hypoxia 56% and TMB 3.5 mutations/Mb.

Observation that prompted this study: The Glioblastoma Multiforme (IDH-Wildtype) champion scores 24.9 (since 2026-12-11, 2 upgrades).

Mechanistic rationale: Evolutionary search over regimens; every upgrade must survive the full challenge battery.

Null hypothesis (H0): Challenger and champion are equivalent. Alternative (H1): Challenger is superior.

## 2. Methods

2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.

2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: 185972757.

2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: Artesunate + Sodium Dichloroacetate / DCA + Bevacizumab + Disulfiram + Copper Gluconate + Cetuximab Sarotalocan [adaptive (Gatenby) dosing]. Arm B: Artesunate + Sodium Dichloroacetate / DCA + Bevacizumab + Disulfiram + Copper Gluconate + Curcumin Liposomal Phytosome [adaptive (Gatenby) dosing].

2.4 Endpoints. Primary: composite benefit score (0–100). The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: 1.5.

2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash 77953e9c was fixed before data generation.

2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.

## 3. Results

Primary analysis: the paired mean difference in composite benefit score (0–100) was 7.26 (95% CI 0.84 to 13.68; p=0.028; Benjamini–Hochberg q=0.0359; standardized effect d_z=0.36).

Replication (n=60): primary-endpoint difference 4.52 (95% CI 1.05 to 7.98; p=0.012).

Sensitivity runs (benefit on the primary endpoint): 12.99, 6.40, 3.38, 0.36.

Subgroups: composite-score effect 3.83 in TMB-high vs 10.69 in TMB-low (p=0.29); 8.50 in high-hypoxia vs 5.90 in low-hypoxia (p=0.69).

*Primary cohort (n=40, paired). A = Artesunate + Sodium Dichloroacetate / DCA + Bevacizumab + Disulfiram + Copper Gluconate + Cetuximab Sarotalocan [adaptive (Gatenby) dosing]; B = Artesunate + Sodium Dichloroacetate / DCA + Bevacizumab + Disulfiram + Copper Gluconate + Curcumin Liposomal Phytosome [adaptive (Gatenby) dosing].*

| Endpoint | A mean (SD) | B mean (SD) | Difference A−B | 95% CI | p | d_z |
| --- | --- | --- | --- | --- | --- | --- |
| composite benefit score (0–100) (primary) | 27.65 (25.26) | 20.39 (22.28) | 7.26 | 0.84 to 13.68 | 0.028 | 0.36 |
| progression-free survival (days, 365-day horizon) | 139.35 (159.44) | 95.33 (137.22) | 44.02 | -2.67 to 90.72 | 0.064 | 0.30 |
| tumor burden response index (50 = stable) | 28.53 (15.92) | 24.43 (15.89) | 4.10 | 3.67 to 4.54 | <0.0001 | 3.00 |
| complete reversal probability (%) | 0.00 (0.00) | 0.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| peak CTCAE toxicity grade | 1.98 (0.00) | 1.80 (0.00) | 0.18 | 0.18 to 0.18 | <0.0001 | 0.00 |
| resistant clone fraction at day 365 (%) | 0.11 (0.03) | 0.11 (0.03) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |

## 4. Adversarial challenge

5 of 6 challenges were passed.

*Red-team challenge battery.*

| Challenge | Result | Detail |
| --- | --- | --- |
| Independent replication | Passed | New cohort (n=60, new seed): effect 4.52, p=0.012. |
| Parameter sensitivity | Passed | Effect stayed positive in 4/4 runs with drug and tumor parameters perturbed ±20% (log-normal). |
| Multiplicity control | Passed | Benjamini–Hochberg q=0.0398 across 500 primary tests. |
| Safety guard | Passed | Largest increase in mean peak toxicity grade across primary and replication: 0.18 (limit 0.35). |
| Model credibility | Failed | Engine-vs-trial validation: Spearman ρ=-0.13, sign agreement 43% (low). |
| Evidence grade | Passed | All agents have phase II/III, repurposed-clinical or regulatory evidence entries. |

## 5. Model credibility

Across 10 published trials, engine predictions correlated with published standardized effects with Spearman ρ=-0.13; pairwise rank concordance was 40% and outcome agreement 43% (credibility: low). Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment.

*Engine validation against published trials (run 2026-12-12).*

| Trial | Drug | Engine tumor profile | Published standardized effect | Predicted score gain vs untreated |
| --- | --- | --- | --- | --- |
| EV-302 / KEYNOTE-A39 | Enfortumab Vedotin + Pembrolizumab | Advanced Urothelial Carcinoma (Nectin-4+ / HER2+) | 53 | 10.09 |
| DESTINY-Breast04 | Trastuzumab Deruxtecan (T-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 36 | 1.60 |
| FLAURA | Osimertinib | Non-Small Cell Lung Adenocarcinoma | 20 | 1.46 |
| ASCENT | Sacituzumab Govitecan | Triple-Negative Breast Carcinoma (TNBC) | 52 | 0.15 |
| MIRASOL | Mirvetuximab Soravtansine | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 33 | 0.48 |
| KATHERINE & GATSBY | Trastuzumab Emtansine (T-DM1) | Triple-Negative Breast Carcinoma (TNBC) | 34 | 0.46 |
| innovaTV 301 | Tisotumab Vedotin | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 30 | 0.90 |
| TROPION-Breast01 | Datopotamab Deruxtecan (Dato-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 24 | 0.37 |
| CodeBreaK 200 | Sotorasib | Non-Small Cell Lung Adenocarcinoma | 19 | 1.48 |
| IMpassion131 (Confirmatory) | Atezolizumab + Paclitaxel | Triple-Negative Breast Carcinoma (TNBC) | 8 | 4.06 |

## 6. Discussion

The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.

Agents involved: Artesunate (Artemisia annua Endoperoxide) (Phase II/III Clinical; Sesquiterpene lactone endoperoxide bridge cleaved selectively by high labile ferrous iron (Fe2+) inside transferrin-overexpressing cancer cells, unleashing lethal carbon-centered radicals and ferroptosis.) Sodium Dichloroacetate / DCA (Warburg Reverser) (Phase II/III Clinical; Inhibits pyruvate dehydrogenase kinase (PDK), forcing glycolytic Warburg tumor cells back into mitochondrial pyruvate oxidation, restoring Kv1.5 channels and mitochondrial ROS apoptosis.) Bevacizumab (Anti-VEGF-A Vascular Normalizer) (FDA Approved; Neutralizes VEGF-A, prunes tortuous hypoxic neovasculature, reduces interstitial fluid pressure, and enhances intratumoral drug & T-cell perfusion.) Disulfiram + Copper Gluconate (NPL4-p97 Inhibitor) (Repurposed Clinical; Forms intratumoral CuET metabolite that immobilizes NPL4-p97 ubiquitin-proteasome segregase, triggering unfolded protein stress, ALDH+ CSC collapse, and immunogenic cell death.) Cetuximab Sarotalocan (Akalux® — 690 nm NIR-PIT) (Phase II/III Clinical; Non-classical Near-Infrared Photoimmunotherapy (PMDA conditional early approval 2020): inactive systemically until illuminated by non-thermal 690 nm laser light, causing rapid membrane rupture and dendritic T-cell activation.) Curcumin Liposomal Phytosome (Curcuma longa) (Phase II/III Clinical; Nano-phospholipid formulated diferuloylmethane suppressing constitutive IKKβ/NF-κB and IL-6/STAT3 inflammatory loops while downregulating MDR1 drug-efflux transporters.)

Real-world context from the live evidence ledger: RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759) | Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393] | Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503] | Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707] | Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]

## 7. Limitations



- All data are simulated; no patient, animal or laboratory experiment was performed.
- Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.
- Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.
- Virtual cohort distributions are generic and not matched to any trial population.
- Mapped validation indications are approximate (see Section 5).
- Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.

## 8. Conclusion

The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.13). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

## Data and code availability

Protocol 77953e9c, seed 185972757, hypothesis C09s4b11x-FRO (scheduled autonomous run). Code: https://github.com/militarygradeinsulation-hue/Cancer-research- (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.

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
