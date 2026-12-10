import express from "express";
import type { Request, Response } from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { ImageTask, ThinkingLevel, Type } from "@google/genai";
import {
  extractErrorStatus,
  generateContentWithLadder,
  getAiClient,
  getBetaAiClient,
  getImageBetaAiClient,
  isModelDepleted,
  isQuotaOrCreditError,
  markModelDepleted,
  requireGeminiApiKey,
  sanitizeModelError,
} from "./geminiClients.js";

const ALLOWED_CHAT_MODELS = new Set([
  "gemini-4-carbon",
  "gemini-4-neon",
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function normalizeMime(originalName: string, mimeType: string): string {
  const ext = path.extname(originalName || "").toLowerCase();
  const byExt: Record<string, string> = {
    ".pdf": "application/pdf",
    ".docx":
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx":
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".pptx":
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".csv": "text/csv",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
  };
  if (byExt[ext]) return byExt[ext];
  return mimeType || "application/octet-stream";
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    na += va * va;
    nb += vb * vb;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

function lexicalSimilarity(query: string, docText: string): number {
  const tok = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9+/\-\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);
  const qTokens = new Set(tok(query));
  if (qTokens.size === 0) return 0;
  const dTokens = tok(docText);
  if (dTokens.length === 0) return 0;
  let hits = 0;
  const matched = new Set<string>();
  for (const w of dTokens) {
    if (qTokens.has(w)) {
      hits++;
      matched.add(w);
    }
  }
  const coverage = matched.size / qTokens.size;
  const density = Math.min(1, hits / Math.max(6, Math.sqrt(dTokens.length)));
  return Math.min(0.99, 0.72 * coverage + 0.28 * density);
}

function extractSvgMarkup(raw: string): string {
  const cleaned = raw
    .replace(/^```(?:svg|xml)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  const match = cleaned.match(/<svg[\s\S]*<\/svg>/i);
  return match ? match[0] : "";
}

const embeddingCache = new Map<string, { sig: string; values: number[] }>();
const fallbackResearchJobs = new Map<
  string,
  {
    id: string;
    fullReport: string;
    thoughts: string[];
    modelUsed: string;
    switchedFrom?: string;
  }
>();

interface ResearchPaperIndexEntry {
  id?: string;
  file?: string;
  title?: string;
  cancer?: string;
  discipline?: string;
  summary?: string;
}

function loadLocalResearchCorpus(rootDir: string): Array<{
  id: string;
  title: string;
  category: string;
  text: string;
  sourceUrl?: string;
}> {
  const papersDir = path.resolve(rootDir, "public/research/papers");
  const indexFile = path.join(papersDir, "index.json");
  const docs: Array<{
    id: string;
    title: string;
    category: string;
    text: string;
    sourceUrl?: string;
  }> = [];

  if (fs.existsSync(indexFile)) {
    try {
      const raw = JSON.parse(fs.readFileSync(indexFile, "utf-8")) as
        | ResearchPaperIndexEntry[]
        | { papers?: ResearchPaperIndexEntry[] };
      const list = Array.isArray(raw) ? raw : raw.papers ?? [];
      for (const entry of list.slice(0, 24)) {
        const fileName = entry.file || (entry.id ? `${entry.id}.md` : "");
        const fullPath = fileName ? path.join(papersDir, fileName) : "";
        let body = entry.summary || "";
        if (fullPath && fs.existsSync(fullPath)) {
          body = fs.readFileSync(fullPath, "utf-8").slice(0, 3000);
        }
        docs.push({
          id: entry.id || fileName || `paper-${docs.length}`,
          title: entry.title || entry.id || "Oncology Manuscript",
          category: [entry.cancer, entry.discipline].filter(Boolean).join(" · ") || "Research Paper",
          text: `${entry.title || ""}\n${body}`.trim(),
          sourceUrl: fileName ? `/research/papers/${fileName}` : undefined,
        });
      }
    } catch {
      // ignore malformed index
    }
  }
  return docs;
}

export function createStudioRouter(rootDir: string) {
  const router = express.Router();

  // 1. Multi-Turn Chatbot with Instant Lower-Model Fallback + Search / Maps Grounding
  router.post("/chat", async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const {
        messages,
        model = "gemini-4-hydrogen",
        systemInstruction,
        groundingMode = "none",
        userLatLng,
      } = req.body as {
        messages?: Array<{ role: "user" | "model"; text: string }>;
        model?: string;
        systemInstruction?: string;
        groundingMode?: "none" | "search" | "maps";
        userLatLng?: { latitude: number; longitude: number };
      };

      const selectedModel = ALLOWED_CHAT_MODELS.has(model)
        ? model
        : "gemini-4-hydrogen";

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: "At least one message is required." });
        return;
      }

      const contents = messages
        .filter((m) => typeof m.text === "string" && m.text.trim().length > 0)
        .map((m) => ({
          role: m.role === "model" ? ("model" as const) : ("user" as const),
          parts: [{ text: m.text }],
        }));

      if (contents.length === 0) {
        res.status(400).json({ error: "Message text cannot be empty." });
        return;
      }

      const { response, modelUsed, switchedFrom } = await generateContentWithLadder(
        ai,
        selectedModel,
        (candidate) => {
          const config: Record<string, unknown> = {};
          if (systemInstruction && systemInstruction.trim()) {
            config.systemInstruction = systemInstruction.trim();
          }
          if (candidate !== "gemini-3.5-flash-lite") {
            config.thinkingConfig = {
              thinkingLevel:
                candidate === "gemini-4-carbon"
                  ? ThinkingLevel.HIGH
                  : ThinkingLevel.MEDIUM,
            };
          }

          if (groundingMode === "search") {
            config.tools = [{ googleSearch: {} }];
          } else if (groundingMode === "maps" && candidate !== "gemini-3.5-flash-lite") {
            config.tools = [{ googleMaps: {} }];
            if (
              userLatLng &&
              typeof userLatLng.latitude === "number" &&
              typeof userLatLng.longitude === "number"
            ) {
              config.toolConfig = {
                retrievalConfig: {
                  latLng: {
                    latitude: userLatLng.latitude,
                    longitude: userLatLng.longitude,
                  },
                },
              };
            }
          } else if (groundingMode === "maps" && candidate === "gemini-3.5-flash-lite") {
            // Fall back to Google Search grounding when lower model doesn't support Maps tool
            config.tools = [{ googleSearch: {} }];
          }

          return { contents, config };
        }
      );

      const chunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const groundingWeb: Array<{ title: string; uri: string }> = [];
      const groundingMaps: Array<{
        title: string;
        uri: string;
        reviewSnippets: string[];
      }> = [];

      for (const chunk of chunks) {
        const c = chunk as {
          web?: { title?: string; uri?: string };
          maps?: {
            title?: string;
            uri?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{ content?: string }>;
            };
          };
        };
        if (c.web?.uri) {
          groundingWeb.push({
            title: c.web.title || c.web.uri,
            uri: c.web.uri,
          });
        }
        if (c.maps?.uri) {
          const snippets = (c.maps.placeAnswerSources?.reviewSnippets ?? [])
            .map((s) => s.content || "")
            .filter(Boolean);
          groundingMaps.push({
            title: c.maps.title || "Google Maps Place",
            uri: c.maps.uri,
            reviewSnippets: snippets,
          });
        }
      }

      res.json({
        reply: response.text || "",
        modelUsed,
        switchedFrom,
        groundingWeb,
        groundingMaps,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(extractErrorStatus(err)).json({
        error: sanitizeModelError(err, "AI Discovery Chat"),
      });
    }
  });

  // 2. Editable Layered SVG Generation (gemini-nano-banana-3 -> instant fallback to gemini-4-hydrogen / gemini-3.5-flash-lite)
  router.post("/layered-svg", async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const imageBetaAi = getImageBetaAiClient();
      const { prompt, aspectRatio = "16:9", highThinking = false } =
        req.body as {
          prompt?: string;
          aspectRatio?: string;
          highThinking?: boolean;
        };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: "Diagram prompt is required." });
        return;
      }

      let svg = "";
      let previewDataUrl = "";
      let modelUsed = "gemini-nano-banana-3";
      let switchedFrom: string | undefined;

      if (!isModelDepleted("gemini-nano-banana-3")) {
        try {
          const response = await imageBetaAi.models.generateContent({
            model: "gemini-nano-banana-3",
            contents: {
              parts: [{ text: prompt.trim() }],
            },
            config: {
              thinkingConfig: {
                thinkingLevel: highThinking
                  ? ThinkingLevel.HIGH
                  : ThinkingLevel.MEDIUM,
              },
              imageConfig: {
                task: ImageTask.SVG_LAYERING,
                aspectRatio,
              },
            },
          });

          for (const part of response.candidates?.[0]?.content?.parts ?? []) {
            if (part.thought) continue;
            if (part.inlineData?.data) {
              const mime = part.inlineData.mimeType || "image/png";
              if (mime.includes("svg")) {
                svg = Buffer.from(part.inlineData.data, "base64").toString("utf-8");
              } else if (!previewDataUrl) {
                previewDataUrl = `data:${mime};base64,${part.inlineData.data}`;
              }
            }
          }
        } catch (err) {
          if (isQuotaOrCreditError(err)) {
            markModelDepleted("gemini-nano-banana-3");
          } else {
            throw err;
          }
        }
      }

      // Instant fallback to lower models (gemini-4-hydrogen -> gemini-3.5-flash-lite)
      if (!svg) {
        const vb =
          aspectRatio === "1:1"
            ? "0 0 800 800"
            : aspectRatio === "4:3"
              ? "0 0 960 720"
              : "0 0 1200 675";
        const svgPrompt = `Create a crisp, publication-grade scientific vector diagram as raw SVG ONLY (no markdown fences, no commentary).
Requirements:
- Root <svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"> with dark background rect (#0b0e0d).
- Organize visual elements into 4 to 6 top-level <g id="..." data-name="..."> layer groups (e.g., id="background-matrix", id="cell-membranes", id="receptor-complex", id="signaling-arrows", id="annotations").
- Use scientific fluorophore palette (#5cf08a GFP green, #7a9cff DAPI blue, #ff5fae Annexin magenta, #ff7a59 erythrocyte coral, #f8fafc labels).
- Include clear readable <text> labels (14px-18px, sans-serif).
Diagram Subject: ${prompt.trim()}`;

        const fallback = await generateContentWithLadder(
          ai,
          "gemini-4-hydrogen",
          () => ({
            contents: svgPrompt,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          })
        );
        svg = extractSvgMarkup(fallback.response.text || "");
        modelUsed = fallback.modelUsed;
        switchedFrom = "gemini-nano-banana-3";
      }

      if (!svg) {
        res.status(502).json({
          error:
            "Model did not return an SVG layer asset. Try simplifying the diagram prompt.",
        });
        return;
      }

      res.json({
        svg,
        previewDataUrl,
        modelUsed,
        switchedFrom,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(extractErrorStatus(err)).json({
        error: sanitizeModelError(err, "Layered SVG generator"),
      });
    }
  });

  // 3. Calibrated Sort, Score & Decide (gemini-decision-1 -> instant fallback to gemini-4-hydrogen / gemini-3.5-flash-lite)
  router.post("/decide", async (req: Request, res: Response) => {
    try {
      const decisionsAi = getBetaAiClient();
      const ai = getAiClient();
      const { input, questions } = req.body as {
        input?: unknown;
        questions?: Record<string, Record<string, unknown>>;
      };

      if (
        !input ||
        (typeof input === "string" && !input.trim()) ||
        (Array.isArray(input) && input.length === 0)
      ) {
        res.status(400).json({ error: "Decision input is required." });
        return;
      }
      if (!questions || Object.keys(questions).length === 0) {
        res.status(400).json({ error: "At least one question is required." });
        return;
      }

      if (!isModelDepleted("gemini-decision-1")) {
        try {
          const result = await decisionsAi.decisions.create({
            model: "gemini-decision-1",
            input: input as never,
            questions: questions as never,
          });

          if (!result.answers) {
            res.status(400).json({
              error: "Decision evaluation returned no answers.",
              promptFeedback: result.prompt_feedback,
            });
            return;
          }

          res.json({
            answers: result.answers,
            usage: result.usage,
            modelUsed: "gemini-decision-1",
            evaluatedAt: new Date().toISOString(),
          });
          return;
        } catch (err) {
          if (isQuotaOrCreditError(err)) {
            markModelDepleted("gemini-decision-1");
          } else {
            throw err;
          }
        }
      }

      // Lower-model calibrated rubric evaluation fallback
      const prompt = `Evaluate the oncology scenario below against each rubric question and return strict JSON ONLY matching this exact structure:
{
  "answers": {
    "<questionKey>": {
      // If question has type "noul": { "type": "noul", "noul": true|false, "confidence": 0.0-1.0 }
      // If question has type "choice": { "type": "choice", "choice": "<one of options>", "probabilities": {"<opt>": prob}, "confidence": 0.0-1.0 }
      // If question has type "score": { "type": "score", "score": <integer>, "legend": <copy legend>, "probabilities": {"0": prob, ...}, "confidence": 0.0-1.0 }
    }
  }
}

Scenario Input:
${typeof input === "string" ? input : JSON.stringify(input)}

Questions Specification:
${JSON.stringify(questions)}`;

      const fallback = await generateContentWithLadder(
        ai,
        "gemini-4-hydrogen",
        () => ({
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );

      const raw = (fallback.response.text || "{}")
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      const parsed = JSON.parse(raw) as { answers?: Record<string, unknown> };

      if (!parsed.answers || typeof parsed.answers !== "object") {
        throw new Error("Calibrated fallback returned invalid decision structure.");
      }

      res.json({
        answers: parsed.answers,
        modelUsed: fallback.modelUsed,
        switchedFrom: "gemini-decision-1",
        evaluatedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(extractErrorStatus(err)).json({
        error: sanitizeModelError(err, "Decision rubric scoring"),
      });
    }
  });

  // 4. Playable World Session & Ephemeral Token Minting (models/genie-4, v1beta)
  router.post("/genie/token", async (_req: Request, res: Response) => {
    try {
      if (isModelDepleted("models/genie-4")) {
        res.status(402).json({
          error: sanitizeModelError(new Error("402 RESOURCE_EXHAUSTED"), "Interactive Genie 4 world streaming"),
        });
        return;
      }
      const betaAi = getBetaAiClient();
      const interaction = await betaAi.interactions.create({
        model: "models/genie-4",
        api_version: "v1beta",
      });
      const tokenResp = await betaAi.interactions.authTokens.create(
        interaction.id,
        { api_version: "v1beta" }
      );
      res.json({
        interactionId: interaction.id,
        authToken: tokenResp.auth_token,
      });
    } catch (err) {
      if (isQuotaOrCreditError(err)) {
        markModelDepleted("models/genie-4");
      }
      res.status(extractErrorStatus(err)).json({
        error: sanitizeModelError(err, "Interactive Genie 4 world streaming"),
      });
    }
  });

  // 5. Autonomous Deep Research Agent (deep-research-preview-04-2026 -> instant fallback to gemini-4-hydrogen / gemini-3.5-flash-lite)
  router.post("/deep-research", async (req: Request, res: Response) => {
    try {
      const ai = getAiClient();
      const { query } = req.body as { query?: string };
      if (!query || !query.trim()) {
        res.status(400).json({ error: "Research query is required." });
        return;
      }

      if (!isModelDepleted("deep-research-preview-04-2026")) {
        try {
          const interaction = await ai.interactions.create({
            input: query.trim(),
            agent: "deep-research-preview-04-2026",
            background: true,
            agent_config: {
              type: "deep-research",
              thinking_summaries: "auto",
              visualization: "auto",
            },
          });

          res.json({
            interactionId: interaction.id,
            status: interaction.status || "in_progress",
            modelUsed: "deep-research-preview-04-2026",
          });
          return;
        } catch (err) {
          if (isQuotaOrCreditError(err)) {
            markModelDepleted("deep-research-preview-04-2026");
          } else {
            throw err;
          }
        }
      }

      // Lower-model grounded research synthesis fallback
      const researchPrompt = `Conduct a rigorous multi-section computational oncology & literature synthesis for this research question. Cite specific biological pathways, trial mechanisms, biomarkers, resistance escape routes, and quantitative evidence limitations:

${query.trim()}`;

      const fallback = await generateContentWithLadder(
        ai,
        "gemini-4-hydrogen",
        () => ({
          contents: researchPrompt,
          config: {
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        })
      );

      const jobId = `fallback-dr-${Date.now().toString(36)}`;
      fallbackResearchJobs.set(jobId, {
        id: jobId,
        fullReport: fallback.response.text || "Synthesis completed.",
        thoughts: [
          `Automatically switched from deep-research-preview-04-2026 to ${fallback.modelUsed} with Google Search grounding.`,
        ],
        modelUsed: fallback.modelUsed,
        switchedFrom: "deep-research-preview-04-2026",
      });

      res.json({
        interactionId: jobId,
        status: "completed",
        modelUsed: fallback.modelUsed,
        switchedFrom: "deep-research-preview-04-2026",
      });
    } catch (err) {
      res.status(extractErrorStatus(err)).json({
        error: sanitizeModelError(err, "Deep Research agent"),
      });
    }
  });

  router.get("/deep-research/:id", async (req: Request, res: Response) => {
    try {
      const interactionId = String(req.params.id || "").trim();
      if (!interactionId) {
        res.status(400).json({ error: "Interaction ID is required." });
        return;
      }

      if (interactionId.startsWith("fallback-dr-")) {
        const job = fallbackResearchJobs.get(interactionId);
        if (!job) {
          res.status(404).json({ error: "Research job expired or not found." });
          return;
        }
        res.json({
          id: job.id,
          status: "completed",
          error: null,
          fullReport: job.fullReport,
          thoughts: job.thoughts,
          images: [],
          stepCount: 1,
          modelUsed: job.modelUsed,
          switchedFrom: job.switchedFrom,
        });
        return;
      }

      const ai = getAiClient();
      const result = (await ai.interactions.get(interactionId)) as unknown as {
        id: string;
        status?: string;
        error?: unknown;
        steps?: Array<{
          type?: string;
          content?: Array<{
            type?: string;
            text?: string;
            data?: string;
            mime_type?: string;
          }>;
        }>;
      };

      const thoughts: string[] = [];
      let fullReport = "";
      const images: string[] = [];

      for (const step of result.steps ?? []) {
        if (step.type === "thought") {
          for (const block of step.content ?? []) {
            if (block.text) thoughts.push(block.text);
          }
        } else if (step.type === "model_output") {
          for (const block of step.content ?? []) {
            if (block.type === "text" && block.text) {
              fullReport += block.text;
            } else if (block.type === "image" && block.data) {
              images.push(
                `data:${block.mime_type || "image/png"};base64,${block.data}`
              );
            }
          }
        }
      }

      res.json({
        id: result.id,
        status: result.status || "unknown",
        error: result.error
          ? sanitizeModelError(result.error, "Deep Research job")
          : null,
        fullReport,
        thoughts: thoughts.slice(-12),
        images,
        stepCount: result.steps?.length ?? 0,
      });
    } catch (err) {
      res.status(extractErrorStatus(err)).json({
        error: sanitizeModelError(err, "Deep Research status poll"),
      });
    }
  });

  // 6. Document & File Analysis (gemini-4-hydrogen -> instant fallback to gemini-3.5-flash-lite)
  router.post(
    "/analyze-doc",
    upload.single("file"),
    async (req: Request, res: Response) => {
      try {
        const ai = getAiClient();
        const file = req.file;
        if (!file) {
          res.status(400).json({ error: "Please attach a document or image file." });
          return;
        }
        const question = String(
          req.body.question ||
            "Summarize the key scientific findings, experimental parameters, quantitative endpoints, and caveats."
        ).trim();
        const mode = String(req.body.mode || "summarize").trim();

        const mimeType = normalizeMime(file.originalname, file.mimetype);
        const modeInstruction =
          mode === "extract"
            ? "Extract structured scientific entities, biomarkers, concentrations, endpoints, and numerical tables as clean Markdown sections + JSON code block."
            : mode === "qa"
              ? "Answer the user's question strictly grounded in the uploaded file, citing page/section headings where visible."
              : "Provide an executive scientific summary, key quantitative takeaways, and experimental limitations.";

        const isPlainText =
          mimeType.startsWith("text/") || mimeType === "application/json";

        const parts: Array<Record<string, unknown>> = isPlainText
          ? [
              {
                text: `${modeInstruction}\n\nUser Question: ${question}\n\nDocument (${file.originalname}):\n${file.buffer.toString("utf-8").slice(0, 120000)}`,
              },
            ]
          : [
              {
                inlineData: {
                  data: file.buffer.toString("base64"),
                  mimeType,
                },
              },
              {
                text: `${modeInstruction}\n\nUser Question: ${question}`,
              },
            ];

        const { response, modelUsed, switchedFrom } =
          await generateContentWithLadder(ai, "gemini-4-hydrogen", () => ({
            contents: { parts: parts as never },
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
            },
          }));

        res.json({
          analysis: response.text || "No analysis returned.",
          fileName: file.originalname,
          mimeType,
          sizeBytes: file.size,
          modelUsed,
          switchedFrom,
          analyzedAt: new Date().toISOString(),
        });
      } catch (err) {
        res.status(extractErrorStatus(err)).json({
          error: sanitizeModelError(err, "Document analyzer"),
        });
      }
    }
  );

  // 7. Semantic Search & Multimodal Match (gemini-embedding-2 -> lexical cosine fallback on quota)
  router.post(
    "/semantic-search",
    upload.single("queryFile"),
    async (req: Request, res: Response) => {
      try {
        const ai = getAiClient();
        const queryText = String(req.body.query || "").trim();
        const extraItemsRaw = req.body.extraItems;
        let extraItems: Array<{
          id: string;
          title: string;
          category: string;
          text: string;
          sourceUrl?: string;
        }> = [];
        if (typeof extraItemsRaw === "string" && extraItemsRaw.trim()) {
          try {
            extraItems = JSON.parse(extraItemsRaw);
          } catch {
            // ignore malformed optional JSON
          }
        } else if (Array.isArray(extraItemsRaw)) {
          extraItems = extraItemsRaw;
        }

        const queryParts: Array<
          string | { inlineData: { data: string; mimeType: string } }
        > = [];
        if (queryText) queryParts.push(queryText);
        if (req.file) {
          queryParts.push({
            inlineData: {
              data: req.file.buffer.toString("base64"),
              mimeType: normalizeMime(req.file.originalname, req.file.mimetype),
            },
          });
        }

        if (queryParts.length === 0) {
          res.status(400).json({
            error: "Provide a search query or reference file to match.",
          });
          return;
        }

        const corpus = [
          ...loadLocalResearchCorpus(rootDir),
          ...extraItems.slice(0, 20),
        ];

        if (corpus.length === 0) {
          res.json({ matches: [] });
          return;
        }

        let usedFallbackSearch = isModelDepleted("gemini-embedding-2");
        let queryVec: number[] = [];

        if (!usedFallbackSearch) {
          try {
            const queryEmbedResp = await ai.models.embedContent({
              model: "gemini-embedding-2",
              contents:
                queryParts.length === 1 && typeof queryParts[0] === "string"
                  ? queryParts[0]
                  : ({ parts: queryParts.map((p) => (typeof p === "string" ? { text: p } : p)) } as never),
            });
            queryVec = queryEmbedResp.embeddings?.[0]?.values ?? [];

            const uncached = corpus.filter((item) => {
              const sig = `${item.title}:${item.text.length}:${item.text.slice(0, 48)}`;
              return embeddingCache.get(item.id)?.sig !== sig;
            });

            for (let i = 0; i < uncached.length; i += 8) {
              const batch = uncached.slice(i, i + 8);
              const batchResp = await ai.models.embedContent({
                model: "gemini-embedding-2",
                contents: batch.map((b) => b.text.slice(0, 4000)),
              });
              const vecs = batchResp.embeddings ?? [];
              batch.forEach((b, idx) => {
                const values = vecs[idx]?.values;
                if (values?.length) {
                  const sig = `${b.title}:${b.text.length}:${b.text.slice(0, 48)}`;
                  embeddingCache.set(b.id, { sig, values });
                }
              });
            }
          } catch (err) {
            if (isQuotaOrCreditError(err)) {
              markModelDepleted("gemini-embedding-2");
              usedFallbackSearch = true;
            } else {
              throw err;
            }
          }
        }

        const effectiveQuery =
          queryText ||
          (req.file &&
          normalizeMime(req.file.originalname, req.file.mimetype).startsWith("text/")
            ? req.file.buffer.toString("utf-8").slice(0, 800)
            : req.file?.originalname || "");

        const ranked = corpus
          .map((item) => {
            let score = 0;
            if (!usedFallbackSearch && queryVec.length > 0) {
              const vec = embeddingCache.get(item.id)?.values ?? [];
              score = cosineSimilarity(queryVec, vec);
            } else {
              score = lexicalSimilarity(
                effectiveQuery,
                `${item.title} ${item.category} ${item.text}`
              );
            }
            return {
              id: item.id,
              title: item.title,
              category: item.category,
              snippet: item.text.slice(0, 220),
              sourceUrl: item.sourceUrl,
              similarity: Number(score.toFixed(4)),
            };
          })
          .sort((a, b) => b.similarity - a.similarity)
          .slice(0, 8);

        res.json({
          matches: ranked,
          corpusSize: corpus.length,
          modelUsed: usedFallbackSearch ? "lexical-cosine-fallback" : "gemini-embedding-2",
          searchedAt: new Date().toISOString(),
        });
      } catch (err) {
        res.status(extractErrorStatus(err)).json({
          error: sanitizeModelError(err, "Semantic search"),
        });
      }
    }
  );

  // 8. Text-to-Video & Image-to-Video via Gemini Omni Flash (gemini-omni-1.2-flash)
  router.post(
    "/video",
    upload.single("image"),
    async (req: Request, res: Response) => {
      try {
        if (isModelDepleted("gemini-omni-1.2-flash")) {
          res.status(402).json({
            error: sanitizeModelError(
              new Error("402 RESOURCE_EXHAUSTED"),
              "Video synthesis (gemini-omni-1.2-flash)"
            ),
          });
          return;
        }
        const ai = getAiClient();
        const prompt = String(req.body.prompt || "").trim();
        const aspectRatio = req.body.aspectRatio === "9:16" ? "9:16" : "16:9";
        const duration =
          typeof req.body.duration === "string" &&
          /^(3|4|5|6|7|8|9|10|11|12|13|14|15)s$/.test(req.body.duration)
            ? req.body.duration
            : "5s";
        const resolution =
          req.body.resolution === "360p" || req.body.resolution === "1080p"
            ? req.body.resolution
            : "720p";

        let imageBase64 =
          typeof req.body.imageBase64 === "string" ? req.body.imageBase64 : "";
        let imageMime =
          typeof req.body.imageMimeType === "string"
            ? req.body.imageMimeType
            : "image/png";

        if (req.file) {
          imageBase64 = req.file.buffer.toString("base64");
          imageMime = normalizeMime(req.file.originalname, req.file.mimetype);
        }

        if (!prompt && !imageBase64) {
          res
            .status(400)
            .json({ error: "Provide a video prompt or starting frame image." });
          return;
        }

        const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
        const inputPayload = cleanBase64
          ? [
              {
                type: "image" as const,
                mime_type: imageMime,
                data: cleanBase64,
              },
              {
                type: "text" as const,
                text:
                  prompt ||
                  "Animate natural smooth cellular motion, microvascular perfusion, and delicate optical depth-of-field drift.",
              },
            ]
          : prompt;

        const interaction = (await ai.interactions.create(
          {
            model: "gemini-omni-1.2-flash",
            input: inputPayload as never,
            background: false,
            store: false,
            stream: false,
            response_format: {
              type: "video",
              aspect_ratio: aspectRatio,
              duration,
              resolution,
            },
          },
          { timeout: 300_000 }
        )) as unknown as {
          output_video?: {
            data?: string;
            uri?: string;
            mime_type?: string;
          };
          error?: unknown;
        };

        const videoPart = interaction.output_video;
        if (!videoPart) {
          res.status(502).json({
            error: interaction.error
              ? sanitizeModelError(interaction.error, "Video synthesis")
              : "Video synthesis completed without video output.",
          });
          return;
        }

        let b64 = videoPart.data || "";
        const mime = videoPart.mime_type || "video/mp4";

        if (!b64 && videoPart.uri) {
          const apiKey = requireGeminiApiKey();
          const dl = await fetch(videoPart.uri, {
            headers: { "x-goog-api-key": apiKey },
          });
          if (!dl.ok) {
            res.status(502).json({
              error: `Failed to fetch synthesized video (HTTP ${dl.status}).`,
            });
            return;
          }
          const arr = Buffer.from(await dl.arrayBuffer());
          b64 = arr.toString("base64");
        }

        res.json({
          videoDataUrl: `data:${mime};base64,${b64}`,
          mimeType: mime,
          aspectRatio,
          duration,
          generatedAt: new Date().toISOString(),
        });
      } catch (err) {
        if (isQuotaOrCreditError(err)) {
          markModelDepleted("gemini-omni-1.2-flash");
        }
        res.status(extractErrorStatus(err)).json({
          error: sanitizeModelError(err, "Video synthesis"),
        });
      }
    }
  );

  return router;
}

// Keep Type imported for future structured response refinements
void Type;
