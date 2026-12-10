import { useEffect, useRef, useState } from "react";
import { FlaskConical, Microscope, Send, Terminal } from "lucide-react";
import {
  attachLabFrame,
  handleLabMessage,
  pingLab,
  setLabVisible,
  labHistory,
  LAB_COMPOUND_NAMES,
  sendLabCommand,
  subscribeLab,
  type LabCompound,
  type LabLogEntry,
} from "../lab/labBridge";

const QUICK: Array<[string, string]> = [
  ["Cisplatin 8 µM, all slides", "inject cisplatin 8 all"],
  ["Paclitaxel 4 µM on slide A", "inject ptx 4 A"],
  ["HER2 + Annexin stains, all", "stain her2 all"],
  ["Hyperthermia 41 °C on B", "set temp 41 B"],
  ["Status of every slide", "status all"],
  ["Flush all slides", "flush all"],
];

export function LiveLabSection() {
  const ref = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(2300);
  const [results, setResults] = useState<LabLogEntry[]>(() => labHistory().filter((e) => e.res));
  const [ready, setReady] = useState(false);
  const [cmd, setCmd] = useState("");

  useEffect(() => {
    attachLabFrame(ref.current);
    const onMsg = (e: MessageEvent) => {
      const r = handleLabMessage(e);
      if (!r) return;
      if (r.type === "oncolab:ready") setReady(true);
      if (r.type === "oncolab:height" && r.h && r.h > 600) setHeight(Math.min(6000, r.h));
    };
    window.addEventListener("message", onMsg);
    const off = subscribeLab((e) => {
      if (e.res) setResults((p) => [e, ...p].slice(0, 12));
    });
    const io = new IntersectionObserver(([en]) => setLabVisible(en.isIntersecting), { rootMargin: "200px" });
    if (ref.current) io.observe(ref.current);
    return () => {
      io.disconnect();
      window.removeEventListener("message", onMsg);
      off();
      attachLabFrame(null);
    };
  }, []);

  const run = (c: string) => {
    if (c.trim()) sendLabCommand(c.trim());
  };
  const bench = results.filter((r) => r.res?.mode === "bench");
  const best = results.reduce<LabLogEntry | null>((b, r) => (!b || (r.res?.score ?? -1e9) > (b.res?.score ?? -1e9) ? r : b), null);

  return (
    <section id="live-lab" className="space-y-4 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600">
            <Microscope size={15} /> Live tumor microenvironment lab
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">Three living slides, four AI agents, one shared log</h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Carcinoma, leukocytes and erythrocytes move, divide and respond to compounds in real time. Send any regimen from the workspace below to the bench: agents are mapped to their closest mechanism class, screened in silico on all three slides, then pipetted onto the live slide.
          </p>
        </div>
        <span className={"text-xs font-mono px-3 py-1.5 rounded-lg border self-start " + (ready ? "border-sky-500 text-sky-600" : "border-slate-200 text-slate-500")}>
          {ready ? "Bench connected" : "Starting bench…"}
        </span>
      </div>

      <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950">
        <iframe
          ref={ref}
          src={import.meta.env.BASE_URL + "lab/index.html"}
          title="OncoMatrix live lab"
          className="w-full block"
          style={{ height }}
          allow="autoplay; fullscreen"
          onLoad={() => {
            attachLabFrame(ref.current);
            pingLab();
          }}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><Terminal size={15} className="text-sky-600" /> Batch commands</h3>
          <p className="text-xs text-slate-500 mt-1">Runs in the lab console. Type <span className="font-mono">help</span> for the full list.</p>
          <div className="flex flex-wrap gap-2 mt-3">
            {QUICK.map(([label, c]) => (
              <button key={c} type="button" onClick={() => run(c)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 hover:border-sky-500 text-slate-800">
                {label}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2 mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              run(cmd);
              setCmd("");
            }}
          >
            <input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="assay cis:.6,ptx:.4@6 all" aria-label="Lab command" className="flex-1 min-w-0 font-mono text-sm rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900" />
            <button className="px-3 py-2 rounded-lg bg-sky-700 text-white text-xs font-semibold flex items-center gap-1"><Send size={13} /> Run</button>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 lg:col-span-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><FlaskConical size={15} className="text-sky-600" /> Lab results this session</h3>
            <span className="text-xs text-slate-500 font-mono">{bench.length} bench · {results.length - bench.length} in silico</span>
          </div>
          {best?.res && best.F && (
            <p className="text-sm text-slate-700 mt-2">
              Most selective so far: <strong className="text-slate-900">{best.F.code}</strong> on slide {best.st}, {best.res.kill}% tumor kill with {best.res.hemo}% hemolysis (score {best.res.score}).
            </p>
          )}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-slate-500 text-left">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">Formula</th><th className="pr-3 font-medium">By</th><th className="pr-3 font-medium">Slide</th><th className="pr-3 font-medium">Mode</th>
                  <th className="pr-3 font-medium text-right">Kill %</th><th className="pr-3 font-medium text-right">Hemolysis %</th><th className="font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="font-mono text-slate-800">
                {results.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3">{r.F?.code ?? "manual"}</td><td className="pr-3 font-sans">{r.who}</td><td className="pr-3">{r.st}</td><td className="pr-3">{r.res?.mode}</td>
                    <td className="pr-3 text-right">{r.res?.kill}</td><td className="pr-3 text-right">{r.res?.hemo}</td>
                    <td className={"text-right " + ((r.res?.score ?? 0) > 25 ? "text-sky-600" : (r.res?.score ?? 0) < 0 ? "text-rose-600" : "")}>{r.res?.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!results.length && <p className="text-xs text-slate-500 mt-2">Agents post their first results within about 15 seconds.</p>}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Mechanism classes on the bench: {(Object.keys(LAB_COMPOUND_NAMES) as LabCompound[]).map((k) => LAB_COMPOUND_NAMES[k]).join(" · ")}. The lab is a teaching simulation; its cell responses and drug parameters are modeled, not measured, and do not validate any regimen.
      </p>
    </section>
  );
}
