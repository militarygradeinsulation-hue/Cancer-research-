import {readFile, mkdir, writeFile, rename} from "node:fs/promises";
import {TOPICS, emptySnapshot, nextTopics, normalizeDoi, deduplicate, analyze, type Evidence, type Snapshot, type TopicId, type SourceRun} from "../src/research/hive";
const file="public/research/latest.json";
const at=new Date().toISOString();
const previous:Snapshot=await readFile(file,"utf8").then(s=>JSON.parse(s) as Snapshot).catch(e=>{if(e.code==="ENOENT")return emptySnapshot();throw e;});
if(previous.version!==1)throw new Error("Unsupported evidence ledger");
const topics=nextTopics(previous);
const runs:SourceRun[]=[];
const found:Evidence[]=[];
const cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
const doiId=(doi:unknown)=>{const x=normalizeDoi(doi);return /^10\.\d{4,9}\/.+/.test(x)?x:"";};
const text=(v:unknown)=>typeof v==="string"?v.trim().slice(0,600):"";
const safeDate=(v:unknown)=>typeof v==="string"&&/^\d{4}(-\d{2}){0,2}$/.test(v)?v:"";
const stamp=(e:Omit<Evidence,"firstSeen"|"lastSeen"|"topics">,topic:TopicId):Evidence=>({...e,firstSeen:at,lastSeen:at,topics:[topic]});
async function get(url:string){
  const res=await fetch(url,{signal:AbortSignal.timeout(20000),headers:{Accept:"application/json","User-Agent":"OncoMatrix research metadata monitor"}});
  if(!res.ok)throw new Error("HTTP "+res.status);
  return await res.json();
}
async function source(name:string,topic:TopicId,load:()=>Promise<Evidence[]>){
  try{const rows=await load();found.push(...rows);runs.push({source:name,topic,status:"ok",count:rows.length});}
  catch(e){runs.push({source:name,topic,status:"error",count:0,message:e instanceof Error?e.name+": "+(e.message.startsWith("HTTP ")?e.message:"request or parse failed"):"Request failed"});}
}
for(const topic of topics){
  const q=TOPICS.find(t=>t.id===topic)!.query;
  await Promise.all([
    source("ClinicalTrials.gov",topic,async()=>{
      const p=new URLSearchParams({"query.cond":"cancer","query.term":q.replace(/^cancer /,""),pageSize:"12",sort:"LastUpdatePostDate:desc"});
      const data=await get("https://clinicaltrials.gov/api/v2/studies?"+p);
      return (data.studies||[]).flatMap((s:any)=>{
        const p=s.protocolSection||{}, id=p.identificationModule?.nctId;
        if(!/^NCT\d{8}$/.test(id||""))return [];
        return [stamp({id,title:text(p.identificationModule?.briefTitle)||id,url:"https://clinicaltrials.gov/study/"+id,date:safeDate(p.statusModule?.lastUpdatePostDateStruct?.date),kind:"registry",sources:["ClinicalTrials.gov"],hasResults:s.hasResults===true,status:text(p.statusModule?.overallStatus)},topic)];
      });
    }),
    source("Europe PMC",topic,async()=>{
      const p=new URLSearchParams({query:q+" AND FIRST_PDATE:["+cutoff+" TO "+at.slice(0,10)+"]",format:"json",resultType:"core",pageSize:"12",sort:"P_PDATE_D desc"});
      const data=await get("https://www.ebi.ac.uk/europepmc/webservices/rest/search?"+p);
      return (data.resultList?.result||[]).flatMap((r:any)=>{
        const doi=doiId(r.doi),pmid=text(r.pmid),rid=text(r.id),src=text(r.source);
        if(!doi&&!/^\d+$/.test(pmid)&&(!rid||!src))return [];
        const id=doi?"doi:"+doi:/^\d+$/.test(pmid)?"pmid:"+pmid:"epmc:"+src+":"+rid;
        const type=JSON.stringify(r.pubTypeList||{}).toLowerCase();
        const trialIds=[...new Set((String(r.title||"")+" "+String(r.abstractText||"")).match(/\bNCT\d{8}\b/gi)||[])].map(x=>String(x).toUpperCase());
        const preprint=src==="PPR"||type.includes("preprint");
        return [stamp({id,title:text(r.title)||id,url:doi?"https://doi.org/"+encodeURI(doi):/^\d+$/.test(pmid)?"https://pubmed.ncbi.nlm.nih.gov/"+pmid+"/":"https://europepmc.org/article/"+encodeURIComponent(src)+"/"+encodeURIComponent(rid),date:safeDate(r.firstPublicationDate),kind:preprint?"preprint":"publication",sources:["Europe PMC"],trialIds,retracted:type.includes("retracted publication")},topic)];
      });
    }),
    source("Crossref",topic,async()=>{
      const p=new URLSearchParams({"query.bibliographic":q,filter:"from-pub-date:"+cutoff,rows:"10",sort:"published",order:"desc",select:"DOI,title,published,type,relation,update-to"});
      const data=await get("https://api.crossref.org/works?"+p);
      return (data.message?.items||[]).flatMap((r:any)=>{
        const doi=doiId(r.DOI);if(!doi)return [];
        const parts=r.published?.["date-parts"]?.[0]||[];
        const date=parts.map((n:number,i:number)=>String(n).padStart(i?2:4,"0")).join("-");
        return [stamp({id:"doi:"+doi,title:text(r.title?.[0])||doi,url:"https://doi.org/"+encodeURI(doi),date:safeDate(date),kind:r.type==="posted-content"?"preprint":"publication",sources:["Crossref"],retracted:false},topic)];
      });
    }),
    source("OpenAlex",topic,async()=>{
      const p=new URLSearchParams({search:q,filter:"from_publication_date:"+cutoff,sort:"publication_date:desc",per_page:"10",select:"id,doi,title,publication_date,type,is_retracted"});
      const data=await get("https://api.openalex.org/works?"+p);
      return (data.results||[]).flatMap((r:any)=>{
        const doi=doiId(r.doi),oid=String(r.id||"").match(/^https:\/\/openalex\.org\/(W\d+)$/)?.[1];if(!doi&&!oid)return [];
        const id=doi?"doi:"+doi:"openalex:"+oid;
        return [stamp({id,title:text(r.title)||id,url:doi?"https://doi.org/"+encodeURI(doi):"https://openalex.org/"+oid,date:safeDate(r.publication_date),kind:r.type==="preprint"?"preprint":"publication",sources:["OpenAlex"],retracted:r.is_retracted===true},topic)];
      });
    })
  ]);
}
const evidence=deduplicate(previous.evidence,found);
const before=new Map(previous.evidence.map(e=>[e.id,e]));
const newRecords=evidence.filter(e=>!before.has(e.id)).length;
const updatedRecords=evidence.filter(e=>{const old=before.get(e.id);return old&&JSON.stringify({...old,lastSeen:""})!==JSON.stringify({...e,lastSeen:""});}).length;
const analysis=analyze(evidence);
const next:Snapshot={version:1,generatedAt:at,evidence,runs,...analysis,cycleTopics:topics,history:[...previous.history,{at,newRecords,updatedRecords,total:evidence.length,succeeded:runs.filter(r=>r.status==="ok").length,failed:runs.filter(r=>r.status==="error").length,scenarios:analysis.scenarios.length}].slice(-120),notes:["Automated metadata inventory, not a systematic review. No clinical efficacy, dosing or safety conclusions.","Source overlap is not independent confirmation. Retraction flags are incomplete; original articles must be checked.","All hypotheses are methodological research questions, not treatment recommendations. No clinical experiments were performed.","Runs are bounded to four rotating/adaptive topics per cycle, up to 12 registry or publication records per query and 1,200 retained identifiers."]};
await mkdir("public/research",{recursive:true});
await writeFile(file+".tmp",JSON.stringify(next,null,2)+"\n");await rename(file+".tmp",file);
console.log(JSON.stringify(next.history.at(-1)));
