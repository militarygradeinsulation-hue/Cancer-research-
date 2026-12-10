import { useEffect, useMemo, useState } from "react";
import { Atom, Download, FileText, Pause, Play, ShieldAlert, Trophy, Users } from "lucide-react";
import { Collective, compactState, emptyState, mergeStates, paperTier, regimenLabel, TEAMS, type Hyp, type State, type Status, type TeamId } from "../science/collective";
import { WorkerPool } from "../science/pool";
import { buildManuscript, toHtml, toLatex, toMarkdown } from "../science/paper";
import { cancerById, ENDPOINT_LABEL } from "../science/trial";
import { sendFormulaToLab, slideForCancer } from "../lab/labBridge";
import { agentById } from "../science/trial";

const KEY = "onco.science.v1";
const STATUS_ORDER: Status[] = ["preregistered", "testing", "challenging", "supported", "fragile", "inconclusive", "refuted"];
const STATUS_STYLE: Record<Status, string> = {
  preregistered: "text-slate-600 border-slate-200",
  testing: "text-cyan-600 border-cyan-500",
  challenging: "text-rose-600 border-rose-500",
  supported: "text-sky-600 border-sky-500",
  fragile: "text-amber-600 border-amber-500",
  inconclusive: "text-slate-500 border-slate-300",
  refuted: "text-slate-500 border-slate-200",
};

