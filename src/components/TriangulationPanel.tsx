import { useRef, useState } from "react";
import { Download, ExternalLink, Loader2, Scale, Square, Triangle } from "lucide-react";
import { FAMILIES, triangulate, type EvidenceLine, type LineStatus, type Triangulation } from "../research/triangulation";

const PRESETS: [string, string][] = [
  ["osimertinib", "non-small cell lung"],
  ["metformin", "breast cancer"],
  ["aspirin", "colorectal cancer"],
  ["ivermectin", "cancer"],
  ["pembrolizumab", "melanoma"],
  ["curcumin", "cancer"],
];
const SOURCES = [
  ["registry", "ClinicalTrials.gov · randomized trials with results"],
  ["rct-literature", "Europe PMC · randomized trial publications"],
  ["observational", "Europe PMC · observational studies"],
  ["fda-label", "openFDA · label indications"],
  ["opentargets", "Open Targets · curated clinical stage"],
  ["synthesis", "Europe PMC · systematic reviews"],
  ["preprint", "Europe PMC · preprints"],
  ["retracted", "Europe PMC · retractions"],
] as const;

const tone: Record<LineStatus, string> = {
  present: "bg-emerald-400/15 border-emerald-400 text-emerald-200",
  absent: "bg-slate-900 border-slate-700 text-slate-400",
  flag: "bg-amber-400/15 border-amber-400 text-amber-200",
  error: "bg-rose-500/15 border-rose-400 text-rose-200",
};
const word: Record<LineStatus, string> = { present: "Evidence found", absent: "None found", flag: "Flag", error: "Source unavailable" };
const gradeTone: Record<Triangulation["grade"], string> = {
  Converging: "bg-emerald-400 text-slate-950", Partial: "bg-cyan-400 text-slate-950", Thin: "bg-amber-400 text-slate-950", Insufficient: "bg-slate-700 text-slate-100",
};

function idLink(id: string): string | null {
  const [kind, value] = id.includes(":") ? [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)] : ["", id];
  if (/^NCT\d{8}$/.test(id)) return "https://clinicaltrials.gov/study/" + id;
  if (kind === "PMID" && /^\d+$/.test(value)) return "https://pubmed.ncbi.nlm.nih.gov/" + value + "/";
  if (kind === "DOI") return "https://doi.org/" + value;
  if (kind === "SETID") return "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=" + encodeURIComponent(value);
  if (/^CHEMBL\d+$/.test(id)) return "https://platform.opentargets.org/drug/" + id;
  if (kind === "PPR" || kind === "MED") return "https://europepmc.org/article/" + kind + "/" + value;
  return null;
}

// Four independent method families drawn as the corners around one claim.
function TriangulationDiagram({ result }: { result: Triangulation }) {
  const scored = result.families.filter((f) => f.scored);
  const pos = [[90, 40], [310, 40], [310, 200], [90, 200]];
  const fill: Record<LineStatus, string> = { present: "#34d399", absent: "#334155", flag: "#fbbf24", error: "#fb7185" };
  return (
    <svg viewBox="0 0 400 240" className="w-full max-w-md" role="img" aria-label={`${result.independentFamilies} of ${result.scoredFamilies} independent method families contain evidence: ${scored.map((f) => f.label + " " + word[f.status]).join(", ")}`}>
      {scored.map((f, k) => (
        <line key={"l" + f.id} x1={200} y1={120} x2={pos[k][0]} y2={pos[k][1]} stroke={fill[f.status]} strokeWidth={f.status === "present" ? 3 : 1.5} strokeDasharray={f.status === "present" ? "" : "5 4"} />
      ))}
      <circle cx={200} cy={120} r={38} fill="#0e7490" stroke="#67e8f9" strokeWidth={2} />
      <text x={200} y={116} textAnchor="middle" fontSize={12} fill="#fff">Claim</text>
      <text x={200} y={133} textAnchor="middle" fontSize={13} fill="#fff" fontWeight={600}>{result.independentFamilies}/{result.scoredFamilies}</text>
      {scored.map((f, k) => (
        <g key={f.id}>
          <circle cx={pos[k][0]} cy={pos[k][1]} r={14} fill={fill[f.status]} />
          <text x={pos[k][0]} y={pos[k][1] + (k < 2 ? -22 : 30)} textAnchor="middle" fontSize={11} fill="#cbd5e1">{f.label}</text>
        </g>
      ))}
    </svg>
  );
}

