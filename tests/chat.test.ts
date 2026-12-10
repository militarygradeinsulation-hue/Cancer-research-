import { test } from "node:test";
import assert from "node:assert/strict";
import { Collective } from "../src/science/collective";
import { runJob } from "../src/science/trial";
import { findAgents, findCancer, parseUpload, respond } from "../src/science/chat";

test("entity parsing", () => {
  assert.equal(findCancer("best regimen for colorectal")?.id, "crc-colorectal");
  assert.equal(findCancer("glioblastoma please")?.id, "gbm-cns");
  assert.deepEqual(findAgents("compare olaparib vs pembrolizumab"), ["olaparib", "pembrolizumab"]);
});
test("uploads parse into requests", () => {
  assert.equal(parseUpload("ideas.csv", "cancer,a,b,strategy,endpoint\nmelanoma,pembrolizumab,,adaptive,pfs").requests.length, 1);
  assert.equal(parseUpload("ideas.txt", "- test olaparib in ovarian\n# note\n- status").requests.length, 2);
  assert.ok(parseUpload("x.json", "{\"version\":1,\"hyps\":[]}").registry);
});
test("chat runs experiments and reports state", async () => {
  const col = new Collective({ exec: async (j) => { await new Promise((r) => setImmediate(r)); return runJob(j); }, source: "ci", pace: 0, n: 12 });
  setTimeout(() => col.stop(), 4000);
  await col.start();
  assert.match(respond("status", col).text, /trials/);
  const r = respond("compare olaparib vs untreated in ovarian on survival", col);
  assert.ok(r.hid, r.text);
  const h = col.s.hyps.find((x) => x.id === r.hid)!;
  assert.equal(h.endpoint, "pfs");
  assert.deepEqual(h.b.agentIds, []);
  await new Promise((res) => setTimeout(res, 1500));
  assert.match(respond(r.hid!, col).text, new RegExp(r.hid!));
});
