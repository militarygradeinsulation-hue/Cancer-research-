import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize, type EvidenceLine, type Family, type LineStatus } from "../src/research/triangulation";

const q = { intervention: "drug", condition: "cancer" };
const line = (id: string, family: Family, status: LineStatus, count = status === "present" ? 3 : 0, meta?: Record<string, number>): EvidenceLine =>
  ({ id, family, source: "test", method: id, status, count, detail: "", url: "https://example.org", ids: [], meta });

test("four independent method families converge", () => {
  const t = summarize(q, [line("registry", "randomized", "present"), line("observational", "observational", "present"), line("fda-label", "regulatory", "present"), line("opentargets", "development", "present", 1, { maxPhase: 4 })]);
  assert.equal(t.independentFamilies, 4);
  assert.equal(t.grade, "Converging");
});

test("systematic reviews and preprints never add independent support", () => {
  const t = summarize(q, [line("registry", "randomized", "present"), line("synthesis", "synthesis", "present"), line("preprint", "preprint", "flag", 9)]);
  assert.equal(t.independentFamilies, 1);
  assert.equal(t.grade, "Thin");
  assert.ok(t.conflicts.some((c) => /Preprints outnumber/.test(c)));
});

test("source errors are reported, not scored as absent evidence", () => {
  const t = summarize(q, [line("registry", "randomized", "error"), line("fda-label", "regulatory", "absent")]);
  assert.equal(t.families.find((f) => f.id === "randomized")?.status, "error");
  assert.ok(t.caveats.some((c) => /Unavailable sources/.test(c)));
});

test("completed phase 3 trials without approval raise a possible-negative-results conflict", () => {
  const t = summarize(q, [line("registry", "randomized", "present", 4, { completedPhase3WithResults: 3 }), line("fda-label", "regulatory", "absent"), line("opentargets", "development", "absent", 0, { maxPhase: 2 })]);
  assert.ok(t.conflicts.some((c) => /may be negative or unpublished/.test(c)));
});

test("observational-only evidence is flagged as confounding-prone", () => {
  const t = summarize(q, [line("observational", "observational", "present"), line("registry", "randomized", "absent")]);
  assert.equal(t.grade, "Thin");
  assert.ok(t.conflicts.some((c) => /Confounding is not ruled out/.test(c)));
});

test("retractions are always surfaced", () => {
  const t = summarize(q, [line("retracted", "integrity", "flag", 2)]);
  assert.ok(t.conflicts.some((c) => /2 retracted/.test(c)));
  assert.equal(t.grade, "Insufficient");
});
