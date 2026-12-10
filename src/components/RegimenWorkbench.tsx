import { useCallback, useEffect, useMemo, useState } from "react";
import { Beaker, Download, FlaskConical, Microscope, Save, Send } from "lucide-react";
import { PAN_CANCER_ATLAS, THERAPEUTIC_AGENTS } from "../data/oncologyAtlas";
import { runOncologySimulation } from "../engine/tumorSimulator";
import type { CancerTypeProfile, Cyp3a4Phenotype, DosingStrategy, PathwayKey, PatientDigitalTwin, SimulationSummary, TherapeuticAgent } from "../types/oncology";
import { VirtualLabBench, buildCustomConstructAgent, type CustomLabConstructConfig, type LabPresetScenario } from "./VirtualLabBench";
import { OutcomeTrajectoryChart } from "./OutcomeTrajectoryChart";
import { SynergyAndDosingPanel } from "./SynergyAndDosingPanel";
import { PathwayNetworkCanvas } from "./PathwayNetworkCanvas";
import { AutomatedFormulaCreatorPanel } from "./AutomatedFormulaCreatorPanel";
import { LiveDatabasesSection } from "./LiveDatabasesSection";
import { QuantitativePharmacologySection } from "./QuantitativePharmacologySection";
import { RegulatoryStrategySection } from "./RegulatoryStrategySection";
import { sendFormulaToLab, slideForCancer } from "../lab/labBridge";
import { getRuntime } from "../science/runtime";
import { save } from "./ScienceCollectiveSection";

const STRATS: Array<[DosingStrategy, string]> = [["SEQUENTIAL_EVOLUTIONARY_TRAP", "Sequential trap"], ["ADAPTIVE_GATENBY", "Adaptive"], ["METRONOMIC_FRACTIONATED", "Metronomic"], ["MTD_CONTINUOUS", "Continuous MTD"]];
const RUNS_KEY = "onco.workbench.runs.v1";
interface RunRecord { id: string; at: string; cancerId: string; cancerName: string; agentIds: string[]; label: string; strategy: DosingStrategy; pfs: number; volumeReductionPct: number; crPct: number; orrPct: number; tox: number; ci: number; coverage: number; ti: number; resistantPct: number; twin: PatientDigitalTwin }

const BASE_TWIN: PatientDigitalTwin = { age: 58, weightKg: 72, heightCm: 173, egfrMlMin: 86, cyp3a4Phenotype: "NORMAL", initialTumorVolumeCm3: 16.4, tmbMutPerMb: 9.4, hypoxiaFractionPct: 32, priorLinesOfTherapy: 1 };
const short = (a: { name: string }) => a.name.split(" (")[0];

