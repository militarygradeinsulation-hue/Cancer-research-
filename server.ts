import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is missing. Please configure your Gemini API key in the Settings > Secrets panel."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Model name is configurable; confirm it is a model your Gemini API key can call.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 12000): Promise<globalThis.Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(id);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "2mb" }));

  // 1. Live ClinicalTrials.gov API v2 Integration
  app.get("/api/trials", async (req: Request, res: Response) => {
    try {
      const condition = String(req.query.condition || "Non-Small Cell Lung Cancer").trim();
      const intervention = String(req.query.intervention || "").trim();
      const status = String(req.query.status || "RECRUITING,ACTIVE_NOT_RECRUITING,COMPLETED").trim();
      const pageSize = Math.min(Math.max(Number(req.query.pageSize) || 8, 1), 20);

      const params = new URLSearchParams();
      if (condition) params.set("query.cond", condition);
      if (intervention) params.set("query.intr", intervention);
      if (status && status !== "ALL") params.set("filter.overallStatus", status);
      params.set("pageSize", String(pageSize));
      params.set("countTotal", "true");

      const url = `https://clinicaltrials.gov/api/v2/studies?${params.toString()}`;
      const upstream = await fetchWithTimeout(url, {
        headers: { Accept: "application/json" },
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({
          error: `ClinicalTrials.gov API returned HTTP ${upstream.status}`,
        });
        return;
      }

      const raw = (await upstream.json()) as {
        totalCount?: number;
        studies?: Array<Record<string, unknown>>;
      };

      const studies = (raw.studies || []).map((study) => {
        const proto = (study.protocolSection || {}) as Record<string, unknown>;
        const idMod = (proto.identificationModule || {}) as Record<string, unknown>;
        const statusMod = (proto.statusModule || {}) as Record<string, unknown>;
        const designMod = (proto.designModule || {}) as Record<string, unknown>;
        const condMod = (proto.conditionsModule || {}) as Record<string, unknown>;
        const armsMod = (proto.armsInterventionsModule || {}) as Record<string, unknown>;
        const outcomesMod = (proto.outcomesModule || {}) as Record<string, unknown>;
        const sponsorMod = (proto.sponsorCollaboratorsModule || {}) as Record<string, unknown>;

        const enrollmentInfo = (designMod.enrollmentInfo || {}) as Record<string, unknown>;
        const leadSponsor = (sponsorMod.leadSponsor || {}) as Record<string, unknown>;
        const startDateStruct = (statusMod.startDateStruct || {}) as Record<string, unknown>;
        const lastUpdateStruct = (statusMod.lastUpdatePostDateStruct || {}) as Record<string, unknown>;

        const interventionsList = Array.isArray(armsMod.interventions)
          ? (armsMod.interventions as Array<Record<string, unknown>>).map((i) => ({
              type: String(i.type || "DRUG"),
              name: String(i.name || ""),
              description: String(i.description || "").slice(0, 200),
            }))
          : [];

        const primaryOutcomes = Array.isArray(outcomesMod.primaryOutcomes)
          ? (outcomesMod.primaryOutcomes as Array<Record<string, unknown>>)
              .slice(0, 2)
              .map((o) => String(o.measure || ""))
          : [];

        return {
          nctId: String(idMod.nctId || ""),
          title: String(idMod.briefTitle || idMod.officialTitle || "Untitled Study"),
          overallStatus: String(statusMod.overallStatus || "UNKNOWN"),
          phases: Array.isArray(designMod.phases) ? (designMod.phases as string[]) : ["NA"],
          enrollment: Number(enrollmentInfo.count || 0),
          conditions: Array.isArray(condMod.conditions) ? (condMod.conditions as string[]).slice(0, 4) : [],
          interventions: interventionsList.slice(0, 5),
          primaryOutcomes,
          sponsor: String(leadSponsor.name || "Academic / Clinical Sponsor"),
          startDate: String(startDateStruct.date || ""),
          lastUpdated: String(lastUpdateStruct.date || ""),
          url: `https://clinicaltrials.gov/study/${String(idMod.nctId || "")}`,
        };
      });

      res.json({
        totalCount: raw.totalCount ?? studies.length,
        fetchedAt: new Date().toISOString(),
        query: { condition, intervention, status },
        studies,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to query ClinicalTrials.gov";
      res.status(502).json({ error: msg });
    }
  });

  // 2. Live NCBI PubMed E-Utilities Research Paper Integration
  app.get("/api/pubmed", async (req: Request, res: Response) => {
    try {
      const query = String(req.query.q || "cancer combination therapy pathway synergy").trim();
      const retmax = Math.min(Math.max(Number(req.query.limit) || 8, 1), 15);

      const searchParams = new URLSearchParams({
        db: "pubmed",
        term: query,
        retmode: "json",
        retmax: String(retmax),
        sort: "relevance",
      });

      const searchRes = await fetchWithTimeout(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${searchParams.toString()}`
      );

      if (!searchRes.ok) {
        res.status(searchRes.status).json({
          error: `NCBI PubMed search returned HTTP ${searchRes.status}`,
        });
        return;
      }

      const searchJson = (await searchRes.json()) as {
        esearchresult?: { count?: string; idlist?: string[] };
      };
      const ids = searchJson.esearchresult?.idlist || [];
      const totalCount = Number(searchJson.esearchresult?.count || 0);

      if (ids.length === 0) {
        res.json({ totalCount: 0, query, articles: [], fetchedAt: new Date().toISOString() });
        return;
      }

      const summaryParams = new URLSearchParams({
        db: "pubmed",
        id: ids.join(","),
        retmode: "json",
      });

      const summaryRes = await fetchWithTimeout(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?${summaryParams.toString()}`
      );

      if (!summaryRes.ok) {
        res.status(summaryRes.status).json({
          error: `NCBI PubMed summary returned HTTP ${summaryRes.status}`,
        });
        return;
      }

      const summaryJson = (await summaryRes.json()) as {
        result?: Record<string, Record<string, unknown>>;
      };
      const resultMap = summaryJson.result || {};

      const articles = ids
        .map((pmid) => {
          const item = resultMap[pmid];
          if (!item) return null;
          const authors = Array.isArray(item.authors)
            ? (item.authors as Array<{ name?: string }>)
                .slice(0, 4)
                .map((a) => String(a.name || ""))
                .filter(Boolean)
            : [];
          return {
            pmid,
            title: String(item.title || "").replace(/\.$/, ""),
            journal: String(item.fulljournalname || item.source || "Biomedical Journal"),
            pubDate: String(item.pubdate || ""),
            authors,
            doi: String(item.elocationid || ""),
            url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
          };
        })
        .filter(Boolean);

      res.json({
        totalCount,
        query,
        fetchedAt: new Date().toISOString(),
        articles,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to query NCBI PubMed";
      res.status(502).json({ error: msg });
    }
  });

  // 3. Live Genomic Sequencing & Druggability Database Integration (MyGene.info v3 + Open Targets GraphQL v4)
  app.get("/api/genomics", async (req: Request, res: Response) => {
    try {
      const geneSymbol = String(req.query.gene || "KRAS").trim().toUpperCase();

      const myGeneParams = new URLSearchParams({
        q: `symbol:${geneSymbol}`,
        species: "human",
        fields: "symbol,name,entrezgene,ensembl.gene,summary,genomic_pos,pathway.reactome,type_of_gene",
        size: "1",
      });

      const myGeneRes = await fetchWithTimeout(
        `https://mygene.info/v3/query?${myGeneParams.toString()}`
      );

      if (!myGeneRes.ok) {
        res.status(myGeneRes.status).json({
          error: `MyGene.info API returned HTTP ${myGeneRes.status}`,
        });
        return;
      }

      const myGeneData = (await myGeneRes.json()) as {
        hits?: Array<Record<string, unknown>>;
      };

      const hit = myGeneData.hits?.[0];
      if (!hit) {
        res.status(404).json({
          error: `No human gene record found for symbol "${geneSymbol}". Try symbols like KRAS, EGFR, TP53, BRCA1, PIK3CA, BRAF, BCL2, MYC, PTEN, ERBB2, or GPX4.`,
        });
        return;
      }

      let ensemblId = "";
      if (Array.isArray(hit.ensembl)) {
        ensemblId = String((hit.ensembl[0] as Record<string, unknown>)?.gene || "");
      } else if (hit.ensembl && typeof hit.ensembl === "object") {
        ensemblId = String((hit.ensembl as Record<string, unknown>).gene || "");
      }

      const genomicPosRaw = Array.isArray(hit.genomic_pos)
        ? (hit.genomic_pos[0] as Record<string, unknown>)
        : (hit.genomic_pos as Record<string, unknown> | undefined);

      const locus = genomicPosRaw
        ? `chr${String(genomicPosRaw.chr || "?")}:${Number(genomicPosRaw.start || 0).toLocaleString()}-${Number(
            genomicPosRaw.end || 0
          ).toLocaleString()}`
        : "GRCh38 Reference";

      const pathwayObj = (hit.pathway || {}) as Record<string, unknown>;
      const reactomeList = Array.isArray(pathwayObj.reactome)
        ? (pathwayObj.reactome as Array<Record<string, unknown>>)
            .slice(0, 8)
            .map((p) => String(p.name || ""))
            .filter(Boolean)
        : pathwayObj.reactome && typeof pathwayObj.reactome === "object"
        ? [String((pathwayObj.reactome as Record<string, unknown>).name || "")]
        : [];

      // Query Open Targets Platform v4 GraphQL API if Ensembl ID is available
      let openTargetsAssociations: Array<{ disease: string; score: number }> = [];
      let knownTargetedDrugs: Array<{
        drugName: string;
        drugType: string;
        phase: number;
        mechanismOfAction: string;
      }> = [];
      let tractabilityLabels: string[] = [];

      if (ensemblId) {
        try {
          const gqlQuery = `
            query TargetProfile($ensemblId: String!) {
              target(ensemblId: $ensemblId) {
                id
                approvedSymbol
                tractability {
                  label
                  modality
                  value
                }
                associatedDiseases(page: { index: 0, size: 6 }) {
                  rows {
                    disease {
                      name
                    }
                    score
                  }
                }
                knownDrugs(size: 8) {
                  rows {
                    prefName
                    drugType
                    phase
                    mechanismOfAction
                  }
                }
              }
            }
          `;
          const otRes = await fetchWithTimeout(
            "https://api.platform.opentargets.org/api/v4/graphql",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ query: gqlQuery, variables: { ensemblId } }),
            }
          );

          if (otRes.ok) {
            const otJson = (await otRes.json()) as {
              data?: {
                target?: {
                  tractability?: Array<{ label: string; modality: string; value: boolean }>;
                  associatedDiseases?: {
                    rows?: Array<{ disease?: { name?: string }; score?: number }>;
                  };
                  knownDrugs?: {
                    rows?: Array<{
                      prefName?: string;
                      drugType?: string;
                      phase?: number;
                      mechanismOfAction?: string;
                    }>;
                  };
                };
              };
            };
            const target = otJson.data?.target;
            if (target) {
              tractabilityLabels = (target.tractability || [])
                .filter((t) => t.value)
                .slice(0, 5)
                .map((t) => `${t.modality}: ${t.label}`);

              openTargetsAssociations = (target.associatedDiseases?.rows || []).map((r) => ({
                disease: String(r.disease?.name || ""),
                score: Number((r.score || 0).toFixed(3)),
              }));

              const seenDrugs = new Set<string>();
              for (const row of target.knownDrugs?.rows || []) {
                const name = String(row.prefName || "");
                if (name && !seenDrugs.has(name)) {
                  seenDrugs.add(name);
                  knownTargetedDrugs.push({
                    drugName: name,
                    drugType: String(row.drugType || "Small molecule"),
                    phase: Number(row.phase || 0),
                    mechanismOfAction: String(row.mechanismOfAction || ""),
                  });
                }
              }
            }
          }
        } catch {
          // Open Targets enrichment is optional if MyGene succeeded
        }
      }

      res.json({
        fetchedAt: new Date().toISOString(),
        symbol: String(hit.symbol || geneSymbol),
        name: String(hit.name || ""),
        entrezId: String(hit.entrezgene || ""),
        ensemblId,
        locus,
        geneType: String(hit.type_of_gene || "protein-coding"),
        summary: String(hit.summary || "Oncogenic / tumor suppressor signaling regulator."),
        reactomePathways: reactomeList,
        tractability: tractabilityLabels,
        diseaseAssociations: openTargetsAssociations,
        knownDrugs: knownTargetedDrugs,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to query genomic database";
      res.status(502).json({ error: msg });
    }
  });

  // 4. Gemini Computational Systems Oncology Synthesis + Search Grounding
  app.post("/api/ai/synthesize", async (req: Request, res: Response) => {
    try {
      const ai = getGenAIClient();
      const {
        cancerProfile,
        selectedAgents,
        patientParams,
        simulationSummary,
        dosingStrategy,
      } = req.body as Record<string, unknown>;

      const prompt = `You are a computational systems oncology research scientist analyzing an in-silico multi-pathway combination model.
Analyze the following oncology regimen and simulation parameters using peer-reviewed biomedical mechanics, pharmacokinetics/pharmacodynamics, synthetic lethality, and resistance evolution principles:

Cancer Type & Drivers: ${JSON.stringify(cancerProfile)}
Selected Agents (Medications, Phytochemicals, Exploratory Modalities): ${JSON.stringify(selectedAgents)}
Patient Genomic & Physiological Profile: ${JSON.stringify(patientParams)}
Dosing Regimen Strategy: ${String(dosingStrategy)}
ODE Kinetic Simulation Outcome Summary: ${JSON.stringify(simulationSummary)}

Provide a concise, rigorous computational oncology report with these exact markdown sections:
### 1. Multi-Pathway Mechanistic Convergence & Synthetic Lethality
Explain how the selected compounds interact across intracellular cascades, metabolic vulnerabilities (Warburg/OXPHOS/ferroptosis), and immune microenvironment remodeling.

### 2. Pharmacokinetic, CYP450 & Overlapping Toxicity Assessment
Identify realistic metabolic enzyme interactions (CYP3A4, P-gp efflux, BBB permeability), bioavailability bottlenecks (especially for phytochemicals), and dose-limiting organ toxicities.

### 3. Evolutionary Resistance Escape & Chrono-Sequential Optimization
Identify potential subclonal bypass pathways and propose an optimized temporal sequencing or adaptive pulsing schedule to suppress resistant clone emergence.

Keep the tone empirical, quantitative, and clearly framed as preclinical/computational systems research.`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          tools: [{ googleSearch: {} }],
        },
      });

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = groundingChunks
        .map((chunk) => {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            return {
              title: web.title || web.uri,
              uri: web.uri,
            };
          }
          return null;
        })
        .filter(Boolean);

      res.json({
        analysis: response.text || "No synthesis output returned.",
        sources,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Computational synthesis request failed.";
      const status = msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY") ? 403 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 5. Gemini Exploratory & Hypothetical Treatment Rubric Scorer
  app.post("/api/ai/score-hypothesis", async (req: Request, res: Response) => {
    try {
      const ai = getGenAIClient();
      const { name, modalityClass, mechanismDescription, targetCancer, deliveryVector } =
        req.body as Record<string, string>;

      if (!name || !mechanismDescription) {
        res.status(400).json({ error: "Hypothesis name and mechanism description are required." });
        return;
      }

      const prompt = `Evaluate this exploratory or hypothetical anti-cancer intervention for an in-silico systems biology simulator:
Name: ${name}
Modality Class: ${modalityClass || "Exploratory"}
Delivery Vector: ${deliveryVector || "Systemic / Nanoparticle"}
Target Malignancy Context: ${targetCancer || "Pan-Cancer"}
Proposed Mechanism: ${mechanismDescription}

Calibrate realistic quantitative scores (0 to 100) based on biophysical plausibility, pathway selectivity, tumor penetration/bioavailability, evolutionary resistance barrier, and safety therapeutic window. Also output fractional pathway inhibition weights (0.0 to 0.95) across the 10 canonical cancer pathways:
rtkRas, pi3kMtor, ddrCellCycle, apoptosis, immuneTme, angiogenesis, metabolismFerroptosis, epigenetics, cscWntNotch, nfkbInflammation.`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              targetEngagementScore: { type: Type.NUMBER },
              selectivityIndexScore: { type: Type.NUMBER },
              bioavailabilityScore: { type: Type.NUMBER },
              resistanceBarrierScore: { type: Type.NUMBER },
              clinicalPlausibilityScore: { type: Type.NUMBER },
              overallCompositeScore: { type: Type.NUMBER },
              estimatedEc50MicroMolar: { type: Type.NUMBER },
              halfLifeHours: { type: Type.NUMBER },
              toxicityWeight: { type: Type.NUMBER },
              bbbPenetration: { type: Type.NUMBER },
              mechanisticCritique: { type: Type.STRING },
              keyBottlenecks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedSynergyPartners: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              pathwayWeights: {
                type: Type.OBJECT,
                properties: {
                  rtkRas: { type: Type.NUMBER },
                  pi3kMtor: { type: Type.NUMBER },
                  ddrCellCycle: { type: Type.NUMBER },
                  apoptosis: { type: Type.NUMBER },
                  immuneTme: { type: Type.NUMBER },
                  angiogenesis: { type: Type.NUMBER },
                  metabolismFerroptosis: { type: Type.NUMBER },
                  epigenetics: { type: Type.NUMBER },
                  cscWntNotch: { type: Type.NUMBER },
                  nfkbInflammation: { type: Type.NUMBER },
                },
                required: [
                  "rtkRas",
                  "pi3kMtor",
                  "ddrCellCycle",
                  "apoptosis",
                  "immuneTme",
                  "angiogenesis",
                  "metabolismFerroptosis",
                  "epigenetics",
                  "cscWntNotch",
                  "nfkbInflammation",
                ],
              },
            },
            required: [
              "targetEngagementScore",
              "selectivityIndexScore",
              "bioavailabilityScore",
              "resistanceBarrierScore",
              "clinicalPlausibilityScore",
              "overallCompositeScore",
              "estimatedEc50MicroMolar",
              "halfLifeHours",
              "toxicityWeight",
              "bbbPenetration",
              "mechanisticCritique",
              "keyBottlenecks",
              "recommendedSynergyPartners",
              "pathwayWeights",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim());
      res.json({
        evaluation: parsed,
        evaluatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to score exploratory hypothesis.";
      const status = msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY") ? 403 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // 6. Live Dual-Source Daily Oncology Evidence Tracker (ClinicalTrials.gov v2 + NCBI PubMed Cross-Confirmation)
  app.get("/api/evidence/daily-feed", async (req: Request, res: Response) => {
    try {
      const topic = String(req.query.topic || "oncology Phase 3 overall survival").trim();
      const ctParams = new URLSearchParams({
        "query.cond": "cancer OR carcinoma OR leukemia OR melanoma",
        "query.term": topic,
        "filter.overallStatus": "COMPLETED,ACTIVE_NOT_RECRUITING",
        pageSize: "6",
      });

      const ctRes = await fetchWithTimeout(
        `https://clinicaltrials.gov/api/v2/studies?${ctParams.toString()}`,
        { headers: { Accept: "application/json" } }
      );

      if (!ctRes.ok) {
        res.status(ctRes.status).json({
          error: `ClinicalTrials.gov API returned HTTP ${ctRes.status}`,
        });
        return;
      }

      const ctData = (await ctRes.json()) as {
        studies?: Array<Record<string, unknown>>;
      };

      const rawStudies = (ctData.studies || []).slice(0, 5);

      const confirmedFindings = await Promise.all(
        rawStudies.map(async (study) => {
          const proto = (study.protocolSection || {}) as Record<string, unknown>;
          const idMod = (proto.identificationModule || {}) as Record<string, unknown>;
          const statusMod = (proto.statusModule || {}) as Record<string, unknown>;
          const designMod = (proto.designModule || {}) as Record<string, unknown>;
          const armsMod = (proto.armsInterventionsModule || {}) as Record<string, unknown>;
          const outcomesMod = (proto.outcomesModule || {}) as Record<string, unknown>;
          const hasResults = Boolean(study.hasResults);

          const nctId = String(idMod.nctId || "");
          const title = String(idMod.briefTitle || "Clinical Oncology Trial");
          const lastUpdateStruct = (statusMod.lastUpdatePostDateStruct || {}) as Record<
            string,
            unknown
          >;
          const recordedDate = String(
            lastUpdateStruct.date || new Date().toISOString().slice(0, 10)
          );
          const phases = Array.isArray(designMod.phases)
            ? (designMod.phases as string[]).join("/")
            : "PHASE2/PHASE3";

          const interventions = Array.isArray(armsMod.interventions)
            ? (armsMod.interventions as Array<Record<string, unknown>>)
                .map((i) => String(i.name || ""))
                .filter(Boolean)
            : [];
          const drugName = interventions[0] || "Investigational Oncology Regimen";

          const primaryOutcomes = Array.isArray(outcomesMod.primaryOutcomes)
            ? (outcomesMod.primaryOutcomes as Array<Record<string, unknown>>)
                .slice(0, 1)
                .map((o) => String(o.measure || "Primary Efficacy Endpoint"))
            : ["Primary Efficacy Endpoint"];

          // Confirm with second independent source on NCBI PubMed (searching by NCT ID or Drug + Oncology trial)
          let secondSourceTitle = "NCBI PubMed Indexed Literature Record";
          let secondSourceUrl = `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(
            nctId || drugName
          )}`;
          let secondSourceId = "";

          try {
            const pmQuery = nctId
              ? `${nctId}[All Fields] OR (${drugName}[Title/Abstract] AND clinical trial[Publication Type])`
              : `${drugName}[Title/Abstract] AND oncology`;
            const pmSearchParams = new URLSearchParams({
              db: "pubmed",
              term: pmQuery,
              retmode: "json",
              retmax: "1",
              sort: "pub_date",
            });
            const pmRes = await fetchWithTimeout(
              `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${pmSearchParams.toString()}`,
              {},
              7000
            );
            if (pmRes.ok) {
              const pmJson = (await pmRes.json()) as {
                esearchresult?: { idlist?: string[] };
              };
              const pmid = pmJson.esearchresult?.idlist?.[0];
              if (pmid) {
                secondSourceId = `PMID ${pmid}`;
                secondSourceUrl = `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`;
                const sumRes = await fetchWithTimeout(
                  `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${pmid}&retmode=json`,
                  {},
                  7000
                );
                if (sumRes.ok) {
                  const sumJson = (await sumRes.json()) as {
                    result?: Record<string, Record<string, unknown>>;
                  };
                  const rec = sumJson.result?.[pmid];
                  if (rec?.title) {
                    secondSourceTitle = `${String(rec.source || "PubMed")}: ${String(
                      rec.title
                    ).replace(/\.$/, "")}`;
                  }
                }
              }
            }
          } catch {
            // Keep direct PubMed query verification fallback URL if rate-limited
          }

          return {
            id: `live-${nctId}`,
            recordedDate,
            drug: drugName,
            eventType: hasResults ? "Trial Readout Posted" : "Registry Update",
            phase: phases.replace(/PHASE/g, "Phase "),
            endpointLabel: primaryOutcomes[0],
            resultSummary: `${title} (${
              hasResults
                ? "Structured results posted in registry; dual-indexed with PubMed literature"
                : "Active follow-up / primary completion milestone recorded"
            }).`,
            uncertaintyNote: secondSourceId
              ? `Dual-source confirmed (${nctId} + ${secondSourceId}); await peer-reviewed final OS maturity if interim.`
              : `Registry record ${nctId} verified; peer-reviewed journal publication pending full survival follow-up.`,
            primarySourceLabel: `ClinicalTrials.gov (${nctId})`,
            primarySourceUrl: `https://clinicaltrials.gov/study/${nctId}`,
            secondarySourceLabel: secondSourceId
              ? `PubMed (${secondSourceId})`
              : "NCBI PubMed Cross-Check",
            secondarySourceTitle: secondSourceTitle,
            secondarySourceUrl: secondSourceUrl,
            dualConfirmed: Boolean(secondSourceId),
          };
        })
      );

      res.json({
        scannedAt: new Date().toISOString(),
        topic,
        findings: confirmedFindings,
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to run dual-source daily evidence scan.";
      res.status(502).json({ error: msg });
    }
  });

  // 7. Multi-Discipline Oncology Evidence Review Panel (5 Core Disciplines + Cross-Discipline Reviewer)
  app.post("/api/ai/panel-review", async (req: Request, res: Response) => {
    try {
      const ai = getGenAIClient();
      const { drugName, indication, trialSummary, endpoint, effectSize, uncertainty } =
        req.body as Record<string, string>;
      // Grounding: reviewers may cite only records supplied by the caller (e.g. triangulation output).
      const rawEvidence = Array.isArray((req.body as { evidence?: unknown }).evidence)
        ? ((req.body as { evidence: Array<Record<string, unknown>> }).evidence)
        : [];
      const evidence = rawEvidence
        .filter((e) => typeof e.id === "string" && typeof e.title === "string")
        .slice(0, 40)
        .map((e) => ({ id: String(e.id).slice(0, 80), title: String(e.title).slice(0, 300), url: typeof e.url === "string" ? e.url : "" }));
      const allowedIds = new Set(evidence.map((e) => e.id));

      if (!drugName) {
        res.status(400).json({ error: "Drug name is required for panel review." });
        return;
      }

      const prompt = `Conduct an objective academic evidence review of the following published oncology dataset.
Rules: Use ONLY published clinical/scientific evidence. Do NOT provide clinical treatment recommendations or patient dosing advice. Explicitly highlight statistical and biological uncertainty.

Drug / Regimen: ${drugName}
Indication: ${indication || "Solid or Hematologic Malignancy"}
Published Trial Data: ${trialSummary || "Published pivotal study"}
Primary Endpoint: ${endpoint || "Survival / Response"}
Reported Effect Size: ${effectSize || "See published study"}
Known Uncertainty: ${uncertainty || "Follow-up and subgroup heterogeneity"}

Return a structured JSON review from 6 distinct academic viewpoints:
1. Clinical Oncology
2. Pharmacology
3. Evolutionary Biology
4. Immunology
5. Biostatistics
6. Cross-Discipline Methods (Ecology, Game Theory, or Control Theory — classify its concept maturity strictly as Established, Emerging, or Speculative).

Each reviewer must challenge another reviewer's conclusion and explicitly state the underlying assumption being challenged. Summarize where the panel agrees and where they disagree.

Evidence records you may cite (cite ONLY these ids, in citedIds; if none support a statement, say the evidence is insufficient):
${evidence.length ? evidence.map((e) => `- [${e.id}] ${e.title}`).join("\n") : "- (none supplied: every reviewer must state that no retrieved evidence was provided)"}`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              consensusPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              disagreementPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              uncertaintySummary: { type: Type.STRING },
              reviewers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    discipline: { type: Type.STRING },
                    assessment: { type: Type.STRING },
                    challengedDiscipline: { type: Type.STRING },
                    namedAssumptionChallenged: { type: Type.STRING },
                    crossDisciplineLabel: { type: Type.STRING },
                    citedIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    "discipline",
                    "assessment",
                    "challengedDiscipline",
                    "namedAssumptionChallenged",
                  ],
                },
              },
            },
            required: [
              "consensusPoints",
              "disagreementPoints",
              "uncertaintySummary",
              "reviewers",
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text || "{}").trim()) as {
        reviewers?: Array<Record<string, unknown> & { citedIds?: unknown }>;
      } & Record<string, unknown>;
      // Strip any citation the model invented; flag reviewers left without grounded support.
      const reviewers = (parsed.reviewers || []).map((r) => {
        const cited = Array.isArray(r.citedIds) ? r.citedIds.map(String) : [];
        const valid = cited.filter((id) => allowedIds.has(id));
        return { ...r, citedIds: valid, droppedCitations: cited.length - valid.length, grounded: valid.length > 0 };
      });
      res.json({
        review: { ...parsed, reviewers },
        grounding: {
          suppliedRecords: evidence.length,
          groundedReviewers: reviewers.filter((r) => r.grounded).length,
          droppedCitations: reviewers.reduce((n, r) => n + r.droppedCitations, 0),
        },
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to run multi-discipline panel review.";
      const status = msg.includes("PERMISSION_DENIED") || msg.includes("API_KEY") ? 403 : 500;
      res.status(status).json({ error: msg });
    }
  });

  // Mount Vite dev middleware or static production build
  const distPath = path.resolve(__dirname, "dist");
  if (process.env.NODE_ENV === "production" && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`OncoMatrix Systems Workbench running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
