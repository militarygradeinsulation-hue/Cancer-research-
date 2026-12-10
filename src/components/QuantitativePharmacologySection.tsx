import React, { useMemo, useState } from "react";
import {
  ADC_POPPK_BENCHMARKS,
  BOTANICAL_IC50_BENCHMARKS,
  ORGAN_IMPAIRMENT_ADC_RULES,
} from "../data/oncologyAtlas";
import {
  calculatePopPkExposure,
  calculateXenograftVolume,
  simulateMiddThreeAnalytePk,
} from "../engine/tumorSimulator";
import { HepaticFunctionGrade, RenalCrClGrade } from "../types/oncology";

interface QuantitativePharmacologySectionProps {
  patientWeightKg: number;
  patientEgfrMlMin: number;
  onSyncTumorVolumeCm3: (volumeCm3: number) => void;
  onSyncPatientWeightAndEgfr?: (weightKg: number, egfrMlMin: number) => void;
  onSelectAgentsToRegimen: (agentIds: string[], notice: string) => void;
  onSwitchCancerAndAddAgent: (
    cancerId: string,
    agentId: string,
    notice: string
  ) => void;
}

type QuantModuleTab =
  | "STOICHIOMETRY_BOTANICAL"
  | "ADC_TRIAD_BYSTANDER"
  | "MIDD_ORGAN_IMPAIRMENT"
  | "SOLID_TUMOR_PIPELINE_ATLAS";

const DAR_CONFIGS = [
  { id: "DAR2", label: "DAR 2 (Site-Specific pAcF)", dar: 2, dual: false },
  { id: "DAR4", label: "DAR 4 (Dato-DXd / Vedotin)", dar: 4, dual: false },
  { id: "DAR8", label: "DAR 8 (T-DXd / CL2A High-Load)", dar: 8, dual: false },
  { id: "DUAL_2_2", label: "2+2 Dual-Payload (Total DAR 4)", dar: 4, dual: true },
  { id: "DUAL_4_2", label: "4+2 MMAE/MMAF (Total DAR 6)", dar: 6, dual: true },
  { id: "DAR10_POLY", label: "DAR 10 (Dolaflexin Polymer)", dar: 10, dual: false },
];

const TRIAD_COMPONENTS = [
  {
    id: "MAB",
    title: "01. Monoclonal Antibody (mAb) Backbone",
    massShare: "~146 kDa · 96.6% of Total ADC Molecular Mass (at DAR 4)",
    summary:
      "Humanized or human IgG1 scaffold providing picomolar antigen specificity, FcRn pH-dependent endosomal salvage recycling (1–3 week systemic half-life), and secondary FcγRIIIa effector engagement.",
    mechanics: [
      "Target Selection: Requires high tumor membrane copy density (>10⁴–10⁶ receptors/cell) with restricted healthy tissue expression and rapid clathrin/caveolin receptor-mediated endocytosis.",
      "Solid-Tumor Localization Bottleneck: Because ~150 kDa macromolecules traverse abnormal tumor vasculature and high interstitial fluid pressure slowly, only 0.01% to <1% of the injected ADC dose localizes within human solid tumors at 24 hours.",
      "Fc Effector Engineering: Standard IgG1 triggers ADCC, ADCP, and CDC (enhanced in Hertuzumab / RC48-ADC), whereas MRG002 utilizes hyper-fucosylation to attenuate off-target FcγRIIIa uptake by healthy immune cells.",
    ],
  },
  {
    id: "LINKER",
    title: "02. Chemical Linker & Hydrophilic Spacers",
    massShare: "Synthetic Bridge · Plasma Stability vs. Intracellular Trigger",
    summary:
      "Prevents premature payload deconjugation in systemic blood plasma while guaranteeing efficient liberation inside endolysosomes or the acidic/protease-rich tumor microenvironment.",
    mechanics: [
      "Protease-Cleavable Peptide Linkers: Valine-citrulline (vc; Padcev, Tivdak, RC48) and GGFG tetrapeptide (Enhertu, Dato-DXd) cleaved selectively by lysosomal cathepsin B/L.",
      "Acid-Hydrolyzable & Disulfide Linkers: Carbonate CL2A (Trodelvy; pH-driven intracellular + extracellular SN-38 release), AcBut hydrazone (Mylotarg), and hindered sulfo-SPDB disulfide cleaved by high intracellular glutathione (Elahere).",
      "Non-Cleavable & Hydrophilic Spacers: SMCC thioether (T-DM1) and pAcF oxime (ARX788) require complete mAb proteolysis. PEG8, HydraSpace™ polar sulfamide, and Dolaflexin polymers mask payload hydrophobicity to prevent high-DAR hepatic aggregation.",
    ],
  },
  {
    id: "PAYLOAD",
    title: "03. Warhead Payloads (Cytotoxic & Non-Classical)",
    massShare: "~0.4–1.3 kDa per unit · ~3.4% of Total ADC Mass (DAR 4 vc-MMAE)",
    summary:
      "Sub-nanomolar to picomolar warheads (100–1,000× more potent than conventional chemotherapy) needed because <1% of administered ADC reaches tumor cells.",
    mechanics: [
      "Classical Cytotoxic Classes: Topoisomerase I inhibitors (DXd, SN-38), Microtubule disruptors (MMAE, MMAF, DM1, DM4, AS269, AF-HPA), and DNA minor-groove cleavers/alkylators (Calicheamicin γ1, PBD SG3199, Seco-DUBA duocarmazine active in non-dividing cells).",
      "Near-Infrared Photoimmunotherapy (NIR-PIT): Cetuximab Sarotalocan (Akalux®) pairs anti-EGFR IgG1 with IRDye700DX (IR700); non-toxic until 690 nm laser light cleaves axial ligands, causing acute physical membrane rupture and explosive immunogenic cell death.",
      "Glucocorticoid Receptor Modulators (GRMs): ABBV-3373 conjugates an anti-TNF antibody to a non-cytotoxic GRM payload, silencing intracellular NF-κB/IL-6 inflammation without systemic steroid toxicity.",
    ],
  },
];

export const QuantitativePharmacologySection: React.FC<
  QuantitativePharmacologySectionProps
