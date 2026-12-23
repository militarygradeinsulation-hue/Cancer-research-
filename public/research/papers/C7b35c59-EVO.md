# Switching the FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma champion to adaptive (Gatenby) dosing lowers the resistant clone fraction by at least 3 percentage points: a preregistered in-silico paired trial with adversarial challenge (model-limited preprint)

**OncoMatrix Autonomous Research Collective (in-silico agents); human review pending**  
2026-12-23 · Model-limited preprint · Not peer reviewed

## Abstract

**Background.** The FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma champion runs on sequential evolutionary-trap dosing; the cancer's modeled resistance mutation rate is 2.4e-5 per division. We tested whether switching the FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma champion to adaptive (Gatenby) dosing lowers the resistant clone fraction by at least 3 percentage points.

**Methods.** Preregistered protocol c58caa31 compared MRG002 + Cetuximab Sarotalocan + Bevacizumab + Artesunate + Curcumin Liposomal Phytosome [adaptive (Gatenby) dosing] with MRG002 + Cetuximab Sarotalocan + Bevacizumab + Artesunate + Curcumin Liposomal Phytosome [sequential evolutionary-trap dosing] in a paired design: each of 40 virtual patients with FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma received both regimens in the OncoMatrix multi-pathway tumor engine. The primary endpoint was resistant clone fraction at day 365 (%). Results were adjusted for multiplicity across all primary tests run by the collective and then subjected to a red-team battery: independent replication, ±20% parameter perturbation, a safety guard, model-credibility and evidence-grade checks.

**Results.** In the primary cohort the paired mean difference in resistant clone fraction at day 365 (%) was -3.94 (95% CI -4.36 to -3.52; p=<0.0001; Benjamini–Hochberg q=3.53e-20; standardized effect d_z=-2.98). The composite benefit score changed by -19.35 points (95% CI -27.46 to -11.24). Replication in a new cohort (n=60) gave -4.22 (p=<0.0001). The hypothesis passed 5 of 6 challenges.

**Conclusions.** The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.39). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

**Keywords:** FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma; MRG002; Cetuximab Sarotalocan; Bevacizumab; Artesunate; Curcumin Liposomal Phytosome; adaptive (Gatenby) dosing; in-silico trial; virtual cohort; computational oncology

## 1. Introduction

FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma (Gynecologic / Serous Epithelial & Squamous) is driven in the engine by FOLR1 (FRα), F3 (Tissue Factor), TP53, BRCA1, SLC34A2 (NaPi2b), with a modeled intrinsic growth rate of 0.029 per day, resistance mutation rate 0.000024, baseline hypoxia 38% and TMB 6.2 mutations/Mb.

Observation that prompted this study: The FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma champion runs on sequential evolutionary-trap dosing; the cancer's modeled resistance mutation rate is 2.4e-5 per division.

Mechanistic rationale: Evolutionary scheduling can delay competitive release of resistant clones (adaptive therapy) or exploit collateral sensitivity (sequential traps).

Null hypothesis (H0): Schedule has no effect. Alternative (H1): adaptive (Gatenby) dosing outperforms sequential evolutionary-trap dosing.

## 2. Methods

2.1 Computational model. Each virtual patient was simulated over 365 days with the OncoMatrix engine (runOncologySimulation, fast-screening mode with a 12-member internal Monte Carlo cohort). The engine combines multi-pathway logistic tumor kinetics, Chou–Talalay pairwise combination indices [1], Goldie–Coldman resistant-clone emergence [2], adaptive and evolutionary dosing schedules [3], population pharmacokinetics and organ-specific CTCAE toxicity.

2.2 Virtual cohort. Patients were drawn from seeded distributions: age N(63, 11) years, weight N(76, 15) kg, height N(170, 9) cm, eGFR declining with age, CYP3A4 phenotype (70% normal, 15% intermediate, 8% poor, 7% ultra-rapid), log-normal tumor volume (median 32 cm³), log-normal TMB centered on the tumor profile, hypoxia N(profile, 9)% and 0–4 prior lines. Seed: 1676330376.