export function TriangulationPanel() {
  const [intervention, setIntervention] = useState("osimertinib");
  const [condition, setCondition] = useState("non-small cell lung");
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState<Record<string, EvidenceLine>>({});
  const [result, setResult] = useState<Triangulation | null>(null);
  const [history, setHistory] = useState<Triangulation[]>([]);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);

  const run = async (i = intervention, c = condition) => {
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setIntervention(i); setCondition(c);
    setRunning(true); setError(""); setLive({}); setResult(null);
    try {
      const t = await triangulate(i, c, ctl.signal, (line) => setLive((prev) => ({ ...prev, [line.id]: line })));
      if (ctl.signal.aborted) return;
      setResult(t);
      setHistory((h) => [t, ...h.filter((x) => !(x.query.intervention === t.query.intervention && x.query.condition === t.query.condition))].slice(0, 12));
    } catch (e) {
      if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : "Triangulation failed.");
    } finally {
      if (controller.current === ctl) setRunning(false);
    }
  };
  const cancel = () => { controller.current?.abort(); setRunning(false); };
  const download = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), runs: history }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "oncomatrix-triangulation.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <section id="triangulation" className="mb-12 scroll-mt-24 rounded-2xl bg-slate-950 text-slate-100 p-4 sm:p-7 space-y-6 border border-slate-800 shadow-xl">
      <header>
        <div className="flex items-center gap-2 text-cyan-300 text-xs uppercase tracking-widest font-semibold"><Triangle size={16} /> Research triangulation</div>
        <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight">Do independent methods point the same way?</h2>
        <p className="mt-2 text-sm text-slate-300 max-w-3xl">
          Enter one intervention and one condition. Eight live public sources are queried. A claim is stronger when methods with different biases each contain evidence: randomized trials, observational studies, a regulator's label review and curated clinical development. Systematic reviews, preprints and retractions are shown but never counted as independent support.
        </p>
      </header>

      <form className="flex flex-wrap gap-2 items-end" onSubmit={(e) => { e.preventDefault(); run(); }}>
        <label className="text-xs text-slate-400 flex flex-col gap-1 flex-1 min-w-40">Intervention
          <input value={intervention} onChange={(e) => setIntervention(e.target.value)} maxLength={120} className="bg-slate-900 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-100" />
        </label>
        <label className="text-xs text-slate-400 flex flex-col gap-1 flex-1 min-w-40">Condition
          <input value={condition} onChange={(e) => setCondition(e.target.value)} maxLength={120} className="bg-slate-900 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-100" />
        </label>
        {running
          ? <button type="button" onClick={cancel} className="rounded-lg border border-slate-600 px-4 py-2 text-sm flex items-center gap-2"><Square size={14} /> Cancel</button>
          : <button type="submit" className="rounded-lg bg-cyan-400 text-slate-950 font-semibold px-4 py-2 text-sm flex items-center gap-2"><Scale size={15} /> Triangulate</button>}
      </form>
      <div className="flex flex-wrap gap-2" aria-label="Example claims">
        {PRESETS.map(([i, c]) => (
          <button key={i + c} type="button" disabled={running} onClick={() => run(i, c)} className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300 disabled:opacity-50">{i} · {c}</button>
        ))}
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}

      {(running || result) && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col items-center gap-3">
            {result ? (
              <>
                <span className={"rounded-full px-3 py-1 text-sm font-semibold " + gradeTone[result.grade]}>{result.grade}</span>
                <TriangulationDiagram result={result} />
                <p className="text-xs text-slate-400 text-center">{result.query.intervention} · {result.query.condition} · fetched {new Date(result.fetchedAt).toLocaleString()}</p>
              </>
            ) : (
              <div className="py-10 text-center text-sm text-slate-300"><Loader2 className="mx-auto animate-spin mb-3" /> Querying sources: {Object.keys(live).length} of {SOURCES.length} returned</div>
            )}
          </div>
          <div className="space-y-2" aria-live="polite">
            {SOURCES.map(([id, label]) => {
              const l = live[id] || result?.lines.find((x) => x.id === id);
              return (
                <div key={id} className={"rounded-lg border p-3 transition-colors " + (l ? tone[l.status] : "bg-slate-900 border-slate-800 text-slate-500")}>
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="font-semibold">{label}</span>
                    <span className="flex items-center gap-1 whitespace-nowrap">{l ? <>{word[l.status]}{l.status !== "error" && <span className="tabular-nums">· {l.count.toLocaleString()}</span>}</> : <><Loader2 size={12} className="animate-spin" /> waiting</>}</span>
                  </div>
                  {l && (
                    <>
                      <p className="text-xs mt-1 text-slate-300">{l.detail}</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                        <a href={l.url} target="_blank" rel="noreferrer" className="text-xs underline text-cyan-300 flex items-center gap-1">Open search <ExternalLink size={11} /></a>
                        {l.ids.slice(0, 5).map((x) => { const u = idLink(x); return u ? <a key={x} href={u} target="_blank" rel="noreferrer" className="text-xs text-cyan-200 underline">{x}</a> : <span key={x} className="text-xs text-slate-400">{x}</span>; })}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {result && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-amber-500/40 bg-amber-400/5 p-4">
            <h3 className="font-semibold text-sm text-amber-200">Conflicts and warnings</h3>
            {result.conflicts.length ? <ul className="mt-2 space-y-2 text-sm text-slate-200 list-disc pl-5">{result.conflicts.map((c) => <li key={c}>{c}</li>)}</ul> : <p className="mt-2 text-sm text-slate-400">No automatic conflict rule fired. That does not mean the sources agree on effect size.</p>}
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h3 className="font-semibold text-sm">How to read this</h3>
            <ul className="mt-2 space-y-2 text-sm text-slate-300 list-disc pl-5">{result.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        </div>
      )}

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div><h3 className="font-semibold text-sm">Triangulation matrix</h3><p className="text-xs text-slate-400">Claims checked this session. Click a row to rerun it with fresh data.</p></div>
            <button type="button" onClick={download} className="rounded-lg border border-slate-700 px-3 py-2 text-xs flex items-center gap-2"><Download size={13} /> Download runs (JSON)</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="text-slate-400 text-left"><th className="py-2 pr-3">Claim</th><th className="py-2 pr-3">Grade</th>{FAMILIES.map((f) => <th key={f.id} className="py-2 px-1 font-medium" title={f.note}>{f.label}{!f.scored && " *"}</th>)}</tr></thead>
              <tbody>
                {history.map((t) => (
                  <tr key={t.query.intervention + t.query.condition} className="border-t border-slate-800 cursor-pointer hover:bg-slate-800/50" onClick={() => !running && run(t.query.intervention, t.query.condition)}>
                    <td className="py-2 pr-3 text-slate-200 whitespace-nowrap">{t.query.intervention} · {t.query.condition}</td>
                    <td className="py-2 pr-3"><span className={"rounded px-2 py-0.5 font-semibold " + gradeTone[t.grade]}>{t.grade}</span></td>
                    {t.families.map((f) => <td key={f.id} className="py-2 px-1"><span className={"block rounded border px-2 py-1 text-center " + tone[f.status]}>{word[f.status]}</span></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500">* Shown for context only; not counted as independent support.</p>
        </div>
      )}

      <p className="text-xs text-slate-500">Public metadata only. Evidence presence is not a finding of benefit, and nothing here is medical or treatment advice. Metformin, for example, has randomized trials in breast cancer, and the largest one was negative.</p>
    </section>
  );
}