> = ({
  patientWeightKg,
  patientEgfrMlMin,
  onSyncTumorVolumeCm3,
  onSyncPatientWeightAndEgfr,
  onSelectAgentsToRegimen,
  onSwitchCancerAndAddAgent,
}) => {
  const [activeTab, setActiveTab] = useState<QuantModuleTab>(
    "STOICHIOMETRY_BOTANICAL"
  );

  // Tab 1: Xenograft Volumetrics (0.52 * a * b^2) & DAR Stoichiometry
  const [longDiamMm, setLongDiamMm] = useState<number>(38);
  const [shortDiamMm, setShortDiamMm] = useState<number>(30);
  const [selectedAdcId, setSelectedAdcId] = useState<string>("datodxd");
  const [selectedDarConfigId, setSelectedDarConfigId] =
    useState<string>("DAR4");
  const [doseMgPerKg, setDoseMgPerKg] = useState<number>(6.0);
  const [botanicalFilter, setBotanicalFilter] = useState<string>("");

  // Tab 2: Structural Triad selector
  const [selectedTriadId, setSelectedTriadId] = useState<string>("MAB");

  // Tab 3: MIDD 3-Analyte & Organ Impairment Simulator State
  const [middAdcId, setMiddAdcId] = useState<string>("ev-padcev");
  const [middWeightKg, setMiddWeightKg] = useState<number>(
    Math.max(45, patientWeightKg)
  );
  const [hepaticGrade, setHepaticGrade] =
    useState<HepaticFunctionGrade>("NORMAL");
  const [renalGrade, setRenalGrade] = useState<RenalCrClGrade>(() => {
    if (patientEgfrMlMin >= 90) return "NORMAL_GE90";
    if (patientEgfrMlMin >= 60) return "MILD_60_89";
    if (patientEgfrMlMin >= 30) return "MODERATE_30_59";
    return "SEVERE_LT30";
  });
  const [cycleDays, setCycleDays] = useState<21 | 28>(21);
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  // Tab 4: Solid-Tumor & Phase III ADC Atlas Filter
  const [adcAtlasFilter, setAdcAtlasFilter] = useState<
    | "ALL"
    | "FDA Approved Solid-Tumor"
    | "Phase III / Clinical Pipeline"
    | "NON_CLASSICAL_OTHER"
  >("ALL");

  const xeno = useMemo(
    () => calculateXenograftVolume(longDiamMm, shortDiamMm),
    [longDiamMm, shortDiamMm]
  );

  const activeAdc =
    ADC_POPPK_BENCHMARKS.find((a) => a.id === selectedAdcId) ||
    ADC_POPPK_BENCHMARKS[0];
  const activeDarCfg =
    DAR_CONFIGS.find((d) => d.id === selectedDarConfigId) || DAR_CONFIGS[1];

  const effectiveCapWeight =
    activeAdc.requiresBodyWeightCap &&
    patientWeightKg > (activeAdc.maxCappedWeightKg || 100)
      ? activeAdc.maxCappedWeightKg || 100
      : patientWeightKg;
  const totalDoseMg = Number((doseMgPerKg * effectiveCapWeight).toFixed(1));

  const popPk = useMemo(
    () =>
      calculatePopPkExposure(
        totalDoseMg,
        activeAdc.clearanceLPerDay,
        activeAdc.centralVdL,
        activeDarCfg.dar
      ),
    [totalDoseMg, activeAdc, activeDarCfg]
  );

  const filteredBotanicals = useMemo(() => {
    if (!botanicalFilter.trim()) return BOTANICAL_IC50_BENCHMARKS;
    const q = botanicalFilter.toLowerCase();
    return BOTANICAL_IC50_BENCHMARKS.filter(
      (b) =>
        b.compoundCode.toLowerCase().includes(q) ||
        b.botanicalSource.toLowerCase().includes(q) ||
        b.plantFamily.toLowerCase().includes(q) ||
        b.targetCellLines.toLowerCase().includes(q) ||
        b.primaryMechanism.toLowerCase().includes(q)
    );
  }, [botanicalFilter]);

  // MIDD 3-Analyte Simulation
  const middAdc =
    ADC_POPPK_BENCHMARKS.find((a) => a.id === middAdcId) ||
    ADC_POPPK_BENCHMARKS[0];

  const middSim = useMemo(
    () =>
      simulateMiddThreeAnalytePk(
        middAdc,
        middWeightKg,
        middAdc.referenceDoseMgPerKg,
        hepaticGrade,
        renalGrade,
        cycleDays
      ),
    [middAdc, middWeightKg, hepaticGrade, renalGrade, cycleDays]
  );

  const activeRule =
    ORGAN_IMPAIRMENT_ADC_RULES.find(
      (r) => r.payloadClass === middAdc.payloadClass
    ) || ORGAN_IMPAIRMENT_ADC_RULES[0];

  const filteredAdcAtlas = useMemo(() => {
    if (adcAtlasFilter === "ALL") return ADC_POPPK_BENCHMARKS;
    if (adcAtlasFilter === "NON_CLASSICAL_OTHER") {
      return ADC_POPPK_BENCHMARKS.filter(
        (a) =>
          a.approvalCategory === "PMDA Approved (NIR-PIT)" ||
          a.approvalCategory === "Next-Gen / Non-Classical" ||
          a.approvalCategory === "FDA Approved Hematologic"
      );
    }
    return ADC_POPPK_BENCHMARKS.filter(
      (a) => a.approvalCategory === adcAtlasFilter
    );
  }, [adcAtlasFilter]);

  const activeTriad =
    TRIAD_COMPONENTS.find((t) => t.id === selectedTriadId) ||
    TRIAD_COMPONENTS[0];

  // SVG Chart geometry for MIDD 3-analyte PK plot
  const svgW = 640;
  const svgH = 225;
  const padL = 48;
  const padR = 52;
  const padT = 18;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxAbY = Math.max(
    10,
    ...middSim.timeSeries.map((p) => p.totalAntibodyMgPerL)
  );
  const maxFreeY = Math.max(
    5,
    ...middSim.timeSeries.map((p) => p.freePayloadNmolPerL * 1.15)
  );

  const xPos = (day: number) => padL + (day / cycleDays) * plotW;
  const yAbPos = (val: number) => padT + plotH - (val / maxAbY) * plotH;
  const yFreePos = (val: number) => padT + plotH - (val / maxFreeY) * plotH;

  const tabPath = middSim.timeSeries
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"} ${xPos(pt.day).toFixed(1)} ${yAbPos(
          pt.totalAntibodyMgPerL
        ).toFixed(1)}`
    )
    .join(" ");

  const adcPath = middSim.timeSeries
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"} ${xPos(pt.day).toFixed(1)} ${yAbPos(
          pt.intactAdcMgPerL
        ).toFixed(1)}`
    )
    .join(" ");

  const freePath = middSim.timeSeries
    .map(
      (pt, i) =>
        `${i === 0 ? "M" : "L"} ${xPos(pt.day).toFixed(1)} ${yFreePos(
          pt.freePayloadNmolPerL
        ).toFixed(1)}`
    )
    .join(" ");

  const inspectedPoint =
    hoverDay !== null
      ? middSim.timeSeries.find((p) => p.day === hoverDay) ||
        middSim.timeSeries[1]
      : middSim.timeSeries[1];

  return (
    <div className="space-y-6">
      {/* Interactive Module View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ["STOICHIOMETRY_BOTANICAL", "Stoichiometry & Botanical IC₅₀"],
              ["ADC_TRIAD_BYSTANDER", "ADC Triad & Bystander Mechanics"],
              ["MIDD_ORGAN_IMPAIRMENT", "MIDD 3-Analyte & Organ Impairment"],
              [
                "SOLID_TUMOR_PIPELINE_ATLAS",
                "Approved (6) & Phase III ADC Atlas",
              ],
            ] as const
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tabKey
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="text-xs font-mono text-slate-500">
          IgG1 ~146 kDa (96.6%) · Tumor Uptake &lt;1% at 24h · 15 ADC Constructs
        </div>
      </div>

      {/* TAB 1: STOICHIOMETRY, VOLUMETRICS, HCC1954-TDR DUAL-PAYLOAD & BOTANICAL IC50 */}
      {activeTab === "STOICHIOMETRY_BOTANICAL" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left 5 Cols: Ellipsoid Volumetrics & IC50 Potency Scales */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <div className="text-xs font-mono text-slate-500">
                    Biophysical Volumetrics & Cytotoxicity Thresholds
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                    Ellipsoid Lesion Volume & Payload IC₅₀ Scale
                  </h3>
                </div>

                {/* Volume = 0.52 * a * b^2 Calculator */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-800">
                      Volume = 0.52 × a × b²
                    </span>
                    <span className="font-mono text-slate-500">
                      Ellipsoid Geometry
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="flex justify-between text-slate-600 mb-1">
                        <span>Long Axis (a)</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {longDiamMm} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={65}
                        step={1}
                        value={longDiamMm}
                        onChange={(e) => {
                          const nextA = Number(e.target.value);
                          setLongDiamMm(nextA);
                          if (shortDiamMm > nextA) setShortDiamMm(nextA);
                        }}
                        className="w-full accent-sky-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-slate-600 mb-1">
                        <span>Short Axis (b)</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {shortDiamMm} mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={3}
                        max={longDiamMm}
                        step={1}
                        value={shortDiamMm}
                        onChange={(e) => setShortDiamMm(Number(e.target.value))}
                        className="w-full accent-sky-600"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between gap-2">
                    <div className="font-mono tabular-nums">
                      <span className="text-base font-bold text-slate-900">
                        {xeno.volumeMm3.toLocaleString()} mm³
                      </span>
                      <span className="text-xs text-slate-500 ml-2">
                        ({xeno.volumeCm3.toFixed(2)} cm³)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSyncTumorVolumeCm3(
                          Math.max(1, Number(xeno.volumeCm3.toFixed(1)))
                        )
                      }
                      className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-white border border-sky-200 hover:bg-sky-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Sync to Digital Twin
                    </button>
                  </div>
                </div>

                {/* Three-Order IC50 Payload Potency Taxonomy */}
                <div className="space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-900">
                    Payload Cytotoxicity Potency Orders (IC₅₀ Benchmarks)
                  </div>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    <div className="p-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900">
                          Picomolar Scale (pmol/L)
                        </div>
                        <p className="text-[11px] text-slate-600">
                          PBD SG3199 dimers, Seco-DUBA duocarmazine & Cryptophycin analog 37 (IC₅₀ = 33 pmol/L); active even in low-copy antigen or G0 quiescent cells.
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-sky-700 shrink-0">
                        10⁻¹²–10⁻¹⁰ M
                      </span>
                    </div>

                    <div className="p-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900">
                          Nanomolar Scale (nmol/L)
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Auristatins (MMAE/MMAF/AS269), Maytansinoids (DM1/DM4), Topo I payloads (DXd, SN-38), & Botanical Isolates 111–122 (18.7–200 nM).
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-sky-700 shrink-0">
                        0.1–200 nM
                      </span>
                    </div>

                    <div className="p-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900">
                          Micromolar Scale (μmol/L)
                        </div>
                        <p className="text-[11px] text-slate-600">
                          Conventional chemotherapeutics, metabolic biguanides/PDK clamps, and unformulated dietary polyphenols (&gt;100 nM–50 μM).
                        </p>
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-600 shrink-0">
                        &gt;0.1–50 μM
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                Free MMAE apparent V_d spans 79.8–125 L (CL 42.8–76.3 L/day) versus 3.10–4.29 L (CL 1.34–2.64 L/day) for intact MMAE IgG1 ADCs.
              </div>
            </div>

            {/* Right 7 Cols: ADC DAR Stoichiometry, PopPK Exposure & Dual-Payload HCC1954-TDR Proof */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      DAR = N_payload / N_antibody · CL = Dose / AUC
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      ADC Stoichiometric Loading (X+Y) & Population PK Analyzer
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAgentsToRegimen(
                        ["datopotamab-deruxtecan", "durvalumab"],
                        "Loaded BEGONIA Phase Ib/II regimen (Dato-DXd DAR 4 + Durvalumab anti-PD-L1: 79% ORR, 13.8 mo median PFS in TNBC)."
                      )
                    }
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Load BEGONIA Combo (Dato-DXd + Durvalumab)
                  </button>
                </div>

                {/* ADC Construct & DAR Stoichiometry Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                  <div className="sm:col-span-5">
                    <label className="block font-medium text-slate-700 mb-1">
                      Reference ADC / Conjugate Scaffold
                    </label>
                    <select
                      value={selectedAdcId}
                      onChange={(e) => {
                        const next = ADC_POPPK_BENCHMARKS.find(
                          (a) => a.id === e.target.value
                        );
                        setSelectedAdcId(e.target.value);
                        if (next) {
                          setDoseMgPerKg(
                            Math.min(10, Math.max(0.8, next.referenceDoseMgPerKg))
                          );
                          if (next.darNumeric >= 9)
                            setSelectedDarConfigId("DAR10_POLY");
                          else if (next.darNumeric >= 7.5)
                            setSelectedDarConfigId("DAR8");
                          else if (next.id === "dual-mmaef-42")
                            setSelectedDarConfigId("DUAL_4_2");
                          else if (next.darNumeric <= 2.5)
                            setSelectedDarConfigId("DAR2");
                          else setSelectedDarConfigId("DAR4");
                        }
                      }}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-sky-600"
                    >
                      {ADC_POPPK_BENCHMARKS.map((adc) => (
                        <option key={adc.id} value={adc.id}>
                          {adc.name} — CL {adc.clearanceLPerDay} L/d
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block font-medium text-slate-700 mb-1">
                      DAR / Dual-Payload Stoichiometry
                    </label>
                    <select
                      value={selectedDarConfigId}
                      onChange={(e) => setSelectedDarConfigId(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-mono focus:outline-none focus:border-sky-600"
                    >
                      {DAR_CONFIGS.map((cfg) => (
                        <option key={cfg.id} value={cfg.id}>
                          {cfg.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <div className="flex justify-between font-medium text-slate-700 mb-1">
                      <span>Dose</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {doseMgPerKg.toFixed(2)} mg/kg
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={10.0}
                      step={0.15}
                      value={doseMgPerKg}
                      onChange={(e) => setDoseMgPerKg(Number(e.target.value))}
                      className="w-full accent-sky-600 mt-1.5"
                    />
                  </div>
                </div>

                {/* PopPK Computed Readouts Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Systemic AUC (Dose/CL)
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                      {popPk.aucMgDayPerL}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        mg·d/L
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Linear Clearance (CL)
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-sky-700 mt-0.5">
                      {activeAdc.clearanceLPerDay}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        L/day
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Antibody C_max (Vd {activeAdc.centralVdL}L)
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                      {popPk.cmaxMgPerL}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        mg/L
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Total Administered
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                      {totalDoseMg}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        mg (DAR {popPk.payloadStoichiometricFactor})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Active ADC Clinical Trial & Safety Telemetry */}
                <div className="p-3.5 border border-slate-200 rounded-lg text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {activeAdc.name} · {activeAdc.targetAntigen} ·{" "}
                      {activeAdc.linkerType}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onSwitchCancerAndAddAgent(
                          activeAdc.defaultCancerId,
                          activeAdc.linkedAgentId,
                          `Calibrated Digital Twin to ${activeAdc.name} (${activeAdc.darLabel}, CL ${activeAdc.clearanceLPerDay} L/day).`
                        )
                      }
                      className="text-sky-700 hover:text-sky-900 font-semibold whitespace-nowrap"
                    >
                      + Simulate Construct in Native Malignancy
                    </button>
                  </div>
                  <p className="text-slate-700 font-medium">
                    {activeAdc.pivotalTrialsSummary}
                  </p>
                  <p className="text-slate-600">{activeAdc.clinicalHighlights}</p>
                  <p className="text-amber-800">
                    <strong>Organ & Safety Surveillance:</strong>{" "}
                    {activeAdc.safetyMonitoringNote}
                  </p>
                </div>

                {/* HCC1954-TDR Low-HER2 Dual-Payload MMAE/F 4+2 vs 1:1 Cocktail Benchmark */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      Preclinical Stoichiometric Proof: Co-Conjugated MMAE/F (4+2) vs. 1:1 Single-ADC Cocktail
                    </span>
                    <span className="font-mono tabular-nums text-sky-700 font-semibold">
                      TGI P = 0.0106 · Weight P = 0.0035
                    </span>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    In T-DM1-resistant, low-HER2 <strong>HCC1954-TDR</strong> breast xenografts (1 mg/kg), single-scaffold 4+2 MMAE/MMAF ADC significantly outperformed a 1:1 physical mixture of MMAE(DAR 4) + MMAF(DAR 4) ADCs by eliminating surface receptor competition and co-delivering bystander MMAE + MDR-evading charged MMAF per internalization event (&lt;20% body-weight loss).
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
                <strong className="text-slate-700">
                  Anti-PD-1 (Pembrolizumab) Clinical Safety Benchmarks:
                </strong>{" "}
                Immune-mediated hepatitis 0.7% (19/2799; 68% required corticosteroids, 79% resolved) · KEYNOTE-057 (NMIBC): 11% AE discontinuation (1.4% pneumonitis) · KEYNOTE-859 (Gastric/GEJ + Chemo): 45% SAEs, 15% discontinuation.
              </div>
            </div>
          </div>

          {/* Plant-Derived Bioactives & Nanomolar IC50 Screening Matrix (Compounds 111–122) */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  In Vitro Nanomolar Screening Benchmarks (Compounds 111–122) & Secondary Metabolite Classes
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  Plant-Derived Bioactives & Natural Product IC₅₀ Cytotoxicity Matrix
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={botanicalFilter}
                  onChange={(e) => setBotanicalFilter(e.target.value)}
                  placeholder="Filter plant, cell line (A549, SK-MEL, MCF7)..."
                  className="w-64 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                />
                <button
                  type="button"
                  onClick={() =>
                    onSelectAgentsToRegimen(
                      [
                        "compound114-cinnamomum-silibinin120",
                        "thymoquinone-peitc",
                      ],
                      "Added nanomolar botanical bioactives (Compound 114 + Silibinin 120 + Thymoquinone/PEITC) to active formula."
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Load Nanomolar Botanical Pair
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                <div className="font-semibold text-slate-900">
                  Terpenes, Terpenoids & Taxanes
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Docetaxel/Paclitaxel (microtubule stabilization), Hinokitiol, Borneol, Carvacrol, Eugenol, Nimbolide (neem limonoid), Withaferin A.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                <div className="font-semibold text-slate-900">
                  Flavonoids, Polyphenols & Quinones
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Thymoquinone (ROS apoptosis), PEITC (Phase I/II modulation), EGCG, Baicalein, Genistein, Hispidulin, Licochalcones, Resveratrol, Pterostilbene, Gingerol.
                </p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg">
                <div className="font-semibold text-slate-900">
                  Alkaloids, Coumarins, Glycosides & Lignans
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Topotecan (Topo I), Etoposide VP-16 (Topo II), Mahanine, Decursin, Decursinol angelate, Dicoumarol, Glycyrrhizin, Physapubescin B.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-mono text-[10px]">
                    <th className="py-2 pr-3">COMPOUND ID</th>
                    <th className="py-2 pr-3">BOTANICAL SOURCE (FAMILY)</th>
                    <th className="py-2 pr-3">TARGET CANCER CELL LINES</th>
                    <th className="py-2 pr-3">REPORTED IC₅₀ (nM)</th>
                    <th className="py-2 pr-3">PRIMARY MECHANISM</th>
                    <th className="py-2 text-right">SIMULATE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBotanicals.map((row) => (
                    <tr key={row.compoundCode} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {row.compoundCode}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-800">
                        <span className="italic">{row.botanicalSource}</span>{" "}
                        <span className="text-slate-500">
                          ({row.plantFamily})
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700">
                        {row.targetCellLines}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums font-semibold text-sky-700 whitespace-nowrap">
                        {row.reportedIc50Nm}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {row.primaryMechanism}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onSwitchCancerAndAddAgent(
                              row.cancerContextId,
                              "compound114-cinnamomum-silibinin120",
                              `Calibrated model to ${row.targetCellLines} context with nanomolar isolate ${row.compoundCode} (${row.botanicalSource}, IC50 ${row.reportedIc50Nm}).`
                            )
                          }
                          className="text-sky-700 hover:text-sky-900 font-medium"
                        >
                          Test in Model
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ADC STRUCTURAL TRIAD, <1% LOCALIZATION FUNNEL & BYSTANDER MECHANICS */}
      {activeTab === "ADC_TRIAD_BYSTANDER" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left 7 Cols: Interactive ADC Structural Triad Explorer */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    Molecular Architecture & Mass Stoichiometry
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                    The ADC Structural Triad & Intracellular Trafficking Cascade
                  </h3>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  {TRIAD_COMPONENTS.map((comp) => (
                    <button
                      key={comp.id}
                      type="button"
                      onClick={() => setSelectedTriadId(comp.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        selectedTriadId === comp.id
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {comp.id === "MAB"
                        ? "mAb Backbone"
                        : comp.id === "LINKER"
                        ? "Chemical Linker"
                        : "Warhead Payload"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Molecular Mass Proportion Bar (~146 kDa IgG1 = 96.6% vs ~5.2 kDa DAR 4 vc-MMAE = 3.4%) */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg space-y-2 text-xs">
                <div className="flex items-center justify-between font-mono">
                  <span className="font-semibold text-slate-800">
                    IgG1 Scaffold (~146 kDa · 96.6%)
                  </span>
                  <span className="font-semibold text-sky-700">
                    4 × vc-MMAE (~5.2 kDa · 3.4%)
                  </span>
                </div>
                <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden flex">
                  <div
                    className="bg-slate-800 h-full"
                    style={{ width: "96.6%" }}
                    title="IgG1 Monoclonal Antibody Backbone: 96.6% of total mass"
                  />
                  <div
                    className="bg-sky-500 h-full"
                    style={{ width: "3.4%" }}
                    title="Linker-Payload Complexes (DAR 4): 3.4% of total mass"
                  />
                </div>
                <p className="text-[11px] text-slate-600">
                  Macromolecular IgG1 size governs central plasma distribution (V_d ≈ 3.1–4.3 L) and FcRn endosomal salvage recycling, while excessive hydrophobic DAR loading without polar spacers accelerates hepatic Kupffer-cell clearance.
                </p>
              </div>

              {/* Selected Triad Component Deep-Dive */}
              <div className="p-4 border border-slate-200 rounded-lg space-y-3">
                <div>
                  <div className="text-xs font-mono text-sky-700">
                    {activeTriad.massShare}
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {activeTriad.title}
                  </h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {activeTriad.summary}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-700">
                  {activeTriad.mechanics.map((item, i) => (
                    <p key={i} className="leading-relaxed">
                      • {item}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            {/* 5-Step Cellular Mechanism Pipeline */}
            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-900 mb-2">
                Canonical 5-Stage Intracellular ADC Lifecycle
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-[11px]">
                {[
                  [
                    "1. Extravasation",
                    "FcRn-stabilized circulation; <1% extravasates across tumor neovasculature",
                  ],
                  [
                    "2. Antigen Docking",
                    "Fab binds HER2 / Trop-2 / Nectin-4 / FRα / TF surface epitope",
                  ],
                  [
                    "3. Endocytosis",
                    "Clathrin-coated pit invaginates into early (pH ~6.2) → late endosome",
                  ],
                  [
                    "4. Lysosomal Release",
                    "Cathepsin B cleavage, pH ~4.5–5.0 hydrolysis, or full mAb proteolysis",
                  ],
                  [
                    "5. Warhead & ICD",
                    "Topo I / Tubulin / DNA arrest + DAMP release & bystander diffusion",
                  ],
                ].map(([stepTitle, desc]) => (
                  <div
                    key={stepTitle}
                    className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg"
                  >
                    <div className="font-semibold text-slate-900">
                      {stepTitle}
                    </div>
                    <div className="text-slate-600 mt-0.5 leading-snug">
                      {desc}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Bystander Killing Physics & Non-Classical Constructs */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <div className="text-xs font-mono text-slate-500">
                  Heterogeneous Solid-Tumor Eradication Physics
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                  Bystander Membrane Diffusion Matrix
                </h3>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg text-xs">
                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      Uncharged Lipophilic Diffusion (High Bystander)
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700">
                      DXd · MMAE · SN-38 · S-Me-DM4
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Cleaved free warheads carry zero net ionic charge and cross lipid bilayers into adjacent <strong>antigen-negative or HER2-low</strong> tumor cells (explaining T-DXd efficacy in DESTINY-Breast04 HER2-low mBC).
                  </p>
                </div>

                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      Charged Amino-Acid Trapping (Zero Bystander)
                    </span>
                    <span className="font-mono text-[11px] text-slate-600">
                      Lys-SMCC-DM1 · MMAF · pAcF-AS269
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Non-cleavable catabolites retain a charged lysine/cysteine/pAcF residue that cannot passively diffuse across cell membranes—minimizing off-target systemic leak and resisting MDR1 efflux, but sparing antigen-null neighbors.
                  </p>
                </div>

                <div className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      DolaLock® & Co-Conjugated 4+2 Dual Architecture
                    </span>
                    <span className="font-mono text-[11px] text-sky-700">
                      AF-HPA → AF · 4 MMAE + 2 MMAF
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    UpRi releases membrane-permeable AF-HPA that undergoes intracellular esterase locking into charged Auristatin F, while 4+2 co-conjugation delivers both diffusible MMAE and trapped MMAF simultaneously.
                  </p>
                </div>
              </div>

              {/* Quick Launch Non-Classical Conjugates */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg space-y-2.5 text-xs">
                <div className="font-semibold text-slate-900">
                  Test Non-Classical & Next-Gen Payloads in Simulator
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAgentsToRegimen(
                        ["cetuximab-sarotalocan-nirpit", "pembrolizumab"],
                        "Loaded 690 nm Near-Infrared Photoimmunotherapy (Cetuximab Sarotalocan / Akalux) + Pembrolizumab ICD synergy regimen."
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-sky-800 bg-white border border-sky-200 hover:bg-sky-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    + Load 690 nm NIR-PIT (Akalux®)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAgentsToRegimen(
                        ["abbv3373-grm-adc"],
                        "Added ABBV-3373 non-classical Glucocorticoid Receptor Modulator (GRM) ADC to suppress NF-κB/STAT3 tumor inflammation."
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    + Load GRM ADC (ABBV-3373)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectAgentsToRegimen(
                        ["hyp-dual-payload-adc-4plus2"],
                        "Added Co-Conjugated 4+2 Dual-Payload MMAE/MMAF ADC (HCC1954-TDR benchmark) to active formula."
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    + Load 4+2 Dual-Payload ADC
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
              Companion diagnostic milestone: <strong>VENTANA FOLR1 (FOLR1-2.1) RxDx IHC Assay</strong> selects ≥75% PS2+ FRα-positive ovarian tumors for Mirvetuximab Soravtansine (Elahere™).
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MIDD 3-ANALYTE BIOANALYTICS, ORGAN IMPAIRMENT & DDI SIMULATOR */}
      {activeTab === "MIDD_ORGAN_IMPAIRMENT" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left 5 Cols: Organ Function, Weight Capping & Interval Controls */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <div className="text-xs font-mono text-slate-500">
                    Model-Informed Drug Development (MIDD) Clinical Pharmacology
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                    Hepatic / Renal Impairment & Dose-Capping Parameters
                  </h3>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      ADC Construct & Payload Class
                    </label>
                    <select
                      value={middAdcId}
                      onChange={(e) => setMiddAdcId(e.target.value)}
                      className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:border-sky-600"
                    >
                      {ADC_POPPK_BENCHMARKS.map((adc) => (
                        <option key={adc.id} value={adc.id}>
                          {adc.name} ({adc.payloadClass} · {adc.darLabel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Hepatic Function (NCI-ODWG)
                      </label>
                      <select
                        value={hepaticGrade}
                        onChange={(e) =>
                          setHepaticGrade(
                            e.target.value as HepaticFunctionGrade
                          )
                        }
                        className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                      >
                        <option value="NORMAL">Normal Hepatic</option>
                        <option value="MILD_HI">
                          Mild HI (Bili ≤1.5× ULN)
                        </option>
                        <option value="MODERATE_HI">
                          Moderate HI (1.5–3× ULN)
                        </option>
                        <option value="SEVERE_HI">
                          Severe HI (&gt;3× ULN)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Renal Function (CrCL)
                      </label>
                      <select
                        value={renalGrade}
                        onChange={(e) =>
                          setRenalGrade(e.target.value as RenalCrClGrade)
                        }
                        className="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
                      >
                        <option value="NORMAL_GE90">
                          Normal (≥90 mL/min)
                        </option>
                        <option value="MILD_60_89">
                          Mild RI (60–89 mL/min)
                        </option>
                        <option value="MODERATE_30_59">
                          Moderate RI (30–59 mL/min)
                        </option>
                        <option value="SEVERE_LT30">
                          Severe RI (&lt;30 mL/min)
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <div className="flex justify-between text-slate-700 mb-1">
                        <span className="font-medium">Body Weight</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {middWeightKg} kg
                        </span>
                      </div>
                      <input
                        type="range"
                        min={45}
                        max={135}
                        step={1}
                        value={middWeightKg}
                        onChange={(e) =>
                          setMiddWeightKg(Number(e.target.value))
                        }
                        className="w-full accent-sky-600"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Dosing Cycle Interval
                      </label>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {([21, 28] as const).map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setCycleDays(days)}
                            className={`flex-1 py-1 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
                              cycleDays === days
                                ? "bg-white text-slate-900 shadow-xs"
                                : "text-slate-600 hover:text-slate-900"
                            }`}
                          >
                            Q{days / 7}W ({days}d)
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dosing Directive & DDI Readout Box */}
                <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-lg space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      Administered Dose: {middSim.administeredDoseMg} mg
                    </span>
                    <span className="font-mono text-[11px] text-sky-700 font-semibold">
                      {middSim.wasWeightCapped
                        ? `● Capped at ${middSim.effectiveWeightUsedKg} kg BW`
                        : `Linear (${middAdc.referenceDoseMgPerKg} mg/kg)`}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">
                    <strong>Label & Organ Directive:</strong>{" "}
                    {middSim.clinicalDirective}
                  </p>
                  <p className="text-slate-600 leading-relaxed">
                    <strong>CYP450 / Transporter DDI:</strong>{" "}
                    {activeRule.cypDdiMarginSummary}
                  </p>
                  <p className="text-amber-800 leading-relaxed">
                    <strong>Toxicity Watch:</strong>{" "}
                    {middSim.toxicityWatchAlert}
                  </p>
                </div>
              </div>

              {onSyncPatientWeightAndEgfr && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Apply weight & renal CrCL to whole-body Digital Twin
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const mappedEgfr =
                        renalGrade === "NORMAL_GE90"
                          ? 96
                          : renalGrade === "MILD_60_89"
                          ? 74
                          : renalGrade === "MODERATE_30_59"
                          ? 44
                          : 22;
                      onSyncPatientWeightAndEgfr(middWeightKg, mappedEgfr);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Sync Organ Profile to Twin
                  </button>
                </div>
              )}
            </div>

            {/* Right 7 Cols: 3-Analyte Multi-Compartment PK Curve & Quantitative Telemetry */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      Simultaneous 3-Species Bioanalytical Tracking (TAb · Intact ADC · Free Payload)
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                      Multi-Analyte Pharmacokinetic Exposure Trajectory
                    </h3>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-mono">
                    <span className="text-slate-800">
                      ━ Total mAb (mg/L)
                    </span>
                    <span className="text-sky-700">
                      ━ Intact ADC (mg/L)
                    </span>
                    <span className="text-amber-600">
                      ╌ Free Payload (nmol/L)
                    </span>
                  </div>
                </div>

                {/* 4 Quantitative Bioanalytical KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Intact ADC AUC
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                      {middSim.intactAdcAucMgDayL}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        mg·d/L
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Total Antibody AUC
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-slate-900 mt-0.5">
                      {middSim.totalAntibodyAucMgDayL}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        mg·d/L
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      Free Payload C_max
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-amber-700 mt-0.5">
                      {middSim.peakFreePayloadNmolL}
                      <span className="text-[10px] font-normal text-slate-500 ml-1">
                        nM ({middSim.freePayloadFoldVsNormal}×)
                      </span>
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                    <div className="text-[11px] text-slate-500">
                      {middSim.cyp3a4Ic50SafetyMarginFold !== null
                        ? "CYP IC₅₀ Safety Margin"
                        : middSim.hepaticVodRelativeRisk !== null
                        ? "Hepatic VOD Risk"
                        : "Free Payload V_d"}
                    </div>
                    <div className="text-base font-mono font-bold tabular-nums text-sky-700 mt-0.5">
                      {middSim.cyp3a4Ic50SafetyMarginFold !== null
                        ? `>${middSim.cyp3a4Ic50SafetyMarginFold}×`
                        : middSim.hepaticVodRelativeRisk !== null
                        ? `${middSim.hepaticVodRelativeRisk}× RR`
                        : `${middAdc.freePayloadVdL} L`}
                    </div>
                  </div>
                </div>

                {/* Interactive Dual-Axis 3-Analyte SVG Chart */}
                <div className="border border-slate-200 rounded-lg p-3 bg-[#FCFDFF]">
                  <svg
                    viewBox={`0 0 ${svgW} ${svgH}`}
                    className="w-full h-auto cursor-crosshair select-none"
                    onMouseLeave={() => setHoverDay(null)}
                  >
                    {/* Horizontal Gridlines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                      const y = padT + plotH * (1 - frac);
                      return (
                        <g key={frac}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={svgW - padR}
                            y2={y}
                            stroke="#E2E8F0"
                            strokeDasharray={frac === 0 ? undefined : "3 3"}
                          />
                          <text
                            x={padL - 6}
                            y={y + 3}
                            textAnchor="end"
                            className="fill-slate-500 text-[9px] font-mono"
                          >
                            {Math.round(maxAbY * frac)}
                          </text>
                          <text
                            x={svgW - padR + 6}
                            y={y + 3}
                            textAnchor="start"
                            className="fill-amber-700 text-[9px] font-mono"
                          >
                            {(maxFreeY * frac).toFixed(1)}
                          </text>
                        </g>
                      );
                    })}

                    {/* X-Axis Day Ticks */}
                    {middSim.timeSeries
                      .filter((pt) => pt.day % 7 === 0 || pt.day === cycleDays)
                      .map((pt) => (
                        <text
                          key={pt.day}
                          x={xPos(pt.day)}
                          y={svgH - 8}
                          textAnchor="middle"
                          className="fill-slate-500 text-[9px] font-mono"
                        >
                          Day {pt.day}
                        </text>
                      ))}

                    {/* Axis Titles */}
                    <text
                      x={padL}
                      y={11}
                      className="fill-slate-600 text-[9px] font-mono"
                    >
                      mAb / Intact ADC (mg/L)
                    </text>
                    <text
                      x={svgW - padR}
                      y={11}
                      textAnchor="end"
                      className="fill-amber-700 text-[9px] font-mono"
                    >
                      Unconjugated Payload (nmol/L)
                    </text>

                    {/* Curves */}
                    <path
                      d={tabPath}
                      fill="none"
                      stroke="#0F172A"
                      strokeWidth={1.8}
                    />
                    <path
                      d={adcPath}
                      fill="none"
                      stroke="#0284C7"
                      strokeWidth={2.2}
                    />
                    <path
                      d={freePath}
                      fill="none"
                      stroke="#D97706"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                    />

                    {/* Inspected Day Vertical Crosshair */}
                    {inspectedPoint && (
                      <g>
                        <line
                          x1={xPos(inspectedPoint.day)}
                          y1={padT}
                          x2={xPos(inspectedPoint.day)}
                          y2={padT + plotH}
                          stroke="#94A3B8"
                          strokeDasharray="2 2"
                        />
                        <circle
                          cx={xPos(inspectedPoint.day)}
                          cy={yAbPos(inspectedPoint.totalAntibodyMgPerL)}
                          r={3.2}
                          fill="#0F172A"
                        />
                        <circle
                          cx={xPos(inspectedPoint.day)}
                          cy={yAbPos(inspectedPoint.intactAdcMgPerL)}
                          r={3.5}
                          fill="#0284C7"
                        />
                        <circle
                          cx={xPos(inspectedPoint.day)}
                          cy={yFreePos(inspectedPoint.freePayloadNmolPerL)}
                          r={3.5}
                          fill="#D97706"
                        />
                      </g>
                    )}

                    {/* Invisible Day Hover Columns */}
                    {middSim.timeSeries.map((pt) => (
                      <rect
                        key={pt.day}
                        x={xPos(pt.day) - plotW / (cycleDays * 2)}
                        y={padT}
                        width={plotW / cycleDays}
                        height={plotH}
                        fill="transparent"
                        onMouseEnter={() => setHoverDay(pt.day)}
                      />
                    ))}
                  </svg>

                  <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                    <span>
                      Probed Timepoint: <strong>Day {inspectedPoint.day}</strong>
                    </span>
                    <span>
                      Total mAb: <strong>{inspectedPoint.totalAntibodyMgPerL} mg/L</strong> ·
                      Intact ADC: <strong className="text-sky-700">{inspectedPoint.intactAdcMgPerL} mg/L</strong> ·
                      Free Warhead:{" "}
                      <strong className="text-amber-700">
                        {inspectedPoint.freePayloadNmolPerL} nmol/L
                      </strong>
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                MIDD Biomarker Integration: Mass spectrometry tumor antigen quantitation + serial circulating tumor DNA (ctDNA) minimal residual disease kinetics refine Q3W vs Q4W schedule selection.
              </div>
            </div>
          </div>

          {/* Complete Payload-Class Organ Impairment Reference Table */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div>
              <div className="text-xs font-mono text-slate-500">
                Cross-Class Clinical Pharmacology Reference (Hepatic, Renal & CYP450 DDI)
              </div>
              <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                ADC Warhead Class Organ Impairment & Drug-Drug Interaction Matrix
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 font-mono text-[10px]">
                    <th className="py-2 pr-3">PAYLOAD CLASS</th>
                    <th className="py-2 pr-3">REPRESENTATIVE ADCs</th>
                    <th className="py-2 pr-3">FREE PAYLOAD HI Δ (MILD / MOD)</th>
                    <th className="py-2 pr-3">RENAL CrCL IMPACT</th>
                    <th className="py-2 pr-3">CLINICAL DOSING & DDI DIRECTIVE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ORGAN_IMPAIRMENT_ADC_RULES.slice(0, 8).map((r) => (
                    <tr key={r.payloadClass} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                        {r.classLabel}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700">
                        {r.representativeAdcs}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-sky-700 whitespace-nowrap">
                        {r.mildHiFreePayloadMult}× / {r.modHiFreePayloadMult}×
                        {r.intactAdcHiDeltaPct <= -35
                          ? ` (Intact ${r.intactAdcHiDeltaPct}%)`
                          : ""}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {r.mildModRiPkEffect}
                      </td>
                      <td className="py-2.5 text-slate-700">
                        {r.dosingRecommendation}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ALL 6 FDA-APPROVED SOLID-TUMOR ADCs & PHASE III PIPELINE ATLAS */}
      {activeTab === "SOLID_TUMOR_PIPELINE_ATLAS" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="text-xs font-mono text-slate-500">
                Pivotal Trial Benchmarks (EMILIA · KATHERINE · DESTINY · EV-301 · ASCENT · innovaTV 204 · SORAYA · TULIP)
              </div>
              <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                Complete Solid-Tumor Approved ADCs & Advanced Phase III Pipeline Compendium
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  ["ALL", "All Conjugates (15)"],
                  ["FDA Approved Solid-Tumor", "FDA Solid-Tumor (7)"],
                  ["Phase III / Clinical Pipeline", "Phase III Pipeline (5)"],
                  ["NON_CLASSICAL_OTHER", "NIR-PIT · GRM · Dual"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setAdcAtlasFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    adcAtlasFilter === key
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-mono text-[10px]">
                  <th className="py-2 pr-3">CONSTRUCT & STATUS</th>
                  <th className="py-2 pr-3">ANTIGEN · LINKER · DAR</th>
                  <th className="py-2 pr-3">POPPK (CL / Vd)</th>
                  <th className="py-2 pr-3">PIVOTAL TRIAL EFFICACY & SAFETY</th>
                  <th className="py-2 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAdcAtlas.map((adc) => (
                  <tr key={adc.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-slate-900">
                        {adc.name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {adc.approvalCategory}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <div className="font-medium text-slate-800">
                        {adc.targetAntigen}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {adc.linkerType} ·{" "}
                        <span className="font-mono font-semibold text-sky-700">
                          {adc.darLabel}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {adc.bystanderProfile}
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums text-[11px] text-slate-700 whitespace-nowrap">
                      <div>CL: {adc.clearanceLPerDay} L/d</div>
                      <div>V_d: {adc.centralVdL} L</div>
                      <div className="text-slate-500">
                        Free V_d: {adc.freePayloadVdL} L
                      </div>
                    </td>
                    <td className="py-3 pr-3 max-w-md space-y-1">
                      <p className="text-slate-800 leading-snug">
                        {adc.pivotalTrialsSummary}
                      </p>
                      <p className="text-[11px] text-amber-800 leading-snug">
                        AEs: {adc.safetyMonitoringNote}
                      </p>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onSwitchCancerAndAddAgent(
                            adc.defaultCancerId,
                            adc.linkedAgentId,
                            `Loaded ${adc.name} (${adc.darLabel}) into ${adc.defaultCancerId} Digital Twin.`
                          )
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold text-sky-800 bg-sky-50 border border-sky-200 hover:bg-sky-100 rounded-lg transition-colors"
                      >
                        Load into Twin
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