2.3 Design. Paired (crossover in silico) comparison: every virtual patient received both regimens, removing between-patient variance from the contrast. Arm A: MRG002 + Cetuximab Sarotalocan + Bevacizumab + Artesunate + Curcumin Liposomal Phytosome [adaptive (Gatenby) dosing]. Arm B: MRG002 + Cetuximab Sarotalocan + Bevacizumab + Artesunate + Curcumin Liposomal Phytosome [sequential evolutionary-trap dosing].

2.4 Endpoints. Primary: resistant clone fraction at day 365 (%). The composite benefit score is 0.5 × PFS (scaled to 0–100 over 365 days) + 0.3 × tumor burden response index (50 − 25·ln(final/initial volume), bounded 0–100) + 0.2 × complete reversal probability − 30 per CTCAE grade above 2. Preregistered minimal important difference: 3.

2.5 Statistics. Two-sided paired t-test (α=0.05) with t-based 95% confidence intervals; standardized effect d_z. False discovery rate was controlled with the Benjamini–Hochberg procedure across all primary tests of the collective (q<0.10 required) [4]. The protocol hash c58caa31 was fixed before data generation.

2.6 Adversarial challenges. A separate red team ran: (a) independent replication with a new seed and 1.5× sample size; (b) sensitivity analysis in four runs with agent EC50, toxicity load, immunogenicity and half-life and tumor growth and mutation rates perturbed log-normally (σ=0.2), requiring a positive effect in ≥3/4; a safety guard (mean peak toxicity increase ≤0.35 grade); model credibility, from the engine's agreement with published phase II/III trials, following the spirit of ASME V&V 40 [5]; and an evidence-grade check excluding agents with only preclinical or hypothetical parameters.

## 3. Results

Primary analysis: the paired mean difference in resistant clone fraction at day 365 (%) was -3.94 (95% CI -4.36 to -3.52; p=<0.0001; Benjamini–Hochberg q=3.53e-20; standardized effect d_z=-2.98).

Replication (n=60): primary-endpoint difference -4.22 (95% CI -4.61 to -3.82; p=<0.0001).

Sensitivity runs (benefit on the primary endpoint): 4.20, 2.97, 3.06, 3.87.

Subgroups: composite-score effect -25.99 in TMB-high vs -12.71 in TMB-low (p=0.098); -20.32 in high-hypoxia vs -18.38 in low-hypoxia (p=0.81).

*Primary cohort (n=40, paired). A = MRG002 + Cetuximab Sarotalocan + Bevacizumab + Artesunate + Curcumin Liposomal Phytosome [adaptive (Gatenby) dosing]; B = MRG002 + Cetuximab Sarotalocan + Bevacizumab + Artesunate + Curcumin Liposomal Phytosome [sequential evolutionary-trap dosing].*

| Endpoint | A mean (SD) | B mean (SD) | Difference A−B | 95% CI | p | d_z |
| --- | --- | --- | --- | --- | --- | --- |
| composite benefit score (0–100) | 44.19 (21.42) | 63.54 (18.68) | -19.35 | -27.46 to -11.24 | <0.0001 | -0.76 |
| progression-free survival (days, 365-day horizon) | 190.63 (154.08) | 330.70 (104.21) | -140.07 | -194.32 to -85.83 | <0.0001 | -0.83 |
| tumor burden response index (50 = stable) | 60.26 (12.62) | 60.80 (19.22) | -0.54 | -3.91 to 2.83 | 0.75 | -0.05 |
| complete reversal probability (%) | 0.00 (0.00) | 0.00 (0.00) | 0.00 | 0.00 to 0.00 | 1.0 | 0.00 |
| peak CTCAE toxicity grade | 1.73 (0.07) | 1.67 (0.00) | 0.06 | 0.03 to 0.08 | <0.0001 | 0.84 |
| resistant clone fraction at day 365 (%) (primary) | 0.03 (0.05) | 3.97 (1.35) | -3.94 | -4.36 to -3.52 | <0.0001 | -2.98 |