export function RegimenWorkbench() {
  const [cancerIdx, setCancerIdx] = useState(0);
  const cancer: CancerTypeProfile = PAN_CANCER_ATLAS[cancerIdx];
  const [agentIds, setAgentIds] = useState<string[]>(["osimertinib", "pembrolizumab", "artesunate"]);
  const [strategy, setStrategy] = useState<DosingStrategy>("ADAPTIVE_GATENBY");
  const [twin, setTwin] = useState<PatientDigitalTwin>({ ...BASE_TWIN, tmbMutPerMb: PAN_CANCER_ATLAS[0].baselineTmb, hypoxiaFractionPct: PAN_CANCER_ATLAS[0].baselineHypoxiaPct });
  const [custom, setCustom] = useState<CustomLabConstructConfig>({ enabled: false, name: "LAB-EXP-01 Custom Construct", archetype: "ADC_BYSTANDER", primaryPathway: "rtkRas", secondaryPathway: "metabolismFerroptosis", ec50MicroMolar: 0.032, bbbPenetration: 0.72, toxicityLoad: 0.11, primaryToxicityOrgan: "HEMATOLOGIC", immunogenicBoost: 0.24 });
  const [pinned, setPinned] = useState<SimulationSummary | null>(null);
  const [pinnedLabel, setPinnedLabel] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [runs, setRuns] = useState<RunRecord[]>(() => { try { return JSON.parse(localStorage.getItem(RUNS_KEY) || "[]") as RunRecord[]; } catch { return []; } });
  useEffect(() => { try { localStorage.setItem(RUNS_KEY, JSON.stringify(runs.slice(0, 80))); } catch { /* storage blocked */ } }, [runs]);

  const customAgent = useMemo(() => buildCustomConstructAgent(custom), [custom]);
  const agents: TherapeuticAgent[] = useMemo(() => {
    const list = agentIds.map((id) => THERAPEUTIC_AGENTS.find((a) => a.id === id)).filter((a): a is TherapeuticAgent => !!a);
    return custom.enabled ? [...list.slice(0, 4), customAgent] : list;
  }, [agentIds, custom.enabled, customAgent]);
  const sim = useMemo(() => runOncologySimulation(cancer, agents, twin, strategy), [cancer, agents, twin, strategy]);
  const label = agents.map(short).join(" + ") || "No active agents";

  const selectCancer = useCallback((idx: number) => {
    const c = PAN_CANCER_ATLAS[idx];
    setCancerIdx(idx);
    setTwin((t) => ({ ...t, tmbMutPerMb: c.baselineTmb, hypoxiaFractionPct: c.baselineHypoxiaPct }));
  }, []);
  const say = (m: string) => setNotice(m);
  const toggleAgent = (id: string) => setAgentIds((prev) => (prev.includes(id) ? (prev.length > 1 || custom.enabled ? prev.filter((x) => x !== id) : prev) : prev.length >= 5 ? [...prev.slice(1), id] : [...prev, id]));
  const applyPreset = (p: LabPresetScenario) => {
    if (p.cancerId) { const i = PAN_CANCER_ATLAS.findIndex((c) => c.id === p.cancerId); if (i >= 0) setCancerIdx(i); }
    if (p.strategy) setStrategy(p.strategy);
    setTwin((t) => ({ ...t, initialTumorVolumeCm3: p.volumeCm3, hypoxiaFractionPct: p.hypoxiaPct, tmbMutPerMb: p.tmbMutPerMb, priorLinesOfTherapy: p.priorLines, egfrMlMin: p.egfrMlMin, cyp3a4Phenotype: p.cyp3a4 }));
    say(`Applied preset: ${p.label}.`);
  };
  const resetLab = () => { setTwin({ ...BASE_TWIN, tmbMutPerMb: cancer.baselineTmb, hypoxiaFractionPct: cancer.baselineHypoxiaPct }); setCustom((c) => ({ ...c, enabled: false })); say("Patient and tumor conditions reset to the cancer's baseline."); };
  const record = () => {
    const r: RunRecord = { id: `RUN-${Date.now().toString(36).toUpperCase()}`, at: new Date().toISOString(), cancerId: cancer.id, cancerName: cancer.name, agentIds: agents.map((a) => a.id), label, strategy, pfs: sim.medianPfsDays, volumeReductionPct: sim.volumeReductionPct, crPct: sim.completeReversalProbabilityPct, orrPct: sim.objectiveResponseRatePct, tox: sim.peakToxicityGrade, ci: sim.meanCombinationIndex, coverage: sim.pathwayCoveragePct, ti: sim.therapeuticIndexScore, resistantPct: sim.resistantCloneFractionEndPct, twin };
    setRuns((p) => [r, ...p]);
    say(`Recorded ${r.id}.`);
  };
  const exportRuns = () => {
    const head = ["id", "recorded_at", "cancer", "regimen", "strategy", "median_pfs_days", "volume_reduction_pct", "complete_reversal_pct", "orr_pct", "peak_ctcae", "mean_ci", "pathway_coverage_pct", "therapeutic_index", "resistant_clone_pct", "tumor_volume_cm3", "tmb", "hypoxia_pct", "egfr", "cyp3a4"];
    const rows = runs.map((r) => [r.id, r.at, r.cancerName, r.label, r.strategy, r.pfs, r.volumeReductionPct, r.crPct, r.orrPct, r.tox, r.ci, r.coverage, r.ti, r.resistantPct, r.twin.initialTumorVolumeCm3, r.twin.tmbMutPerMb, r.twin.hypoxiaFractionPct, r.twin.egfrMlMin, r.twin.cyp3a4Phenotype]);
    save("oncomatrix-workbench-runs.csv", [head, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
  };
  const toCollective = async (vs: "champion" | "untreated") => {
    const ids = agents.filter((a) => !a.isCustom && THERAPEUTIC_AGENTS.some((t) => t.id === a.id)).map((a) => a.id);
    if (!ids.length) return say("The custom construct cannot be sent: the collective only tests agents with published parameters.");
    const rt = await getRuntime();
    const ch = rt.col.s.frontier[cancer.id];
    if (vs === "champion" && !ch) return say("The collective is still seeding champions. Try again in a few seconds.");
    try {
      const h = rt.col.submitIdea({ cancerId: cancer.id, a: { agentIds: ids, strategy }, b: vs === "champion" ? { agentIds: ch!.agentIds, strategy: ch!.strategy } : { agentIds: [], strategy: "MTD_CONTINUOUS" }, by: "Workbench", note: `Workbench regimen vs ${vs}.` });
      say(`Preregistered ${h.id} in the science collective (${h.status}). Follow it in the Science section or ask the Science Chat about ${h.id}.${agents.some((a) => a.isCustom) ? " The custom construct was left out." : ""}`);
    } catch (e) { say(e instanceof Error ? e.message : String(e)); }
  };
  const findForPathway = (key: PathwayKey) => {
    const best = THERAPEUTIC_AGENTS.filter((a) => !agentIds.includes(a.id) && a.category !== "EXPLORATORY_HYPOTHETICAL").sort((a, b) => (b.pathwayWeights[key] ?? 0) - (a.pathwayWeights[key] ?? 0))[0];
    if (!best) return;
    toggleAgent(best.id);
    say(`Added ${short(best)}, the strongest non-hypothetical agent on the ${key} axis (weight ${(best.pathwayWeights[key] ?? 0).toFixed(2)}).`);
  };
  const matchInterventions = (names: string[]) => {
    const hits = THERAPEUTIC_AGENTS.filter((a) => names.some((n) => { const k = n.toLowerCase().split(/[ (/,]/)[0]; return k.length > 4 && a.name.toLowerCase().includes(k); }));
    if (!hits.length) return say(`None of the trial interventions (${names.slice(0, 4).join(", ")}) match an engine agent.`);
    setAgentIds(hits.slice(0, 5).map((a) => a.id));
    say(`Loaded trial interventions into the regimen: ${hits.slice(0, 5).map(short).join(", ")}.`);
  };

  return (
    <section id="experiment-sim" className="space-y-5 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600"><Beaker size={15} /> Regimen workbench</div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">Design a regimen, simulate it, then send it to the bench or the collective</h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">Every number below comes from the tumor engine running a 160-member Monte Carlo cohort for one virtual patient. Change the patient, tumor, agents or schedule and it recomputes.</p>
        </div>
        <div className="flex flex-wrap gap-2 self-start">
          <select value={cancerIdx} onChange={(e) => selectCancer(Number(e.target.value))} aria-label="Cancer type" className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900">
            {PAN_CANCER_ATLAS.map((c, i) => <option key={c.id} value={i}>{c.name.split(" (")[0]}</option>)}
          </select>
          <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg">
            {STRATS.map(([k, l]) => <button key={k} type="button" onClick={() => setStrategy(k)} aria-pressed={strategy === k} className={"px-2.5 py-1.5 text-xs rounded-md " + (strategy === k ? "bg-white text-slate-900" : "text-slate-600")}>{l}</button>)}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-900 font-semibold mr-2">{label}</span>
        <span className="text-xs font-mono text-slate-500 mr-auto">PFS {sim.medianPfsDays} d · volume {sim.volumeReductionPct.toFixed(1)}% · CR {sim.completeReversalProbabilityPct.toFixed(1)}% · CTCAE {sim.peakToxicityGrade.toFixed(2)}</span>
        <button type="button" onClick={() => { const r = sendFormulaToLab({ label, agents, slide: slideForCancer(cancer.name) }); if (!r.ok) say("No agent in this regimen has a mechanism analog on the live bench."); }} className="px-3 py-2 text-xs font-semibold rounded-lg bg-sky-700 text-white flex items-center gap-1.5"><Microscope size={14} /> Run on live bench</button>
        <button type="button" onClick={() => void toCollective("champion")} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-800 flex items-center gap-1.5"><Send size={14} /> Trial vs champion</button>
        <button type="button" onClick={() => void toCollective("untreated")} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-800 flex items-center gap-1.5"><FlaskConical size={14} /> Trial vs untreated</button>
        <button type="button" onClick={record} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-800 flex items-center gap-1.5"><Save size={14} /> Record run</button>
        {notice && <p className="basis-full text-xs text-slate-600" role="status">{notice}</p>}
      </div>

      <VirtualLabBench
        volumeCm3={twin.initialTumorVolumeCm3} onVolumeChange={(v) => setTwin((t) => ({ ...t, initialTumorVolumeCm3: v }))}
        hypoxiaPct={twin.hypoxiaFractionPct} onHypoxiaChange={(v) => setTwin((t) => ({ ...t, hypoxiaFractionPct: v }))}
        tmbMutPerMb={twin.tmbMutPerMb} onTmbChange={(v) => setTwin((t) => ({ ...t, tmbMutPerMb: v }))}
        priorLines={twin.priorLinesOfTherapy} onPriorLinesChange={(v) => setTwin((t) => ({ ...t, priorLinesOfTherapy: v }))}
        egfrMlMin={twin.egfrMlMin} onEgfrChange={(v) => setTwin((t) => ({ ...t, egfrMlMin: v }))}
        cyp3a4={twin.cyp3a4Phenotype} onCyp3a4Change={(v: Cyp3a4Phenotype) => setTwin((t) => ({ ...t, cyp3a4Phenotype: v }))}
        customConfig={custom} onCustomConfigChange={setCustom}
        availableAgents={THERAPEUTIC_AGENTS} activeAgentIds={agentIds} onToggleAgent={toggleAgent}
        activeSimulation={sim} pinnedBaseline={pinned} pinnedLabel={pinnedLabel}
        onPinBaseline={() => { setPinned(sim); setPinnedLabel(`${cancer.name.split(" (")[0]} · ${label}`); }}
        onClearBaseline={() => { setPinned(null); setPinnedLabel(null); }}
        onApplyPreset={applyPreset} onResetLab={resetLab}
      />
      <OutcomeTrajectoryChart simulation={sim} baselineSimulation={pinned} cancerName={cancer.name} />
      <div className="grid xl:grid-cols-2 gap-5">
        <SynergyAndDosingPanel selectedAgents={agents} simulation={sim} patient={twin} onUpdatePatient={setTwin} strategy={strategy} onChangeStrategy={setStrategy} />
        <PathwayNetworkCanvas cancer={cancer} postTreatmentPathways={sim.postTreatmentPathways} selectedAgents={agents} meanCi={sim.meanCombinationIndex} pathwayCoveragePct={sim.pathwayCoveragePct} onSelectPathwayFilter={findForPathway} />
      </div>
      <AutomatedFormulaCreatorPanel cancer={cancer} allAgents={THERAPEUTIC_AGENTS} patient={twin} savedFormulas={runs.filter((r) => r.cancerId === cancer.id).slice(0, 6).map((r) => ({ id: r.id, label: r.label, agentIds: r.agentIds.filter((id) => THERAPEUTIC_AGENTS.some((a) => a.id === id)) }))}
        onApplyCandidate={(ids, strat, l) => { setAgentIds(ids.slice(0, 5)); setStrategy(strat); say(`Loaded ${l} into the regimen.`); }} />

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">Recorded runs ({runs.length})</h3><div className="flex gap-2"><button type="button" onClick={exportRuns} disabled={!runs.length} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-800 flex items-center gap-1 disabled:opacity-50"><Download size={13} /> CSV</button><button type="button" onClick={() => setRuns([])} disabled={!runs.length} className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-800 disabled:opacity-50">Clear</button></div></div>
        <div className="overflow-x-auto mt-2">
          <table className="w-full text-xs"><thead className="text-left text-slate-500"><tr><th className="py-1 pr-3 font-medium">Run</th><th className="pr-3 font-medium">Cancer</th><th className="pr-3 font-medium">Regimen</th><th className="pr-3 font-medium text-right">PFS d</th><th className="pr-3 font-medium text-right">Vol %</th><th className="pr-3 font-medium text-right">CTCAE</th><th className="font-medium"></th></tr></thead>
            <tbody>{runs.slice(0, 20).map((r) => <tr key={r.id} className="border-t border-slate-100"><td className="py-1.5 pr-3 font-mono">{r.id}</td><td className="pr-3">{r.cancerName.split(" (")[0]}</td><td className="pr-3 text-slate-600">{r.label} · {r.strategy.toLowerCase().replace(/_/g, " ")}</td><td className="pr-3 text-right font-mono">{r.pfs}</td><td className="pr-3 text-right font-mono">{r.volumeReductionPct.toFixed(1)}</td><td className="pr-3 text-right font-mono">{r.tox.toFixed(2)}</td><td><button type="button" onClick={() => { const i = PAN_CANCER_ATLAS.findIndex((c) => c.id === r.cancerId); if (i >= 0) setCancerIdx(i); setAgentIds(r.agentIds.filter((id) => THERAPEUTIC_AGENTS.some((a) => a.id === id))); setStrategy(r.strategy); setTwin(r.twin); say(`Replayed ${r.id}.`); }} className="text-sky-600 hover:underline">Replay</button></td></tr>)}</tbody>
          </table>
          {!runs.length && <p className="text-xs text-slate-500 mt-2">Use “Record run” to save the current simulation. Runs stay in this browser and export to CSV.</p>}
        </div>
      </div>

      <LiveDatabasesSection cancer={cancer} activeAgentNames={agents.map((a) => a.name)} onApplyGenomicGeneToTwin={(g) => { setTwin((t) => ({ ...t, syncedGenomicSymbol: g.symbol })); say(`Linked ${g.symbol} (${g.name}) to the virtual patient.`); }} onMatchTrialInterventions={matchInterventions} />
      <QuantitativePharmacologySection patientWeightKg={twin.weightKg} patientEgfrMlMin={twin.egfrMlMin}
        onSyncTumorVolumeCm3={(v) => { setTwin((t) => ({ ...t, initialTumorVolumeCm3: v })); say(`Tumor volume set to ${v.toFixed(1)} cm³.`); }}
        onSyncPatientWeightAndEgfr={(w, e) => setTwin((t) => ({ ...t, weightKg: w, egfrMlMin: e }))}
        onSelectAgentsToRegimen={(ids, n) => { setAgentIds(ids.slice(0, 5)); say(n); }}
        onSwitchCancerAndAddAgent={(cid, aid, n) => { const i = PAN_CANCER_ATLAS.findIndex((c) => c.id === cid); if (i >= 0) selectCancer(i); setAgentIds((p) => (p.includes(aid) ? p : [...p.slice(-4), aid])); say(n); }} />
      <RegulatoryStrategySection onSimulateRegulatoryCase={(cid, ids, n) => { const i = PAN_CANCER_ATLAS.findIndex((c) => c.id === cid); if (i >= 0) selectCancer(i); setAgentIds(ids.slice(0, 5)); say(n); document.getElementById("experiment-sim")?.scrollIntoView({ behavior: "smooth" }); }} />
    </section>
  );
}
