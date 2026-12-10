import { GoogleGenAI, ThinkingLevel } from "@google/genai";

export function resolveGeminiApiKey(): string {
  const key =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    process.env.API_KEY ||
    "";
  return key.trim();
}

export function requireGeminiApiKey(): string {
  const key = resolveGeminiApiKey();
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not configured in environment secrets."
    );
  }
  return key;
}

const HEADERS = { "User-Agent": "aistudio-build" };

let cachedKey: string | null = null;
let cachedAi: GoogleGenAI | null = null;
let cachedBetaAi: GoogleGenAI | null = null;
let cachedImageBetaAi: GoogleGenAI | null = null;
let cachedLiveAi: GoogleGenAI | null = null;

function ensureClients() {
  const key = requireGeminiApiKey();
  if (key !== cachedKey) {
    cachedKey = key;
    cachedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: HEADERS },
    });
    cachedBetaAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: "v1beta",
      httpOptions: { headers: HEADERS },
    });
    cachedImageBetaAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        apiVersion: "v1beta",
        timeout: 300_000,
        headers: HEADERS,
      },
    });
    cachedLiveAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: "v1beta",
      httpOptions: { headers: HEADERS },
    });
  }
}

export function getAiClient(): GoogleGenAI {
  ensureClients();
  return cachedAi!;
}

export function getBetaAiClient(): GoogleGenAI {
  ensureClients();
  return cachedBetaAi!;
}

export function getImageBetaAiClient(): GoogleGenAI {
  ensureClients();
  return cachedImageBetaAi!;
}

export function getLiveAiClient(): GoogleGenAI {
  ensureClients();
  return cachedLiveAi!;
}

// ── Automatic Lower-Model Depletion Cache & Fallback Helpers ──

const DEPLETED_TTL_MS = 5 * 60 * 1000;
const depletedModels = new Map<string, number>();

export function isModelDepleted(model: string): boolean {
  const until = depletedModels.get(model);
  if (!until) return false;
  if (Date.now() > until) {
    depletedModels.delete(model);
    return false;
  }
  return true;
}

export function markModelDepleted(model: string) {
  depletedModels.set(model, Date.now() + DEPLETED_TTL_MS);
}

export function extractErrorStatus(err: unknown): number {
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec.status === "number" && rec.status >= 400 && rec.status < 600) {
      return rec.status;
    }
    if (typeof rec.code === "number" && rec.code >= 400 && rec.code < 600) {
      return rec.code;
    }
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("GEMINI_API_KEY is not configured")) return 503;
  if (msg.includes('"code":402') || msg.includes("402") || /prepayment|credits are depleted/i.test(msg)) {
    return 402;
  }
  if (msg.includes('"code":429') || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return 429;
  }
  if (msg.includes('"code":400') || msg.includes("INVALID_ARGUMENT")) return 400;
  if (msg.includes('"code":403') || msg.includes("PERMISSION_DENIED")) return 403;
  if (msg.includes('"code":404') || msg.includes("NOT_FOUND")) return 404;
  return 500;
}

export function isQuotaOrCreditError(err: unknown): boolean {
  const status = extractErrorStatus(err);
  if (status === 402 || status === 429) return true;
  const msg = err instanceof Error ? err.message : String(err);
  return /RESOURCE_EXHAUSTED|prepayment|credits are depleted|quota|billing#prepay/i.test(
    msg
  );
}

export function sanitizeModelError(
  err: unknown,
  contextLabel = "AI request"
): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (isQuotaOrCreditError(err)) {
    return `${contextLabel} could not run on the higher-tier model under current usage limits; please retry or use the standard lower-tier capabilities (Chat, SVG Diagramming, Doc Analysis, Semantic Search, Live Lab, and 3D Viewport).`;
  }
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: string };
    };
    if (parsed?.error?.message) {
      return parsed.error.message.replace(/https:\/\/ai\.(studio|google\.dev)[^\s]*/gi, "").trim();
    }
  } catch {
    // plain text error
  }
  return raw.replace(/https:\/\/ai\.(studio|google\.dev)[^\s]*/gi, "").trim();
}

const TEXT_LADDER_BY_REQUEST: Record<string, string[]> = {
  "gemini-4-carbon": [
    "gemini-4-carbon",
    "gemini-4-neon",
    "gemini-4-hydrogen",
    "gemini-3.5-flash-lite",
  ],
  "gemini-4-neon": [
    "gemini-4-neon",
    "gemini-4-hydrogen",
    "gemini-3.5-flash-lite",
  ],
  "gemini-4-hydrogen": ["gemini-4-hydrogen", "gemini-3.5-flash-lite"],
  "gemini-3.5-flash-lite": ["gemini-3.5-flash-lite"],
};

export function buildTextModelLadder(requestedModel: string): string[] {
  const base =
    TEXT_LADDER_BY_REQUEST[requestedModel] ?? [
      "gemini-4-hydrogen",
      "gemini-3.5-flash-lite",
    ];
  const filtered = base.filter((m, idx) => idx === base.length - 1 || !isModelDepleted(m));
  return filtered.length > 0 ? filtered : ["gemini-3.5-flash-lite"];
}

export async function generateContentWithLadder(
  ai: GoogleGenAI,
  requestedModel: string,
  buildRequest: (model: string) => {
    contents: Parameters<typeof ai.models.generateContent>[0]["contents"];
    config?: Record<string, unknown>;
  }
) {
  const ladder = buildTextModelLadder(requestedModel);
  let lastErr: unknown = null;

  for (let i = 0; i < ladder.length; i++) {
    const model = ladder[i];
    try {
      const req = buildRequest(model);
      const cfg = req.config ? { ...req.config } : undefined;
      if (cfg && model === "gemini-3.5-flash-lite") {
        // Never send unsupported Gemini-4 thinking levels or Google Maps grounding if incompatible on flash-lite
        delete cfg.thinkingConfig;
      }
      const response = await ai.models.generateContent({
        model,
        contents: req.contents,
        config: cfg as Parameters<typeof ai.models.generateContent>[0]["config"],
      });
      return {
        response,
        modelUsed: model,
        switchedFrom: model !== requestedModel ? requestedModel : undefined,
      };
    } catch (err) {
      lastErr = err;
      if (isQuotaOrCreditError(err)) {
        markModelDepleted(model);
        continue;
      }
      // If a higher model rejected a tool/config, try the next lower model anyway before failing
      if (i < ladder.length - 1) {
        continue;
      }
      throw err;
    }
  }

  throw lastErr ?? new Error("All candidate models failed");
}

export { ThinkingLevel };
