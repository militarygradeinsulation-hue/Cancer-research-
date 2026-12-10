// Scheduled autonomous research cycle (GitHub Actions). Runs the collective for a bounded time,
// persists the registry to public/research/science.json and writes manuscripts for findings.
import { readFile, writeFile, mkdir, rename, readdir, unlink } from "node:fs/promises";
import { Collective, compactState, emptyState, paperTier, type State, type LedgerRef } from "../src/science/collective";
import { runJob } from "../src/science/trial";
import { buildManuscript, toMarkdown } from "../src/science/paper";

const FILE = "public/research/science.json", PAPERS = "public/research/papers";
const budget = Number(process.env.SCIENCE_BUDGET_MS || 240000);
const prev: State = await readFile(FILE, "utf8").then((s) => JSON.parse(s) as State).catch(() => emptyState());
if (prev.version !== 1) throw new Error("Unsupported science state");
const ledger: LedgerRef[] = await readFile("public/research/latest.json", "utf8").then((s) => (JSON.parse(s).evidence || []).map((e: LedgerRef) => ({ id: e.id, title: e.title, url: e.url }))).catch(() => []);
const col = new Collective({ exec: async (j) => { await new Promise((r) => setImmediate(r)); return runJob(j); }, source: "ci", state: prev, ledger, pace: 0, n: 40 });
const t0 = Date.now(), before = prev.counters.trials;
setTimeout(() => col.stop(), budget);
await col.start();
const s = col.s;
await mkdir(PAPERS, { recursive: true });
const index: Array<{ id: string; tier: string; title: string; cancerId: string; date: string; file: string }> = [];
const ranked = s.hyps.filter((h) => paperTier(h)).sort((a, b) => (paperTier(a) === paperTier(b) ? (a.q ?? 1) - (b.q ?? 1) : paperTier(a) === "finding" ? -1 : 1)).slice(0, 30);
for (const h of ranked) {
  const m = buildManuscript(h, s);
  if (!m) continue;
  const file = `${h.id}.md`;
  await writeFile(`${PAPERS}/${file}`, toMarkdown(m));
  index.push({ id: h.id, tier: m.tier, title: m.title, cancerId: h.cancerId, date: m.date, file });
}
const keep = new Set(index.map((x) => x.file).concat("index.json"));
for (const f of await readdir(PAPERS)) if (!keep.has(f)) await unlink(`${PAPERS}/${f}`);
await writeFile(`${PAPERS}/index.json`, JSON.stringify(index, null, 1) + "\n");
await writeFile(FILE + ".tmp", JSON.stringify(compactState(s, 300)) + "\n");
await rename(FILE + ".tmp", FILE);
const by: Record<string, number> = {};
for (const h of s.hyps) by[h.status] = (by[h.status] ?? 0) + 1;
console.log(JSON.stringify({ seconds: Math.round((Date.now() - t0) / 1000), newTrials: s.counters.trials - before, statuses: by, papers: index.length, validation: s.validation && { rho: +s.validation.rho.toFixed(2), credibility: s.validation.credibility } }));