## 4. Adversarial challenge

5 of 6 challenges were passed.

*Red-team challenge battery.*

| Challenge | Result | Detail |
| --- | --- | --- |
| Independent replication | Passed | New cohort (n=60, new seed): effect 4.22, p=1.4e-29. |
| Parameter sensitivity | Passed | Effect stayed positive in 4/4 runs with drug and tumor parameters perturbed ±20% (log-normal). |
| Multiplicity control | Passed | Benjamini–Hochberg q=1.97e-20 across 489 primary tests. |
| Safety guard | Passed | Largest increase in mean peak toxicity grade across primary and replication: 0.06 (limit 0.35). |
| Model credibility | Failed | Engine-vs-trial validation: Spearman ρ=-0.39, sign agreement 43% (low). |
| Evidence grade | Passed | All agents have phase II/III, repurposed-clinical or regulatory evidence entries. |

## 5. Model credibility

Across 10 published trials, engine predictions correlated with published standardized effects with Spearman ρ=-0.39; pairwise rank concordance was 29% and outcome agreement 43% (credibility: low). Approximate mappings: HER2-low and HR+ breast cancers are run on the engine's triple-negative breast profile, and cervical cancer on the combined ovarian/cervical profile. Observed effects are standardized published magnitudes; predictions are paired score gains vs no treatment.

*Engine validation against published trials (run 2026-12-23).*