let singleton: { col: Collective; pool: WorkerPool } | null = null;
function loadLocal(): State | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? (JSON.parse(s) as State) : null;
  } catch {
    return null;
  }
}
function save(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function ScienceCollectiveSection() {
  const [, setTick] = useState(0);
  const [running, setRunning] = useState(true);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const [ready, setReady] = useState(!!singleton);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!singleton) {
        const [ci, ledger] = await Promise.all([
          fetch(import.meta.env.BASE_URL + "research/science.json", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<State>) : null)).catch(() => null),
          fetch(import.meta.env.BASE_URL + "research/latest.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => (d?.evidence ?? []).map((e: { id: string; title: string; url: string }) => ({ id: e.id, title: e.title, url: e.url }))).catch(() => []),
        ]);
        if (cancelled) return;
        let state = loadLocal() ?? emptyState();
        if (ci && ci.version === 1) state = mergeStates(state, ci);
        const pool = new WorkerPool();
        singleton = { pool, col: new Collective({ exec: pool.run, source: "web", state, ledger, pace: 250, n: 40 }) };
        void singleton.col.start();
      }
      setReady(true);
    })();
    const iv = window.setInterval(() => setTick((t) => t + 1), 800);
    const sv = window.setInterval(() => {
      if (!singleton) return;
      try { localStorage.setItem(KEY, JSON.stringify(compactState(singleton.col.s, 250))); } catch { /* storage full or blocked */ }
    }, 10000);
    return () => { cancelled = true; window.clearInterval(iv); window.clearInterval(sv); };
  }, []);

  const col = singleton?.col, pool = singleton?.pool, s = col?.s;
  const hyps = s?.hyps ?? [];
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const h of hyps) c[h.status] = (c[h.status] ?? 0) + 1;
    return c;
  }, [hyps, col?.version]);
  const papers = hyps.filter((h) => paperTier(h));
  const shown = hyps.filter((h) => (filter === "all" || h.status === filter) && (h.statement + " " + h.id + " " + (cancerById(h.cancerId)?.name ?? "")).toLowerCase().includes(q.toLowerCase())).slice(0, 80);
  const v = s?.validation;

  const toggle = () => {
    if (!col) return;
    if (running) { col.stop(); setRunning(false); } else { setRunning(true); void col.start(); }
  };
  const download = (h: Hyp, kind: "md" | "tex" | "html") => {
    if (!s) return;
    const m = buildManuscript(h, s);
    if (!m) return;
    if (kind === "md") save(`${h.id}.md`, toMarkdown(m), "text/markdown");
    else if (kind === "tex") save(`${h.id}.tex`, toLatex(m), "application/x-tex");
    else { const w = window.open(URL.createObjectURL(new Blob([toHtml(m)], { type: "text/html" })), "_blank"); if (!w) save(`${h.id}.html`, toHtml(m), "text/html"); }
  };
  const downloadAll = () => {
    if (!s) return;
    save(`oncomatrix-papers-${new Date().toISOString().slice(0, 10)}.md`, papers.map((h) => buildManuscript(h, s)).filter(Boolean).map((m) => toMarkdown(m!)).join("\n\n---\n\n"), "text/markdown");
  };

  const stats: Array<[string, string]> = [
    ["Parallel workers", String(pool?.size || 1)],
    ["In-silico trials", (s?.counters.trials ?? 0).toLocaleString()],
    ["Virtual patients", (s?.counters.patients ?? 0).toLocaleString()],
    ["Hypotheses", hyps.length.toLocaleString()],
    ["Findings / preprints", `${counts.supported ?? 0} / ${papers.length - (counts.supported ?? 0)}`],
    ["Model credibility", v ? `${v.credibility} (ρ=${v.rho.toFixed(2)})` : "validating…"],
  ];

  return (
    <section id="science-collective" className="space-y-5 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600"><Atom size={15} /> Autonomous science collective</div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">Nine teams observing, hypothesizing, testing and challenging in parallel</h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">Every hypothesis is preregistered, tested as a paired virtual-patient trial on the tumor engine, corrected for multiple testing, then attacked by a red team. Only survivors become findings with downloadable manuscripts. The model-validation team checks the engine against published phase II/III trials, and every paper reports that result.</p>
        </div>
        <div className="flex flex-wrap gap-2 self-start">
          <button type="button" onClick={toggle} className="px-3 py-2 text-xs font-semibold rounded-lg bg-sky-700 text-white flex items-center gap-1.5">{running ? <Pause size={14} /> : <Play size={14} />} {running ? "Pause collective" : "Resume collective"}</button>
          <button type="button" onClick={downloadAll} disabled={!papers.length} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-800 flex items-center gap-1.5 disabled:opacity-50"><Download size={14} /> All papers (.md)</button>
          <button type="button" onClick={() => s && save("oncomatrix-science-registry.json", JSON.stringify(s, null, 1), "application/json")} className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 text-slate-800 flex items-center gap-1.5"><Download size={14} /> Registry (.json)</button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {stats.map(([k, val]) => (
          <div key={k} className="bg-white border border-slate-200 rounded-xl p-3"><div className="text-xl font-semibold font-mono tabular-nums text-slate-900 truncate">{val}</div><div className="text-xs text-slate-500 mt-0.5">{k}</div></div>
        ))}
      </div>

      {v?.credibility === "low" && (
        <div className="flex gap-3 rounded-xl border border-amber-500 bg-amber-50 p-3 text-sm text-slate-800">
          <ShieldAlert size={18} className="text-amber-600 shrink-0 mt-0.5" />
          <p><strong className="text-amber-700">The engine does not yet reproduce published trial results well</strong> (Spearman ρ={v.rho.toFixed(2)} across {v.cases.length} trials). Robust in-model results are therefore issued as model-limited preprints, not findings. Calibrating the engine with real dose–response and outcome data is the highest-value next step.</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {STATUS_ORDER.map((st) => (
          <button key={st} type="button" onClick={() => setFilter(filter === st ? "all" : st)} aria-pressed={filter === st} className={"px-3 py-1.5 rounded-lg border text-xs font-mono " + STATUS_STYLE[st] + (filter === st ? " bg-slate-100" : " bg-white")}>
            {st} {counts[st] ?? 0}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {TEAMS.map((t) => {
          const mine = hyps.filter((h) => h.team === t.id);
          return (
            <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-3.5" style={{ borderLeft: `3px solid ${t.color}` }}>
              <div className="flex items-baseline justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><Users size={13} style={{ color: t.color }} /> {t.name}</h3><span className="text-xs font-mono text-slate-500">{mine.length ? `${mine.filter((h) => h.status === "supported").length}/${mine.length}` : ""}</span></div>
              <p className="text-xs text-slate-500 mt-0.5">{t.focus}</p>
              <p className="text-xs text-slate-800 mt-2 min-h-8">{!ready ? "Loading…" : col?.busy[t.id as TeamId] ?? (running ? "Planning next study" : "Paused")}</p>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900">Live lab notebook</h3>
          <ol className="mt-2 space-y-1.5 max-h-96 overflow-auto text-xs">
            {(s?.events ?? []).slice(0, 60).map((e, i) => {
              const t = TEAMS.find((x) => x.id === e.team);
              return <li key={e.at + i} className="leading-snug"><span className="font-mono text-slate-400">{e.at.slice(11, 19)}</span> <span style={{ color: t?.color }} className="font-semibold">{t?.name}</span> <span className="text-slate-700">{e.text}</span></li>;
            })}
          </ol>
        </div>
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><Trophy size={14} className="text-sky-600" /> Frontier: best regimen per cancer</h3>
          <p className="text-xs text-slate-500">A champion changes only when a challenger passes replication, sensitivity, specificity, safety and multiplicity checks. While model credibility is low, this is an in-model frontier.</p>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500"><tr><th className="py-1 pr-3 font-medium">Cancer</th><th className="pr-3 font-medium">Champion regimen</th><th className="pr-3 font-medium text-right">Score</th><th className="font-medium text-right">Upgrades</th></tr></thead>
              <tbody>
                {Object.values(s?.frontier ?? {}).map((c) => (
                  <tr key={c.cancerId} className="border-t border-slate-100 align-top"><td className="py-1.5 pr-3 text-slate-800">{cancerById(c.cancerId)?.name.split(" (")[0]}</td><td className="pr-3 text-slate-600">{regimenLabel({ agentIds: c.agentIds, strategy: c.strategy })}</td><td className="pr-3 text-right font-mono text-slate-900">{c.score.toFixed(1)}</td><td className="text-right font-mono">{c.history.length - 1}</td></tr>
                ))}
              </tbody>
            </table>
            {!Object.keys(s?.frontier ?? {}).length && <p className="text-xs text-slate-500 mt-2">Seeding baselines…</p>}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5"><FileText size={14} className="text-sky-600" /> Manuscripts</h3>
        <p className="text-xs text-slate-500">Findings passed every challenge. Model-limited preprints passed all statistical and robustness challenges, but the engine's validation is weak.</p>
        <div className="mt-3 space-y-2 max-h-[30rem] overflow-auto">
          {papers.slice(0, 40).map((h) => (
            <article key={h.id} className="border border-slate-200 rounded-lg p-3">
              <div className="flex flex-wrap items-center gap-2 text-xs"><span className={"px-2 py-0.5 rounded border font-mono " + (h.status === "supported" ? STATUS_STYLE.supported : STATUS_STYLE.fragile)}>{paperTier(h) === "finding" ? "finding" : "model-limited preprint"}</span><span className="font-mono text-slate-500">{h.id}</span><span className="text-slate-500">{cancerById(h.cancerId)?.name}</span><span className="text-slate-500">p={h.p?.toPrecision(2)} · q={h.q}</span></div>
              <p className="text-sm text-slate-900 mt-1.5">{h.statement}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                {(["md", "tex", "html"] as const).map((k) => <button key={k} type="button" onClick={() => download(h, k)} className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 text-slate-800 hover:border-sky-500">{k === "md" ? "Markdown" : k === "tex" ? "LaTeX" : "Print / PDF"}</button>)}
                <button type="button" onClick={() => sendFormulaToLab({ code: h.id.slice(-8), label: h.statement.slice(0, 100), agents: h.a.agentIds.map((id) => agentById(id)!).filter(Boolean), slide: slideForCancer(cancerById(h.cancerId)?.name ?? "") })} className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 text-slate-800 hover:border-sky-500">Send to live bench</button>
              </div>
            </article>
          ))}
          {!papers.length && <p className="text-xs text-slate-500">No hypothesis has survived the battery yet. Most hypotheses are refuted, which is expected.</p>}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900">Model validation against published trials</h3>
          {v ? (
            <>
              <p className="text-xs text-slate-500 mt-1">Spearman ρ {v.rho.toFixed(2)} · pairwise concordance {(v.concordance * 100).toFixed(0)}% · outcome agreement {(v.signAgreement * 100).toFixed(0)}% · run {v.at.slice(0, 16).replace("T", " ")}</p>
              <div className="overflow-x-auto mt-2"><table className="w-full text-xs"><thead className="text-left text-slate-500"><tr><th className="py-1 pr-3 font-medium">Trial</th><th className="pr-3 font-medium">Outcome</th><th className="pr-3 font-medium text-right">Published effect</th><th className="font-medium text-right">Engine prediction</th></tr></thead><tbody>
                {v.cases.map((c) => <tr key={c.record} className="border-t border-slate-100"><td className="py-1.5 pr-3"><a href={c.url} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline">{c.trial}</a> <span className="text-slate-500">{c.drug}</span></td><td className="pr-3 text-slate-700">{c.outcome}</td><td className="pr-3 text-right font-mono">{c.observed}</td><td className="text-right font-mono">{c.predicted.toFixed(2)}</td></tr>)}
              </tbody></table></div>
              <p className="text-xs text-slate-500 mt-2">{v.note}</p>
            </>
          ) : <p className="text-xs text-slate-500 mt-2">Running the first validation…</p>}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">Hypothesis registry</h3><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search hypotheses" className="w-40 text-xs rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-900" /></div>
          <ul className="mt-2 space-y-1.5 max-h-[26rem] overflow-auto">
            {shown.map((h) => {
              const e = h.primary?.ep[h.endpoint];
              return (
                <li key={h.id} className="border border-slate-100 rounded-lg">
                  <button type="button" onClick={() => setOpen(open === h.id ? null : h.id)} className="w-full text-left p-2.5" aria-expanded={open === h.id}>
                    <div className="flex flex-wrap gap-2 text-xs"><span className={"px-1.5 rounded border font-mono " + STATUS_STYLE[h.status]}>{h.status}</span><span className="font-mono text-slate-500">{h.id}</span>{e && <span className="font-mono text-slate-500">Δ{e.diff.toFixed(2)} p={e.p.toPrecision(2)}{h.q != null ? ` q=${h.q}` : ""}</span>}</div>
                    <p className="text-xs text-slate-800 mt-1">{h.statement}</p>
                  </button>
                  {open === h.id && (
                    <div className="px-2.5 pb-2.5 text-xs text-slate-600 space-y-1">
                      <p><strong className="text-slate-800">Observation:</strong> {h.observation}</p>
                      <p><strong className="text-slate-800">Endpoint:</strong> {ENDPOINT_LABEL[h.endpoint]} · n={h.n} paired · protocol {h.protocol}</p>
                      {h.challenges.map((c) => <p key={c.name}><span className={c.passed ? "text-sky-600" : "text-rose-600"}>{c.passed ? "✓" : "✗"} {c.name}:</span> {c.detail}</p>)}
                      {h.citations.map((c, i) => c.url ? <a key={i} href={c.url} target="_blank" rel="noreferrer" className="block text-sky-600 hover:underline truncate">{c.label}</a> : <p key={i}>{c.label}</p>)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p className="text-xs text-slate-500">Runs in your browser across {pool?.size || 1} worker threads while this page is open, and on GitHub Actions every six hours without a browser. Results are computational hypotheses from a simulation, not evidence of clinical benefit or medical advice.</p>
    </section>
  );
}
