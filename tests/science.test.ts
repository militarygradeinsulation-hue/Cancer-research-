import { test } from "node:test";
import assert from "node:assert/strict";
import { bh, paired, rng, tTwoSided, spearman } from "../src/science/math";
import { runTrial } from "../src/science/trial";
import { Collective, paperTier, type Hyp } from "../src/science/collective";
import { runJob } from "../src/science/trial";
import { buildManuscript, toLatex, toMarkdown } from "../src/science/paper";

test("t distribution tails match reference values", () => {
  assert.ok(Math.abs(tTwoSided(2.0, 10) - 0.0734) < 0.001);
  assert.ok(Math.abs(tTwoSided(2.262, 9) - 0.05) < 0.001);
});
test("paired test, BH and Spearman behave", () => {
  const p = paired([2, 3, 4, 5, 6], [1, 2, 3, 4, 5.5]);
  assert.ok(p.diff > 0 && p.p < 0.05);
  assert.deepEqual(bh([0.01, 0.04, 0.03]).map((x) => +x.toFixed(3)), [0.03, 0.04, 0.04]);
  assert.equal(spearman([1, 2, 3], [10, 20, 30]), 1);
});
test("seeded RNG and trials are reproducible", () => {
  assert.equal(rng(42).next(), rng(42).next());
  const spec = { cancerId: "tnbc-breast", a: { agentIds: ["sacituzumab-govitecan"], strategy: "MTD_CONTINUOUS" as const }, b: { agentIds: [], strategy: "MTD_CONTINUOUS" as const }, n: 8, seed: 11 };
  assert.deepEqual(runTrial(spec).ep.score, runTrial(spec).ep.score);
});
test("collective produces decided hypotheses and manuscripts carry required sections", async () => {
  const col = new Collective({ exec: async (j) => { await new Promise((r) => setImmediate(r)); return runJob(j); }, source: "ci", pace: 0, n: 16 });
  setTimeout(() => col.stop(), 8000);
  await col.start();
  assert.ok(col.s.hyps.some((h) => h.status === "refuted" || h.status === "fragile" || h.status === "supported" || h.status === "inconclusive"));
  assert.ok(Object.keys(col.s.frontier).length >= 5);
  const h = col.s.hyps.find((x) => x.primary) as Hyp;
  const forced: Hyp = { ...h, status: "supported", challenges: [{ name: "Independent replication", passed: true, detail: "ok" }] };
  assert.equal(paperTier(forced), "finding");
  const m = buildManuscript(forced, col.s)!;
  const md = toMarkdown(m);
  for (const sec of ["## Abstract", "## 2. Methods", "## 3. Results", "## 7. Limitations", "## References"]) assert.ok(md.includes(sec), sec);
  assert.ok(toLatex(m).includes("\\begin{thebibliography}"));
});