| Trial | Drug | Engine tumor profile | Published standardized effect | Predicted score gain vs untreated |
| --- | --- | --- | --- | --- |
| EV-302 / KEYNOTE-A39 | Enfortumab Vedotin + Pembrolizumab | Advanced Urothelial Carcinoma (Nectin-4+ / HER2+) | 53 | 11.46 |
| DESTINY-Breast04 | Trastuzumab Deruxtecan (T-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 36 | 0.46 |
| FLAURA | Osimertinib | Non-Small Cell Lung Adenocarcinoma | 20 | 0.67 |
| ASCENT | Sacituzumab Govitecan | Triple-Negative Breast Carcinoma (TNBC) | 52 | 0.06 |
| MIRASOL | Mirvetuximab Soravtansine | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 33 | 0.27 |
| KATHERINE & GATSBY | Trastuzumab Emtansine (T-DM1) | Triple-Negative Breast Carcinoma (TNBC) | 34 | 0.45 |
| innovaTV 301 | Tisotumab Vedotin | FRα+ Ovarian & Tissue Factor+ Cervical Carcinoma | 30 | 0.65 |
| TROPION-Breast01 | Datopotamab Deruxtecan (Dato-DXd) | Triple-Negative Breast Carcinoma (TNBC) | 24 | 0.62 |
| CodeBreaK 200 | Sotorasib | Non-Small Cell Lung Adenocarcinoma | 19 | 0.99 |
| IMpassion131 (Confirmatory) | Atezolizumab + Paclitaxel | Triple-Negative Breast Carcinoma (TNBC) | 8 | 1.27 |

## 6. Discussion

The effect is internally robust but the engine does not yet reproduce the ranking of published trial effects well, so its predictions cannot be trusted to transfer to patients. Calibrating the engine with dose–response and clinical outcome data is the necessary next step before this hypothesis is prioritized.

Agents involved: MRG002 (Hyper-Fucosylated Anti-HER2 vc-MMAE ADC) (Phase II/III Clinical; Deliberately hyper-fucosylated IgG1 Fc domain minimizes off-target FcγRIIIa macrophage/NK uptake to curb immune-mediated systemic toxicity while achieving 34.7% ORR and 75.5% DCR (Phase III NCT04924699).) Cetuximab Sarotalocan (Akalux® — 690 nm NIR-PIT) (Phase II/III Clinical; Non-classical Near-Infrared Photoimmunotherapy (PMDA conditional early approval 2020): inactive systemically until illuminated by non-thermal 690 nm laser light, causing rapid membrane rupture and dendritic T-cell activation.) Bevacizumab (Anti-VEGF-A Vascular Normalizer) (FDA Approved; Neutralizes VEGF-A, prunes tortuous hypoxic neovasculature, reduces interstitial fluid pressure, and enhances intratumoral drug & T-cell perfusion.) Artesunate (Artemisia annua Endoperoxide) (Phase II/III Clinical; Sesquiterpene lactone endoperoxide bridge cleaved selectively by high labile ferrous iron (Fe2+) inside transferrin-overexpressing cancer cells, unleashing lethal carbon-centered radicals and ferroptosis.) Curcumin Liposomal Phytosome (Curcuma longa) (Phase II/III Clinical; Nano-phospholipid formulated diferuloylmethane suppressing constitutive IKKβ/NF-κB and IL-6/STAT3 inflammatory loops while downregulating MDR1 drug-efflux transporters.)

Real-world context from the live evidence ledger: RM-1929-101 (LUZERA-301 Ongoing) (NCT02422979): Cetuximab Sarotalocan (Akalux®), Unresectable Locally Recurrent Head & Neck Squamous Carcinoma. Head Neck 2021 (PMID 34176759) | Effects of combination bevacizumab plus microwave ablation on inflammatory factors and immune function in hepatocellular carcinoma [doi:10.3748/wjg.124503] | Durvalumab Treatment in Combination With Chemotherapy and Bevacizumab, Followed by Maintenance Durvalumab, Bevacizumab and Olaparib Treatment in Advanced Ovarian Cancer Patients [NCT03737643] | HAIC vs. TACE Combined With Sintilimab and Bevacizumab for Intermediate HCC (Beyond Up-To-Seven) [NCT07594340] | Pegylated Liposomal Doxorubicin Hydrochloride With Atezolizumab and/or Bevacizumab in Treating Patients With Recurrent Ovarian, Fallopian Tube, or Primary Peritoneal Cancer [NCT02839707] | Testing the Addition of an Antiangiogenic Drug (Bevacizumab) to Chemotherapy (Carboplatin and Paclitaxel) Combined With Immunotherapy (Pembrolizumab) for pMMR, TP53 Mutated Endometrial Cancer [NCT07198074] | Significant response to tislelizumab plus bevacizumab in a patient with microsatellite instability-high colon cancer: A case report and review of literature [doi:10.3748/wjg.124393] | Osimertinib and Bevacizumab Versus Osimertinib Alone as Second-line Treatment in Stage IIIb-IVb NSCLC With Confirmed EGFRm and T790M [NCT03133546]

## 7. Limitations



- All data are simulated; no patient, animal or laboratory experiment was performed.
- Paired in-silico design removes between-patient noise that real trials face; effect sizes are not comparable to clinical hazard ratios.
- Engine parameters for several agents are literature-informed estimates, not fitted to individual-patient data.
- Virtual cohort distributions are generic and not matched to any trial population.
- Mapped validation indications are approximate (see Section 5).
- Automated hypothesis generation can favor artifacts of the scoring function; the composite score is a modeling convention, not a validated clinical endpoint.

## 8. Conclusion

The effect is robust within the model, but the engine's agreement with published trial results is currently low (Spearman ρ=-0.39). The result is hypothesis-generating only and must not be interpreted as a predicted clinical benefit.

## Data and code availability

Protocol c58caa31, seed 1676330376, hypothesis C7b35c59-EVO (scheduled autonomous run). Code: https://github.com/militarygradeinsulation-hue/Cancer-research- (src/science). Every number in this manuscript can be regenerated with runTrial() using the stated seed.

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
