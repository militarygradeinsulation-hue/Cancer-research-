export const TOPICS = [
  {id:"endpoints", label:"Survival and endpoints", query:"cancer survival clinical trial endpoints"},
  {id:"heterogeneity", label:"Tumor heterogeneity", query:"cancer tumor heterogeneity longitudinal"},
  {id:"resistance", label:"Resistance and evolution", query:"cancer treatment resistance evolution"},
  {id:"immunity", label:"Immune microenvironment", query:"cancer immune microenvironment biomarkers"},
  {id:"biomarkers", label:"Biomarker reproducibility", query:"cancer biomarkers validation reproducibility"},
  {id:"equity", label:"Population representation", query:"cancer clinical trial population representation"},
  {id:"safety", label:"Safety and adverse events", query:"cancer clinical trial adverse events reporting"},
  {id:"methods", label:"Evidence integrity", query:"cancer clinical trials reporting bias replication"},
] as const;
export type TopicId = typeof TOPICS[number]["id"];
export type Evidence = {id:string; title:string; url:string; date:string; kind:"registry"|"publication"|"preprint"; sources:string[]; topics:TopicId[]; hasResults?:boolean; status?:string; retracted?:boolean; firstSeen:string; lastSeen:string; trialIds?:string[]};
export type SourceRun = {source:string; topic:TopicId; status:"ok"|"error"; count:number; message?:string};
export type Finding = {agent:string; lens:string; position:string; challenges:string; question:string; evidenceIds:string[]; severity:"gap"|"check"|"signal"};
export type Scenario = {id:string; topic:TopicId; label:string; eligible:number; total:number; excluded:number; description:string};
export type Hypothesis = {id:string; topic:TopicId; field:string; question:string; falsifier:string; evidenceIds:string[]; state:"unvalidated"|"needs-evidence"};
export type Cycle = {at:string; newRecords:number; updatedRecords:number; total:number; succeeded:number; failed:number; scenarios:number};
export type Snapshot = {version:1; generatedAt:string|null; evidence:Evidence[]; runs:SourceRun[]; reviews:Finding[]; scenarios:Scenario[]; hypotheses:Hypothesis[]; history:Cycle[]; cycleTopics:TopicId[]; notes:string[]};
export const emptySnapshot = ():Snapshot => ({version:1,generatedAt:null,evidence:[],runs:[],reviews:[],scenarios:[],hypotheses:[],history:[],cycleTopics:[],notes:[]});
export const normalizeDoi = (value:unknown) => typeof value==="string" ? value.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//,"") : "";
export function deduplicate(previous:Evidence[], incoming:Evidence[], limit=1200):Evidence[] {
  const map=new Map<string,Evidence>();
  for(const e of [...previous,...incoming]){
    const old=map.get(e.id);
    if(!old){map.set(e.id,e);continue;}
    const newest=e.lastSeen>=old.lastSeen?e:old;
    map.set(e.id,{...old,...newest, firstSeen:[old.firstSeen,e.firstSeen].sort()[0],sources:[...new Set([...old.sources,...e.sources])].sort(),topics:[...new Set([...old.topics,...e.topics])].sort() as TopicId[], trialIds:[...new Set([...(old.trialIds||[]),...(e.trialIds||[])])],retracted:old.retracted===true||e.retracted===true});
  }
  return [...map.values()].sort((a,b)=>b.lastSeen.localeCompare(a.lastSeen)||a.id.localeCompare(b.id)).slice(0,limit);
}
export function nextTopics(snapshot:Snapshot):TopicId[]{
  const cycle=snapshot.history.length ? snapshot.history[snapshot.history.length-1] : undefined;
  // Rotate by actual UTC date, so capped history does not stall rotation.
  const date=cycle?new Date(cycle.at):new Date(0);
  const index=cycle?Math.floor(date.getTime()/21600000)%TOPICS.length:0;
  const ordered=TOPICS.map((_,i)=>TOPICS[(index+i)%TOPICS.length].id);
  const previous=snapshot.cycleTopics;
  const rotation=ordered.filter(x=>!previous.includes(x)).slice(0,3);
  const gaps=TOPICS.map(t=>({id:t.id,count:snapshot.evidence.filter(e=>e.topics.includes(t.id)&&!e.retracted).length})).sort((a,b)=>a.count-b.count||a.id.localeCompare(b.id));
  return [...new Set([...rotation,...gaps.map(g=>g.id)])].slice(0,4);
}
const methods=[
 {field:"Control theory",question:"Do changes in measurement intervals alter the apparent timing of observed outcomes?",falsifier:"The conclusion is stable across prespecified measurement intervals and independent datasets."},
 {field:"Ecology",question:"Does stratification of heterogeneous populations change the interpretation of aggregate evidence?",falsifier:"Prespecified strata show consistent estimates with adequate precision in independent data."},
 {field:"Information theory",question:"How much evidence is lost when studies with incomplete metadata are excluded?",falsifier:"Complete-case and missingness sensitivity analyses show equivalent conclusions within prespecified margins."},
 {field:"Causal inference",question:"Could differences in eligibility or follow-up explain apparent disagreement between studies?",falsifier:"A prespecified comparison with appropriate adjustment and independent replication rules out the proposed explanation."},
 {field:"Network science",question:"Are apparently independent reports linked to the same trial or dataset?",falsifier:"Identifier and full-text audit establishes distinct cohorts, protocols and analysis datasets."},
 {field:"Operations research",question:"Can evidence screening be made more efficient without missing relevant contradictory studies?",falsifier:"A blinded recall audit finds no improvement over the baseline workflow."}
];
export function analyze(evidence:Evidence[]){
  const reviews:Finding[]=[];const scenarios:Scenario[]=[];const hypotheses:Hypothesis[]=[];
  for(const topic of TOPICS){
    const records=evidence.filter(e=>e.topics.includes(topic.id));
    const usable=records.filter(e=>!e.retracted);
    const registry=usable.filter(e=>e.kind==="registry");
    const publications=usable.filter(e=>e.kind==="publication");
    const preprints=usable.filter(e=>e.kind==="preprint");
    const results=registry.filter(e=>e.hasResults===true);
    const multiple=usable.filter(e=>e.sources.length>1);
    const linked=publications.filter(e=>e.trialIds?.some(id=>registry.some(r=>r.id===id)));
    const dated=usable.filter(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date));
    const refs=(xs:Evidence[])=>xs.slice(0,5).map(e=>e.id);
    const add=(agent:string,lens:string,position:string,challenges:string,question:string,items:Evidence[],severity:Finding["severity"])=>reviews.push({agent,lens,position,challenges,question,evidenceIds:refs(items),severity});
    add("Clinical oncology",topic.id,`${registry.length} registry records; ${results.length} report posted results.`,"Biostatistics","Are endpoints and populations comparable? Registry results are not independently verified.",registry,results.length?"check":"gap");
    add("Biostatistics",topic.id,`${linked.length} publications explicitly mention a trial in this ledger.`,"Clinical oncology","Audit effect estimates, uncertainty, multiplicity and missing data in the original reports.",linked,linked.length?"check":"gap");
    add("Pharmacology",topic.id,`${publications.length} publication records; no validated safety or exposure extraction.`,"Clinical oncology","Do original reports provide adverse event denominators, exposure and discontinuation details?",publications,"gap");
    add("Immunology",topic.id,"Metadata alone cannot establish biomarker validity or mechanism.","Evolutionary biology","Were biomarker measurements prospectively specified and replicated?",publications,"gap");
    add("Evolutionary biology",topic.id,"Longitudinal and heterogeneous populations require original-data review.","Immunology","Does a prespecified subgroup or longitudinal analysis support the proposed mechanism?",publications,"gap");
    add("Evidence integrity",topic.id,`${multiple.length} records indexed by multiple sources; ${records.length-usable.length} flagged retracted.`,"All disciplines","Index overlap is not independent replication. Inspect retractions, cohort overlap and preprints.",multiple,records.length>usable.length?"gap":"check");
    add("Polymath synthesis",topic.id,`${preprints.length} preprints separated from other publication records.`,"Evidence integrity","Apply cross-domain falsification methods without treating analogy as clinical evidence.",preprints,"check");
    for(const [id,label,subset,description] of [
      ["all","All non-retracted records",usable,"Baseline inventory; no efficacy inference."],
      ["published","Publication-only",publications,"Excludes registries and identified preprints; peer review not established by indexing."],
      ["registry","Registry results posted",results,"Counts registry flags only; does not assess endpoints."],
      ["linked","Exact trial ID linkage",linked,"Counts publications with an explicit registry ID match; not independent validation."],
      ["multi","Multiple index sources",multiple,"Counts metadata coverage, not independent studies."],
      ["dated","Full date available",dated,"Tests sensitivity to incomplete date metadata."],
    ] as [string,string,Evidence[],string][]){
      scenarios.push({id:topic.id+"-"+id,topic:topic.id,label,eligible:subset.length,total:records.length,excluded:records.length-subset.length,description});
    }
    for(const method of methods){hypotheses.push({id:topic.id+"-"+method.field.toLowerCase().replace(/ /g,"-"),topic:topic.id,field:method.field,question:method.question,falsifier:method.falsifier,evidenceIds:refs(usable),state:usable.length?"unvalidated":"needs-evidence"});}
  }
  return {reviews,scenarios,hypotheses};
}
