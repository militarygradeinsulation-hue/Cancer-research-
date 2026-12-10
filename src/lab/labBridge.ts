// Bridge between the React workspace and the live lab (public/lab/index.html, embedded in an iframe).
// Messages are same-origin postMessage only. The lab models mechanism classes, not named products,
// so workspace agents are mapped to the closest lab analog by mechanism keywords.

export type LabCompound = "cis" | "dox" | "ptx" | "tras" | "pd1" | "fu";
export type LabSlide = "A" | "B" | "C";

export interface LabLogEntry {
  id: number;
  ts: number;
  sim: string;
  kind: string;
  who: string;
  msg: string;
  st: string;
  res: { kill: number; hemo: number; wbcl: number; growth: number; score: number; mode: string } | null;
  F: { code: string; mix: Record<string, number>; dose: number; temp: number | null; ph: number | null } | null;
}

export const LAB_COMPOUND_NAMES: Record<LabCompound, string> = {
  cis: "Cisplatin-class DNA damage",
  dox: "Topoisomerase poison",
  ptx: "Microtubule agent",
  tras: "Anti-HER2 antibody",
  pd1: "Checkpoint / immune activation",
  fu: "Antimetabolite",
};

const RULES: Array<[LabCompound, RegExp]> = [
  ["tras", /trastuzumab|hertuzumab|her2|disitamab|arx788|mrg002|cetuximab|panitumumab|antibody-dependent/i],
  ["pd1", /pd-1|pd-l1|pembrolizumab|durvalumab|atezolizumab|nivolumab|checkpoint|neoantigen|bite|il-12|oncolytic|vaccine/i],
  ["ptx", /taxel|microtubule|tubulin|mebendazole|mmae|mmaf|emtansine|dm1|dm4|vedotin|soravtansine|maytansin|withaferin/i],
  ["dox", /doxorubicin|anthracycline|topo|deruxtecan|govitecan|etoposide|topotecan|sn-38|camptothecin/i],
  ["cis", /platin|parp|olaparib|alkylat|duocarmazine|calicheamicin|ozogamicin|crosslink|thio-2|telomere|dna damage/i],
  ["fu", /fluorouracil|5-fu|capecitabine|antimetabolite|glutamine|drp-104|dichloroacetate|dca|metformin|warburg|gemcitabine|nucleoside/i],
];

export function mapAgentToLab(text: string): LabCompound | null {
  for (const [k, re] of RULES) if (re.test(text)) return k;
  return null;
}

export function buildLabFormula(agents: Array<{ name: string; mechanismSummary?: string; primaryTargets?: string[] }>) {
  const mix: Partial<Record<LabCompound, number>> = {};
  const mapped: Array<{ agent: string; compound: LabCompound }> = [];
  const unmapped: string[] = [];
  for (const a of agents) {
    const k = mapAgentToLab(a.name) ?? mapAgentToLab(`${a.mechanismSummary ?? ""} ${(a.primaryTargets ?? []).join(" ")}`);
    const short = a.name.split(" (")[0];
    if (k) {
      mix[k] = (mix[k] ?? 0) + 1;
      mapped.push({ agent: short, compound: k });
    } else unmapped.push(short);
  }
  return { mix, mapped, unmapped };
}

export function slideForCancer(name: string): LabSlide {
  if (/glioblastoma|glioma|cns/i.test(name)) return "C";
  if (/colorectal|pancrea|kras|hepatocellular|lung/i.test(name)) return "B";
  return "A";
}

type Listener = (e: LabLogEntry) => void;
const listeners = new Set<Listener>();
const history: LabLogEntry[] = [];
let frame: HTMLIFrameElement | null = null;
let ready = false;
const pending: unknown[] = [];

export function attachLabFrame(el: HTMLIFrameElement | null) {
  if (el === frame) return;
  frame = el;
  ready = false;
}

function postNow(msg: unknown) {
  frame?.contentWindow?.postMessage(msg, window.location.origin);
}
export function pingLab() {
  postNow({ type: "oncolab:ping" });
}
export function setLabVisible(v: boolean) {
  postNow({ type: "oncolab:visible", v });
}

function post(msg: unknown) {
  if (frame?.contentWindow && ready) frame.contentWindow.postMessage(msg, window.location.origin);
  else pending.push(msg);
}

export function markLabReady() {
  ready = true;
  while (pending.length && frame?.contentWindow) frame.contentWindow.postMessage(pending.shift(), window.location.origin);
}

export function handleLabMessage(e: MessageEvent): { type: string; h?: number } | null {
  if (e.origin !== window.location.origin || !frame || e.source !== frame.contentWindow) return null;
  const m = e.data as { type?: string; entry?: LabLogEntry; h?: number };
  if (!m || typeof m.type !== "string" || !m.type.startsWith("oncolab:")) return null;
  if (m.type === "oncolab:ready") markLabReady();
  if (m.type === "oncolab:log" && m.entry) {
    history.push(m.entry);
    if (history.length > 400) history.shift();
    listeners.forEach((l) => l(m.entry as LabLogEntry));
  }
  return { type: m.type, h: m.h };
}

export function subscribeLab(l: Listener) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export const labHistory = () => history.slice();

export function sendLabCommand(cmd: string) {
  post({ type: "oncolab:command", cmd });
}
export function selectLabSlide(id: LabSlide) {
  post({ type: "oncolab:slide", id });
}
export function sendFormulaToLab(opts: {
  code?: string;
  label: string;
  agents: Array<{ name: string; mechanismSummary?: string; primaryTargets?: string[] }>;
  dose?: number;
  slide?: LabSlide;
}) {
  const { mix, mapped, unmapped } = buildLabFormula(opts.agents);
  if (!mapped.length) return { ok: false as const, mapped, unmapped };
  post({ type: "oncolab:formula", code: opts.code, label: opts.label, mix, dose: opts.dose ?? 8, slide: opts.slide, unmapped });
  document.getElementById("live-lab")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return { ok: true as const, mapped, unmapped };
}
