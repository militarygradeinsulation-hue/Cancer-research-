import {test} from "node:test";
import assert from "node:assert/strict";
import {analyze,deduplicate,emptySnapshot,nextTopics,normalizeDoi,type Evidence} from "../src/research/hive";
const base:Evidence={id:"doi:10.1000/example",title:"Test fixture",url:"https://doi.org/10.1000/example",date:"2026-01-01",kind:"publication",sources:["Crossref"],topics:["endpoints"],firstSeen:"2026-01-01",lastSeen:"2026-01-01"};
test("merge duplicate identifiers and retain retraction warning",()=>{const [e]=deduplicate([base],[{...base,sources:["OpenAlex"],retracted:true,lastSeen:"2026-02-01"}]);assert.equal(e.sources.length,2);assert.equal(e.retracted,true);assert.equal(e.firstSeen,base.firstSeen);assert.equal(normalizeDoi("https://doi.org/10.1000/EXAMPLE"),"10.1000/example")});
test("run all defined sensitivity checks and do not inflate evidence",()=>{const a=analyze([base,{...base,id:"retracted",retracted:true}]);assert.equal(a.scenarios.length,48);assert.equal(a.reviews.length,56);assert.equal(a.hypotheses.length,48);assert.equal(a.scenarios.find(s=>s.id==="endpoints-all")?.eligible,1);assert.ok(a.hypotheses.every(h=>h.state==="unvalidated"||h.state==="needs-evidence"))});
test("topic rotation is bounded and unique",()=>{const t=nextTopics(emptySnapshot());assert.equal(t.length,4);assert.equal(new Set(t).size,4)});
