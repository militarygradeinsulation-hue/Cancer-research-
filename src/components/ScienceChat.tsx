import { useEffect, useRef, useState } from "react";
import { MessageSquare, Paperclip, Send } from "lucide-react";
import { getRuntime, importRegistry, runtimeNow } from "../science/runtime";
import { HELP, contextFor, describeHyp, parseUpload, respond, runModelExperiment, type ChatAction } from "../science/chat";
import { paperTier, type State } from "../science/collective";
import { buildManuscript, toHtml, toLatex, toMarkdown } from "../science/paper";
import { save } from "./ScienceCollectiveSection";

interface Msg { id: string; role: "user" | "system"; text: string; at: string; hid?: string; actions?: ChatAction[]; done?: boolean }
const KEY = "onco.chat.v1";
const SUGGEST = ["status", "findings", "validation", "best regimen for colorectal", "test pembrolizumab in melanoma", "compare olaparib vs untreated in ovarian on survival"];
const uid = () => Math.random().toString(36).slice(2, 10);
let modelUp: boolean | null = null; // null = unknown, probed on first message

export function ScienceChat() {
  const [msgs, setMsgs] = useState<Msg[]>(() => {
    try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s) as Msg[]; } catch { /* storage blocked */ }
    return [{ id: uid(), role: "system", text: HELP, at: new Date().toISOString() }];
  });
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<"gemini" | "rules" | "unknown">(modelUp === null ? "unknown" : modelUp ? "gemini" : "rules");
  const msgsRef = useRef<Msg[]>([]);
  const [ready, setReady] = useState(!!runtimeNow());
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { void getRuntime().then(() => setReady(true)); }, []);
  useEffect(() => { msgsRef.current = msgs; }, [msgs]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(msgs.slice(-150))); } catch { /* full */ } listRef.current?.scrollTo({ top: listRef.current.scrollHeight }); }, [msgs]);

  // Post verdicts for experiments started from the chat.
  useEffect(() => {
    const iv = window.setInterval(() => {
      const rt = runtimeNow();
      if (!rt) return;
      setMsgs((prev) => {
        let changed = false;
        const next = prev.map((m) => {
          if (!m.hid || m.done || m.role !== "system") return m;
          const h = rt.col.s.hyps.find((x) => x.id === m.hid);
          if (!h || h.status === "preregistered" || h.status === "testing" || h.status === "challenging") return m;
          changed = true;
          return { ...m, done: true };
        });
        if (!changed) return prev;
        const fresh = next.filter((m, i) => m.done && !prev[i].done).map((m) => {
          const h = rt.col.s.hyps.find((x) => x.id === m.hid)!;
          const actions: ChatAction[] = paperTier(h) ? [{ label: "Paper .md", kind: "paper-md", arg: h.id }, { label: "LaTeX", kind: "paper-tex", arg: h.id }, { label: "Print / PDF", kind: "paper-html", arg: h.id }] : [];
          return { id: uid(), role: "system" as const, text: "Verdict:\n" + describeHyp(h), at: new Date().toISOString(), hid: h.id, done: true, actions };
        });
        return [...next, ...fresh];
      });
    }, 1500);
    return () => window.clearInterval(iv);
  }, []);

  const push = (m: Omit<Msg, "id" | "at">) => setMsgs((p) => [...p, { ...m, id: uid(), at: new Date().toISOString() }]);
  const ask = async (text: string) => {
    if (!text.trim()) return;
    push({ role: "user", text });
    const rt = await getRuntime();
    const direct = /^(help|status|download|export|findings|papers|validation|list )/i.test(text.trim()) || /\b[CW][a-z0-9]{4,}-[A-Z]{3}\b/i.test(text);
    let r = direct ? respond(text, rt.col) : null;
    if (!r && modelUp !== false) {
      try {
        const rule = respond(text.replace(/\b(test|try|trial|experiment|compare|run|simulate|swap|replace|add)\b/gi, "about"), rt.col);
        const res = await fetch("/api/science/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text, context: contextFor(rt.col), ruleAnswer: rule.text, history: msgsRef.current.slice(-8).map((m) => ({ role: m.role, text: m.text })) }), signal: AbortSignal.timeout(45000) });
        const ok = res.ok && (res.headers.get("content-type") || "").includes("application/json");
        if (!ok) { if (res.status === 402 || res.status === 404 || res.status === 429 || res.status === 502 || res.status === 503 || !(res.headers.get("content-type") || "").includes("json")) modelUp = false; throw new Error("model unavailable"); }
        modelUp = true;
        const d = (await res.json()) as { text?: string; experiment?: Parameters<typeof runModelExperiment>[1] | null };
        if (d.text) push({ role: "system", text: d.text + `\n— ${String((d as { model?: string }).model || "AI").startsWith("ollama") ? "Local model (" + String((d as { model?: string }).model).slice(7) + ")" : "Gemini"}, grounded in live system data` });
        if (d.experiment) r = runModelExperiment(rt.col, d.experiment, text);
        else if (d.text) return setMode("gemini");
      } catch { /* fall back to rule-based */ }
    }
    if (!r) r = respond(text, rt.col);
    setMode(modelUp ? "gemini" : "rules");
    const pending = r.hid && rt.col.s.hyps.find((h) => h.id === r!.hid);
    push({ role: "system", text: r.text, hid: r.hid, actions: r.actions, done: !pending || !["preregistered", "testing", "challenging"].includes(pending.status) });
  };
  const act = async (a: ChatAction) => {
    const rt = await getRuntime(), s = rt.col.s;
    if (a.kind === "registry") return save("oncomatrix-science-registry.json", JSON.stringify(s, null, 1), "application/json");
    if (a.kind === "transcript") return save("oncomatrix-science-chat.md", msgs.map((m) => `**${m.role === "user" ? "You" : "OncoMatrix"}** (${m.at})\n\n${m.text}`).join("\n\n---\n\n"), "text/markdown");
    if (a.kind === "papers") return save("oncomatrix-papers.md", s.hyps.filter((h) => paperTier(h)).map((h) => buildManuscript(h, s)).filter(Boolean).map((m) => toMarkdown(m!)).join("\n\n---\n\n"), "text/markdown");
    const h = s.hyps.find((x) => x.id === a.arg);
    const m = h && buildManuscript(h, s);
    if (!h || !m) return push({ role: "system", text: "That manuscript is no longer available." });
    if (a.kind === "paper-md") save(`${h.id}.md`, toMarkdown(m), "text/markdown");
    else if (a.kind === "paper-tex") save(`${h.id}.tex`, toLatex(m), "application/x-tex");
    else { const w = window.open(URL.createObjectURL(new Blob([toHtml(m)], { type: "text/html" })), "_blank"); if (!w) save(`${h.id}.html`, toHtml(m), "text/html"); }
  };
  const upload = async (f: File) => {
    if (f.size > 2_000_000) return push({ role: "system", text: "Files over 2 MB are not accepted." });
    const text = await f.text();
    push({ role: "user", text: `Uploaded ${f.name} (${(f.size / 1024).toFixed(1)} KB)` });
    const p = parseUpload(f.name, text);
    if (p.error) return push({ role: "system", text: p.error });
    const rt = await getRuntime();
    if (p.registry) {
      try { importRegistry(rt, p.registry as State); push({ role: "system", text: `Merged the registry into the live collective. It now holds ${rt.col.s.hyps.length} hypotheses.` }); }
      catch (e) { push({ role: "system", text: e instanceof Error ? e.message : String(e) }); }
      return;
    }
    if (!p.requests.length) return push({ role: "system", text: "No usable lines found in the file." });
    push({ role: "system", text: `Read ${p.requests.length} request${p.requests.length > 1 ? "s" : ""}. Running each now.` });
    for (const r of p.requests) await ask(r);
  };

  return (
    <section id="science-chat" className="space-y-3 scroll-mt-20">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-sky-600"><MessageSquare size={15} /> Science chat</div>
        <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">Ask the collective, or hand it an experiment</h2>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">Answers come from the live registry, frontier, validation results and the engine's drug and tumor data. Experiment requests become preregistered paired trials and go through the same red-team battery as the teams' own ideas. When the OncoMatrix server runs with a Gemini key or a local Ollama model, the AI answers from that live data and can launch experiments; otherwise a rule-based assistant answers. <span className="font-mono text-xs text-slate-500">Mode: {mode === "gemini" ? "AI model" : mode === "rules" ? "rule-based (no AI server on this host)" : "detecting"}</span></p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[34rem]">
        <div ref={listRef} className="flex-1 overflow-auto p-4 space-y-3" role="log" aria-live="polite">
          {msgs.map((m) => (
            <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex"}>
              <div className={"max-w-[85%] rounded-xl px-3.5 py-2.5 text-sm whitespace-pre-wrap " + (m.role === "user" ? "bg-sky-700 text-white" : "bg-slate-50 border border-slate-200 text-slate-800")}>
                {m.text}
                {!!m.actions?.length && <div className="flex flex-wrap gap-1.5 mt-2">{m.actions.map((a, i) => <button key={i} type="button" onClick={() => void act(a)} className="px-2.5 py-1 text-xs rounded-md border border-slate-300 bg-white text-slate-800 hover:border-sky-500">{a.label}</button>)}</div>}
                {m.hid && !m.done && <div className="text-xs text-slate-500 mt-1.5">Running…</div>}
              </div>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-200 p-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">{SUGGEST.map((s) => <button key={s} type="button" onClick={() => void ask(s)} className="px-2.5 py-1 text-xs rounded-full border border-slate-200 text-slate-700 hover:border-sky-500">{s}</button>)}</div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const t = input; setInput(""); void ask(t); }}>
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Upload a file" title="Upload .json, .csv, .txt or .md" className="px-3 rounded-lg border border-slate-200 text-slate-700"><Paperclip size={16} /></button>
            <input ref={fileRef} type="file" accept=".json,.csv,.txt,.md" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={ready ? "Ask, or describe an experiment…" : "Starting the collective…"} aria-label="Message the science collective" className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-base text-slate-900" />
            <button className="px-4 rounded-lg bg-sky-700 text-white text-sm font-semibold flex items-center gap-1.5"><Send size={15} /> Send</button>
          </form>
          <div className="flex flex-wrap gap-3 text-xs"><button type="button" onClick={() => void act({ label: "", kind: "transcript" })} className="text-sky-600 hover:underline">Download chat</button><button type="button" onClick={() => void act({ label: "", kind: "registry" })} className="text-sky-600 hover:underline">Download registry</button><button type="button" onClick={() => setMsgs([{ id: uid(), role: "system", text: HELP, at: new Date().toISOString() }])} className="text-slate-500 hover:underline">Clear chat</button></div>
        </div>
      </div>
    </section>
  );
}
