// One shared collective per page: used by the Science section, the Science Chat and the workbench.
import { Collective, compactState, emptyState, mergeStates, type State } from "./collective";
import { WorkerPool } from "./pool";

const KEY = "onco.science.v1";
export interface Runtime { col: Collective; pool: WorkerPool }
let promise: Promise<Runtime> | null = null;
let current: Runtime | null = null;
export const runtimeNow = () => current;

export function getRuntime(): Promise<Runtime> {
  if (promise) return promise;
  promise = (async () => {
    const base = import.meta.env.BASE_URL;
    const [ci, ledger] = await Promise.all([
      fetch(base + "research/science.json", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<State>) : null)).catch(() => null),
      fetch(base + "research/latest.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => (d?.evidence ?? []).map((e: { id: string; title: string; url: string }) => ({ id: e.id, title: e.title, url: e.url }))).catch(() => []),
    ]);
    let state: State = emptyState();
    try { const s = localStorage.getItem(KEY); if (s) state = JSON.parse(s) as State; } catch { /* blocked storage */ }
    if (ci && ci.version === 1) state = mergeStates(state, ci);
    const pool = new WorkerPool();
    const col = new Collective({ exec: pool.run, source: "web", state, ledger, pace: 250, n: 40 });
    current = { col, pool };
    window.setInterval(() => { try { localStorage.setItem(KEY, JSON.stringify(compactState(col.s, 250))); } catch { /* full */ } }, 10000);
    void col.start();
    return current;
  })();
  return promise;
}

/** Replace the live state with a merge of an imported registry. */
export function importRegistry(rt: Runtime, incoming: State) {
  if (incoming?.version !== 1 || !Array.isArray(incoming.hyps)) throw new Error("Not an OncoMatrix science registry (version 1).");
  rt.col.s = mergeStates(rt.col.s, incoming);
  rt.col.emit("liaison", `Imported registry with ${incoming.hyps.length} hypotheses.`);
}
