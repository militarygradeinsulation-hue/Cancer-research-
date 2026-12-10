import { test } from "node:test";
import assert from "node:assert/strict";
import { toFinding, createReviewChecklist } from "../src/research/browserResearch";
test("registry findings never invent missing dates or claim verified outcomes", () => {
  const r = toFinding({ protocolSection: { identificationModule: { nctId: "NCT12345678" } }, hasResults: true });
  assert.ok(r);
  assert.equal(r.recordedDate, "Date not reported");
  assert.equal(r.dualConfirmed, false);
  assert.match(r.resultSummary, /effect size not assessed/);
});
test("literature link requires exact registry identifier and valid PMID", () => {
  const study = { protocolSection: { identificationModule: { nctId: "NCT12345678" } } };
  assert.match(toFinding(study, { pmid: "123", title: "Other trial" })!.secondarySourceLabel, /not verified/);
  const match = toFinding(study, { pmid: "123", title: "Study NCT12345678" })!;
  assert.equal(match.secondarySourceUrl, "https://pubmed.ncbi.nlm.nih.gov/123/");
  assert.equal(match.dualConfirmed, false);
  assert.equal(toFinding({ protocolSection: { identificationModule: { nctId: "bad" } } }), null);
});
test("review checklist has six perspectives and no expert-review claim", () => {
  const review = createReviewChecklist({ endpoint: "OS", effectSize: "Example", uncertainty: "Incomplete data." });
  assert.equal(review.reviewers.length, 6);
  assert.match(review.uncertaintySummary, /not a new clinical conclusion/);
});
