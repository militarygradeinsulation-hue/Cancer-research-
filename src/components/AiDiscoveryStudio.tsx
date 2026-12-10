import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Compass,
  FileText,
  FlaskConical,
  Globe,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Scale,
  Search,
  Send,
  Sparkles,
  Upload,
  Volume2,
} from "lucide-react";
import { labHistory } from "../lab/labBridge";

type StudioTab =
  | "chat"
  | "voice"
  | "deep-research"
  | "decisions"
  | "search-docs";

interface ChatTurn {
  id: string;
  role: "user" | "model";
  text: string;
  modelUsed?: string;
  groundingWeb?: Array<{ title: string; uri: string }>;
  groundingMaps?: Array<{
    title: string;
    uri: string;
    reviewSnippets: string[];
  }>;
}

interface DecisionNoulAnswer {
  type: "noul";
  noul: number;
  confidence: number;
}
interface DecisionChoiceAnswer {
  type: "choice";
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
}
interface DecisionScoreAnswer {
  type: "score";
  score: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
  confidence: number;
}
type AnyDecisionAnswer =
  | DecisionNoulAnswer
  | DecisionChoiceAnswer
  | DecisionScoreAnswer;

interface SemanticMatch {
  id: string;
  title: string;
  category: string;
  snippet: string;
  sourceUrl?: string;
  similarity: number;
}

interface AiDiscoveryStudioProps {
  externalChatPrompt?: { nonce: number; text: string; groundingMode?: "none" | "search" | "maps" };
}

const PERSONAS: Array<{ id: string; label: string; instruction: string }> = [
  {
    id: "oncologist",
    label: "Systems Oncologist",
    instruction:
      "You are a computational systems oncologist. Synthesize multi-pathway signaling convergence, synthetic lethality, PK/PD, and resistance evolution quantitatively without giving patient medical advice.",
  },
  {
    id: "game-theorist",
    label: "Evolutionary Game Theorist",
    instruction:
      "You apply Stackelberg game theory, adaptive therapy, and ecology to suppress clonal resistance escape while explicitly noting model uncertainties.",
  },
  {
    id: "pharmacologist",
    label: "PK/PD & Toxicity Auditor",
    instruction:
      "You audit therapeutic index, blood-brain barrier permeability, CYP450 interactions, liposomal delivery kinetics, and off-tumor hemolysis risks.",
  },
];

const CHAT_MODELS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Balanced)" },
  { id: "gemini-4-carbon", label: "Gemini 4 Carbon (Deep Reasoning)" },
  { id: "gemini-4-neon", label: "Gemini 4 Neon (Interactive Complex)" },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (Ultra-Fast)" },
];

function pcm16ToBase64(floatSamples: Float32Array): string {
  const buf = new ArrayBuffer(floatSamples.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < floatSamples.length; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToPcmFloat32(b64: string): Float32Array {
  const bin = atob(b64);
  const len = Math.floor(bin.length / 2);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const lo = bin.charCodeAt(i * 2);
    const hi = bin.charCodeAt(i * 2 + 1);
    let val = (hi << 8) | lo;
    if (val >= 0x8000) val -= 0x10000;
    out[i] = val / 0x8000;
  }
  return out;
}

function cleanUiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/402|RESOURCE_EXHAUSTED|prepayment|credits are depleted|billing#prepay/i.test(raw)) {
    return "Higher-tier model quota unavailable; standard lower-tier capabilities remain active.";
  }
  return raw.replace(/https:\/\/ai\.(studio|google\.dev)[^\s]*/gi, "").trim();
}

export function AiDiscoveryStudio({
  externalChatPrompt,
}: AiDiscoveryStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>("chat");

  // ── 1. Chat & Grounding State ──
  const [chatModel, setChatModel] = useState<string>("gemini-4-hydrogen");
  const [personaId, setPersonaId] = useState<string>("oncologist");
  const [groundingMode, setGroundingMode] = useState<"none" | "search" | "maps">(
    "search"
  );
  const [chatInput, setChatInput] = useState<string>("");
  const [chatBusy, setChatBusy] = useState<boolean>(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([
    {
      id: "welcome-1",
      role: "model",
      text: "OncoMatrix AI Discovery Partner ready. Switch models (Carbon for deep mechanistic reasoning, Hydrogen for grounded research, Flash-Lite for rapid triage), enable Google Search or Google Maps grounding, or attach telemetry directly from the live cell bench.",
      modelUsed: "gemini-4-hydrogen",
    },
  ]);

  useEffect(() => {
    if (!externalChatPrompt || !externalChatPrompt.text) return;
    setActiveTab("chat");
    setChatInput(externalChatPrompt.text);
    if (externalChatPrompt.groundingMode) {
      setGroundingMode(externalChatPrompt.groundingMode);
    }
  }, [externalChatPrompt]);

  const sendChat = async (customText?: string) => {
    const text = (customText ?? chatInput).trim();
    if (!text || chatBusy) return;
    setChatError(null);
    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    const nextHistory = [...chatTurns, userTurn];
    setChatTurns(nextHistory);
    if (!customText) setChatInput("");
    setChatBusy(true);

    try {
      let userLatLng: { latitude: number; longitude: number } | undefined;
      if (groundingMode === "maps" && "geolocation" in navigator) {
        userLatLng = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) =>
              resolve({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              }),
            () => resolve(undefined),
            { timeout: 2500 }
          );
        });
      }

      const persona =
        PERSONAS.find((p) => p.id === personaId)?.instruction ??
        PERSONAS[0].instruction;
      const latestBench = labHistory()
        .filter((e) => e.res)
        .slice(-3)
        .map(
          (e) =>
            `${e.F?.code || "manual"} on Slide ${e.st}: ${e.res?.kill}% kill, ${e.res?.hemo}% hemolysis, score ${e.res?.score}`
        )
        .join("; ");

      const res = await fetch("/api/studio/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: chatModel,
          systemInstruction: latestBench
            ? `${persona}\nRecent Live Slide Bench Results: ${latestBench}`
            : persona,
          groundingMode,
          userLatLng,
          messages: nextHistory.map((t) => ({ role: t.role, text: t.text })),
        }),
      });
      const json = (await res.json()) as {
        reply?: string;
        modelUsed?: string;
        switchedFrom?: string;
        groundingWeb?: Array<{ title: string; uri: string }>;
        groundingMaps?: Array<{
          title: string;
          uri: string;
          reviewSnippets: string[];
        }>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      if (json.switchedFrom && json.modelUsed) {
        setChatModel(json.modelUsed);
      }
      setChatTurns((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: "model",
          text: json.reply || "(Empty response)",
          modelUsed: json.switchedFrom
            ? `${json.modelUsed} (auto-switched)`
            : json.modelUsed,
          groundingWeb: json.groundingWeb,
          groundingMaps: json.groundingMaps,
        },
      ]);
    } catch (err) {
      setChatError(cleanUiError(err));
    } finally {
      setChatBusy(false);
    }
  };

  // ── 2. Live Voice State (gemini-4-live) ──
  const [voiceName, setVoiceName] = useState<string>("Zephyr");
  const [voiceConnected, setVoiceConnected] = useState<boolean>(false);
  const [voiceConnecting, setVoiceConnecting] = useState<boolean>(false);
  const [micMuted, setMicMuted] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceTranscripts, setVoiceTranscripts] = useState<
    Array<{ id: string; speaker: "You" | "Partner"; text: string }>
  >([]);

  const micMutedRef = useRef(micMuted);
  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  const voiceCleanupRef = useRef<(() => void) | null>(null);

  const stopVoiceSession = () => {
    voiceCleanupRef.current?.();
    voiceCleanupRef.current = null;
    setVoiceConnected(false);
    setVoiceConnecting(false);
  };

  useEffect(() => {
    return () => {
      voiceCleanupRef.current?.();
    };
  }, []);

  const startVoiceSession = async () => {
    if (voiceConnected || voiceConnecting) return;
    setVoiceError(null);
    setVoiceConnecting(true);

    let ws: WebSocket | null = null;
    let inputCtx: AudioContext | null = null;
    let outputCtx: AudioContext | null = null;
    let stream: MediaStream | null = null;
    let processor: ScriptProcessorNode | null = null;
    const activeSources = new Set<AudioBufferSourceNode>();
    let nextStartTime = 0;

    const teardown = () => {
      try {
        processor?.disconnect();
      } catch {
        // ignore
      }
      stream?.getTracks().forEach((t) => t.stop());
      activeSources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // ignore
        }
      });
      activeSources.clear();
      void inputCtx?.close().catch(() => undefined);
      void outputCtx?.close().catch(() => undefined);
      if (ws && ws.readyState < WebSocket.CLOSING) {
        ws.close();
      }
      setVoiceConnected(false);
      setVoiceConnecting(false);
    };
    voiceCleanupRef.current = teardown;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      inputCtx = new AudioContext({ sampleRate: 16000 });
      outputCtx = new AudioContext({ sampleRate: 24000 });

      const proto = location.protocol === "https:" ? "wss" : "ws";
      const benchSummary = labHistory()
        .filter((e) => e.res)
        .slice(-2)
        .map((e) => `${e.F?.code || "manual"} ${e.res?.kill}% kill`)
        .join(", ");

      ws = new WebSocket(
        `${proto}://${location.host}/api/studio/live-voice?voice=${encodeURIComponent(
          voiceName
        )}&context=${encodeURIComponent(benchSummary)}`
      );

      ws.onopen = () => {
        if (!inputCtx || !stream || !ws) return;
        const source = inputCtx.createMediaStreamSource(stream);
        processor = inputCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(inputCtx.destination);
        processor.onaudioprocess = (ev) => {
          if (micMutedRef.current || !ws || ws.readyState !== WebSocket.OPEN) {
            return;
          }
          const b64 = pcm16ToBase64(ev.inputBuffer.getChannelData(0));
          ws.send(JSON.stringify({ audio: b64 }));
        };
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data) as {
          ready?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          interrupted?: boolean;
          error?: string;
          closed?: boolean;
        };

        if (msg.ready) {
          setVoiceConnecting(false);
          setVoiceConnected(true);
        }
        if (msg.error) {
          setVoiceError(msg.error);
          teardown();
          return;
        }
        if (msg.closed) {
          teardown();
          return;
        }
        if (msg.interrupted && outputCtx) {
          activeSources.forEach((s) => {
            try {
              s.stop();
            } catch {
              // ignore
            }
          });
          activeSources.clear();
          nextStartTime = outputCtx.currentTime;
        }
        if (msg.inputTranscript) {
          setVoiceTranscripts((prev) => [
            ...prev.slice(-14),
            {
              id: `vt-u-${Date.now()}-${Math.random()}`,
              speaker: "You",
              text: msg.inputTranscript!,
            },
          ]);
        }
        if (msg.outputTranscript) {
          setVoiceTranscripts((prev) => [
            ...prev.slice(-14),
            {
              id: `vt-m-${Date.now()}-${Math.random()}`,
              speaker: "Partner",
              text: msg.outputTranscript!,
            },
          ]);
        }
        if (msg.audio && outputCtx) {
          const samples = base64ToPcmFloat32(msg.audio);
          const audioBuf = outputCtx.createBuffer(1, samples.length, 24000);
          audioBuf.getChannelData(0).set(samples);
          const srcNode = outputCtx.createBufferSource();
          srcNode.buffer = audioBuf;
          srcNode.connect(outputCtx.destination);
          const startAt = Math.max(outputCtx.currentTime, nextStartTime);
          srcNode.start(startAt);
          nextStartTime = startAt + audioBuf.duration;
          activeSources.add(srcNode);
          srcNode.onended = () => activeSources.delete(srcNode);
        }
      };

      ws.onerror = () => {
        setVoiceError("WebSocket connection to Gemini Live failed.");
        teardown();
      };
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? err.message
          : "Microphone access or audio initialization failed."
      );
      teardown();
    }
  };

  // ── 3. Deep Research Agent State (deep-research-preview-04-2026) ──
  const [drQuery, setDrQuery] = useState<string>(
    "Evaluate synthetic lethality combinations targeting KRAS G12C/G12D adaptive bypass and GPX4 ferroptosis vulnerability in pancreatic & NSCLC models, citing recent clinical trials."
  );
  const [drId, setDrId] = useState<string | null>(null);
  const [drStatus, setDrStatus] = useState<string>("idle");
  const [drThoughts, setDrThoughts] = useState<string[]>([]);
  const [drReport, setDrReport] = useState<string>("");
  const [drImages, setDrImages] = useState<string[]>([]);
  const [drError, setDrError] = useState<string | null>(null);
  const drPollRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (drPollRef.current) clearInterval(drPollRef.current);
    };
  }, []);

  const startDeepResearch = async () => {
    if (!drQuery.trim()) return;
    if (drPollRef.current) clearInterval(drPollRef.current);
    setDrError(null);
    setDrThoughts([]);
    setDrReport("");
    setDrImages([]);
    setDrStatus("starting");

    try {
      const res = await fetch("/api/studio/deep-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: drQuery.trim() }),
      });
      const json = (await res.json()) as {
        interactionId?: string;
        status?: string;
        error?: string;
      };
      if (!res.ok || !json.interactionId) {
        throw new Error(json.error || `Failed to launch research (${res.status})`);
      }
      const interactionId = json.interactionId;
      setDrId(interactionId);
      setDrStatus(json.status || "in_progress");

      const pollOnce = async () => {
        try {
          const pRes = await fetch(`/api/studio/deep-research/${interactionId}`);
          const pJson = (await pRes.json()) as {
            status?: string;
            thoughts?: string[];
            fullReport?: string;
            images?: string[];
            error?: string | null;
          };
          if (!pRes.ok) {
            throw new Error(pJson.error || `Polling failed (${pRes.status})`);
          }
          setDrStatus(pJson.status || "in_progress");
          if (pJson.thoughts) setDrThoughts(pJson.thoughts);
          if (pJson.fullReport) setDrReport(pJson.fullReport);
          if (pJson.images) setDrImages(pJson.images);
          if (pJson.status === "completed" || pJson.status === "failed") {
            if (drPollRef.current) {
              clearInterval(drPollRef.current);
              drPollRef.current = null;
            }
            if (pJson.status === "failed") {
              setDrError(pJson.error || "Deep Research agent reported failure.");
            }
          }
        } catch (err) {
          setDrError(err instanceof Error ? err.message : String(err));
          if (drPollRef.current) {
            clearInterval(drPollRef.current);
            drPollRef.current = null;
          }
        }
      };

      if (json.status === "completed") {
        void pollOnce();
      } else {
        drPollRef.current = window.setInterval(pollOnce, 5000);
      }
    } catch (err) {
      setDrStatus("failed");
      setDrError(cleanUiError(err));
    }
  };

  // ── 4. Decisions API Rubric State (gemini-decision-1) ──
  const [decInput, setDecInput] = useState<string>(
    "Candidate Construct OMX-HER2-GPX4: Dual-payload antibody-degrader targeting ERBB2+ tumor membranes paired with liposomal RSL3 ferroptosis sensitizer under sequential pulses (EC50 = 0.024 uM, BBB Kp,uu = 0.42, in-silico tumor kill 84% vs 2.1% RBC hemolysis)."
  );
  const [decBusy, setDecBusy] = useState<boolean>(false);
  const [decError, setDecError] = useState<string | null>(null);
  const [decAnswers, setDecAnswers] = useState<Record<
    string,
    AnyDecisionAnswer
  > | null>(null);

  const runDecisionTriage = async () => {
    if (!decInput.trim() || decBusy) return;
    setDecBusy(true);
    setDecError(null);
    try {
      const res = await fetch("/api/studio/decide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: decInput.trim(),
          questions: {
            translational_viable: {
              type: "noul",
              instructions:
                "Does this candidate construct demonstrate scientifically plausible selectivity and translational potential warranting further preclinical screening?",
              criteria: {
                true_description:
                  "Mechanistically coherent targets, strong tumor kill-to-hemolysis margin, clear delivery strategy.",
                false_description:
                  "Vague mechanism, severe overlapping systemic toxicity, or physically implausible pharmacokinetics.",
              },
            },
            bbb_penetrant: {
              type: "noul",
              instructions:
                "Is the described agent or construct likely to achieve effective CNS blood-brain barrier penetration?",
              criteria: {
                true_description:
                  "Explicit BBB shuttle, small lipophilic CNS-penetrant structure, or high Kp,uu >= 0.6.",
                false_description:
                  "Large unmodified antibody or low Kp,uu without transcytosis vector.",
              },
            },
            mechanism_bucket: {
              type: "choice",
              instructions:
                "Which primary oncology therapeutic class best categorizes this candidate?",
              criteria: {
                rtk_targeted: "Receptor tyrosine kinase inhibitor, clamp, or HER2/EGFR biologic.",
                dna_damage: "Chemotherapy crosslinker, PARP, ATR, or topoisomerase poison.",
                ferroptosis_metabolic: "GPX4, ROS, Warburg, or metabolic starvation sensitizer.",
                immuno_conjugate: "Checkpoint blockade, bispecific T-cell engager, or ADC.",
                other: "Any modality outside these four core categories.",
              },
            },
            selectivity_rubric: {
              type: "score",
              instructions:
                "Rate the scientific rigor and therapeutic selectivity window of this proposal.",
              criteria: [
                "Insufficient evidence or unacceptable hematologic toxicity",
                "Early exploratory hypothesis with major PK/delivery bottlenecks",
                "Solid multi-pathway synergy with manageable safety tradeoffs",
                "High-precision benchmark candidate with strong therapeutic index",
              ],
            },
          },
        }),
      });
      const json = (await res.json()) as {
        answers?: Record<string, AnyDecisionAnswer>;
        error?: string;
      };
      if (!res.ok || !json.answers) {
        throw new Error(json.error || `Decisions API returned ${res.status}`);
      }
      setDecAnswers(json.answers);
    } catch (err) {
      setDecError(cleanUiError(err));
    } finally {
      setDecBusy(false);
    }
  };

  // ── 5. Semantic Search & Document Analyzer State ──
  const [semQuery, setSemQuery] = useState<string>(
    "adaptive pulsing schedule preventing resistant clone escape under ferroptosis pressure"
  );
  const [semFile, setSemFile] = useState<File | null>(null);
  const [semBusy, setSemBusy] = useState<boolean>(false);
  const [semMatches, setSemMatches] = useState<SemanticMatch[]>([]);
  const [semError, setSemError] = useState<string | null>(null);

  const [docFile, setDocFile] = useState<File | null>(null);
  const [docMode, setDocMode] = useState<"summarize" | "extract" | "qa">(
    "summarize"
  );
  const [docQuestion, setDocQuestion] = useState<string>(
    "Summarize endpoints, mechanisms, dose thresholds, and safety caveats."
  );
  const [docBusy, setDocBusy] = useState<boolean>(false);
  const [docResult, setDocResult] = useState<string>("");
  const [docError, setDocError] = useState<string | null>(null);

  const runSemanticSearch = async () => {
    if ((!semQuery.trim() && !semFile) || semBusy) return;
    setSemBusy(true);
    setSemError(null);
    try {
      const form = new FormData();
      form.append("query", semQuery.trim());
      if (semFile) form.append("queryFile", semFile);
      const benchItems = labHistory()
        .filter((e) => e.res)
        .slice(-10)
        .map((e) => ({
          id: `bench-${e.id}`,
          title: `${e.who}: ${e.F?.code || "Manual"} on Slide ${e.st}`,
          category: `Live Bench (${e.res?.mode})`,
          text: `${e.msg} — Kill ${e.res?.kill}%, Hemolysis ${e.res?.hemo}%, Score ${e.res?.score}`,
        }));
      form.append("extraItems", JSON.stringify(benchItems));

      const res = await fetch("/api/studio/semantic-search", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        matches?: SemanticMatch[];
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Search error ${res.status}`);
      setSemMatches(json.matches || []);
    } catch (err) {
      setSemError(cleanUiError(err));
    } finally {
      setSemBusy(false);
    }
  };

  const runDocAnalysis = async () => {
    if (!docFile || docBusy) return;
    setDocBusy(true);
    setDocError(null);
    try {
      const form = new FormData();
      form.append("file", docFile);
      form.append("mode", docMode);
      form.append("question", docQuestion.trim());
      const res = await fetch("/api/studio/analyze-doc", {
        method: "POST",
        body: form,
      });
      const json = (await res.json()) as {
        analysis?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || `Analysis error ${res.status}`);
      setDocResult(json.analysis || "");
    } catch (err) {
      setDocError(cleanUiError(err));
    } finally {
      setDocBusy(false);
    }
  };

  return (
    <section id="ai-discovery-studio" className="space-y-4 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600">
            <Sparkles size={15} /> Multimodal AI Research & Decision Suite
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
            AI Scientist Partner, Voice Bench, Deep Research & Decision Triage
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Converse with specialized AI research personas grounded in Search or Maps, collaborate hands-free over real-time voice, score candidate formulas with calibrated Decision probabilities, and run deep autonomous literature syntheses.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "chat", label: "AI Chat & Grounding", icon: Bot },
            { id: "voice", label: "Live Voice (4-Live)", icon: Volume2 },
            { id: "deep-research", label: "Deep Research", icon: Compass },
            { id: "decisions", label: "Decision Triage", icon: Scale },
            { id: "search-docs", label: "Search & Docs", icon: FileText },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as StudioTab)}
              className={
                "px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors " +
                (activeTab === id
                  ? "bg-sky-700 border-sky-500 text-white"
                  : "bg-white border-slate-200 text-slate-700 hover:border-sky-500")
              }
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── TAB 1: CHAT & GROUNDING ── */}
      {activeTab === "chat" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value)}
                aria-label="Select AI Model"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                {CHAT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <select
                value={personaId}
                onChange={(e) => setPersonaId(e.target.value)}
                aria-label="Select Research Persona"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900"
              >
                {PERSONAS.map((p) => (
                  <option key={p.id} value={p.id}>
                    Persona: {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 mr-1">Grounding:</span>
              {(
                [
                  ["none", "None", Bot],
                  ["search", "Google Search", Globe],
                  ["maps", "Google Maps", MapPin],
                ] as const
              ).map(([mode, lbl, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setGroundingMode(mode)}
                  className={
                    "px-2.5 py-1 rounded-md text-xs font-medium border flex items-center gap-1 " +
                    (groundingMode === mode
                      ? "bg-cyan-100 border-cyan-500 text-cyan-900"
                      : "bg-slate-50 border-slate-200 text-slate-700")
                  }
                >
                  <Icon size={12} /> {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {chatTurns.map((turn) => (
              <div
                key={turn.id}
                className={
                  "rounded-xl px-4 py-3 text-sm leading-relaxed " +
                  (turn.role === "user"
                    ? "bg-slate-100 text-slate-900 ml-8 border border-slate-200"
                    : "bg-slate-50 text-slate-800 mr-8 border border-slate-200")
                }
              >
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 mb-1">
                  <span>{turn.role === "user" ? "Researcher" : "OncoMatrix AI"}</span>
                  {turn.modelUsed && <span>{turn.modelUsed}</span>}
                </div>
                <div className="whitespace-pre-wrap">{turn.text}</div>

                {turn.groundingWeb && turn.groundingWeb.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200 flex flex-wrap gap-2">
                    {turn.groundingWeb.map((src, idx) => (
                      <a
                        key={`${src.uri}-${idx}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-cyan-600 hover:underline bg-white px-2 py-0.5 rounded border border-slate-200"
                      >
                        {src.title}
                      </a>
                    ))}
                  </div>
                )}

                {turn.groundingMaps && turn.groundingMaps.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-200 space-y-1.5">
                    {turn.groundingMaps.map((place, idx) => (
                      <div
                        key={`${place.uri}-${idx}`}
                        className="text-xs bg-white rounded border border-slate-200 p-2"
                      >
                        <a
                          href={place.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-sky-600 hover:underline"
                        >
                          {place.title} (Google Maps)
                        </a>
                        {place.reviewSnippets.slice(0, 2).map((snip, sIdx) => (
                          <p
                            key={sIdx}
                            className="text-[11px] text-slate-600 mt-1"
                          >
                            “{snip}”
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {chatError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {chatError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendChat();
            }}
            className="flex flex-wrap gap-2"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about synthetic lethality, resistance dynamics, recent FDA approvals, or nearby cancer trial hospitals…"
              className="flex-1 min-w-[260px] rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                const top = labHistory()
                  .filter((e) => e.res)
                  .slice(-1)[0];
                void sendChat(
                  top
                    ? `Analyze the latest slide readout (${top.F?.code || "manual"} on Slide ${top.st}: ${top.res?.kill}% kill, ${top.res?.hemo}% hemolysis, score ${top.res?.score}) and propose a next mechanistic improvement.`
                    : "Propose a 2-wave adaptive drug regimen minimizing tumor persister cells while limiting hematologic hemolysis."
                );
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:border-sky-500 text-xs font-medium text-slate-800 flex items-center gap-1"
            >
              <FlaskConical size={13} /> Analyze Latest Bench Run
            </button>
            <button
              type="submit"
              disabled={chatBusy}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {chatBusy ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Send size={14} />
              )}
              Send
            </button>
          </form>
        </div>
      )}

      {/* ── TAB 2: LIVE VOICE CONVERSATION ── */}
      {activeTab === "voice" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Real-Time Voice Bench Consultation (Gemini 4 Live)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Bidirectional 16kHz microphone capture and 24kHz low-latency spoken dialogue synced with your active slide context.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={voiceName}
                disabled={voiceConnected || voiceConnecting}
                onChange={(e) => setVoiceName(e.target.value)}
                aria-label="Select Voice"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900"
              >
                {["Zephyr", "Puck", "Charon", "Kore", "Fenrir"].map((v) => (
                  <option key={v} value={v}>
                    Voice: {v}
                  </option>
                ))}
              </select>

              {voiceConnected ? (
                <>
                  <button
                    type="button"
                    onClick={() => setMicMuted((m) => !m)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 flex items-center gap-1.5"
                  >
                    {micMuted ? <MicOff size={14} /> : <Mic size={14} />}
                    {micMuted ? "Unmute Mic" : "Mute Mic"}
                  </button>
                  <button
                    type="button"
                    onClick={stopVoiceSession}
                    className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold"
                  >
                    End Voice Session
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={voiceConnecting}
                  onClick={() => void startVoiceSession()}
                  className="px-4 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  {voiceConnecting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Mic size={14} />
                  )}
                  {voiceConnecting ? "Connecting Live…" : "Start Live Voice"}
                </button>
              )}
            </div>
          </div>

          {voiceError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {voiceError}
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 min-h-[200px] max-h-[300px] overflow-y-auto space-y-2">
            {voiceTranscripts.length === 0 ? (
              <p className="text-xs text-slate-500">
                {voiceConnected
                  ? "Connected and listening — speak naturally to discuss experimental design, mechanisms, or slide findings."
                  : "Press Start Live Voice to grant microphone access and begin speaking with Dr. OncoMatrix Live."}
              </p>
            ) : (
              voiceTranscripts.map((t) => (
                <div key={t.id} className="text-xs leading-relaxed">
                  <span
                    className={
                      "font-mono font-semibold mr-2 " +
                      (t.speaker === "You" ? "text-cyan-600" : "text-sky-600")
                    }
                  >
                    [{t.speaker}]
                  </span>
                  <span className="text-slate-800">{t.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: DEEP RESEARCH AGENT ── */}
      {activeTab === "deep-research" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Autonomous Multi-Step Deep Research (deep-research-preview-04-2026)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Launches background multi-step web & scientific synthesis with live reasoning summaries and cited comparative tables. Runs asynchronously (~1–4 minutes depending on complexity).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <textarea
              rows={2}
              value={drQuery}
              onChange={(e) => setDrQuery(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
            />
            <button
              type="button"
              onClick={() => void startDeepResearch()}
              disabled={drStatus === "in_progress" || drStatus === "starting"}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold shrink-0 flex items-center justify-center gap-1.5"
            >
              {drStatus === "in_progress" || drStatus === "starting" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Compass size={14} />
              )}
              Run Deep Research
            </button>
          </div>

          {drId && (
            <div className="text-xs font-mono text-slate-600">
              Session ID: {drId} · Status: <span className="text-sky-600">{drStatus}</span>
            </div>
          )}

          {drError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {drError}
            </div>
          )}

          {drThoughts.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
              <div className="text-[11px] font-mono font-semibold text-cyan-600">
                Agent Investigation Log
              </div>
              {drThoughts.map((th, idx) => (
                <div key={idx} className="text-xs text-slate-600 leading-snug">
                  • {th}
                </div>
              ))}
            </div>
          )}

          {drReport && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="text-xs font-semibold text-sky-600">
                Synthesized Deep Research Report
              </div>
              <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed max-h-[420px] overflow-y-auto">
                {drReport}
              </div>
              {drImages.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3 pt-2">
                  {drImages.map((src, i) => (
                    <img
                      key={i}
                      src={src}
                      alt={`Research synthesis visualization ${i + 1}`}
                      className="rounded-lg border border-slate-200 w-full"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 4: DECISIONS API TRIAGE ── */}
      {activeTab === "decisions" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Calibrated Decision Triage & Rubric Scoring (gemini-decision-1)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Zero-output-token calibrated probability gates (yes/no), multi-class mechanism routing, and ordered rubric scoring.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void runDecisionTriage()}
              disabled={decBusy}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {decBusy ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Scale size={14} />
              )}
              Evaluate Regimen
            </button>
          </div>

          <textarea
            rows={3}
            value={decInput}
            onChange={(e) => setDecInput(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900"
          />

          {decError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {decError}
            </div>
          )}

          {decAnswers && (
            <div className="grid md:grid-cols-2 gap-3">
              {Object.entries(decAnswers).map(([key, ans]) => (
                <div
                  key={key}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {key}
                    </span>
                    <span className="font-mono text-[11px] text-cyan-600">
                      conf {(ans.confidence * 100).toFixed(1)}%
                    </span>
                  </div>

                  {ans.type === "noul" && (
                    <div className="space-y-1">
                      <div className="text-xs text-slate-700">
                        P(True) = <strong>{(ans.noul * 100).toFixed(1)}%</strong>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className="h-full bg-sky-600"
                          style={{ width: `${Math.round(ans.noul * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {ans.type === "choice" && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-sky-600 font-semibold">
                        Top Class: {ans.choice}
                      </div>
                      {Object.entries(ans.probabilities).map(([opt, prob]) => (
                        <div
                          key={opt}
                          className="flex items-center justify-between text-[11px] font-mono text-slate-600"
                        >
                          <span>{opt}</span>
                          <span>{(prob * 100).toFixed(1)}%</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {ans.type === "score" && (
                    <div className="space-y-1.5">
                      <div className="text-xs text-slate-700">
                        Expected Rubric Score:{" "}
                        <strong>
                          {ans.score.toFixed(2)} /{" "}
                          {Math.max(1, Object.keys(ans.legend).length - 1)}
                        </strong>
                      </div>
                      {Object.entries(ans.legend).map(([idxStr, label]) => (
                        <div
                          key={idxStr}
                          className="flex items-center justify-between gap-2 text-[11px] text-slate-600"
                        >
                          <span className="truncate">
                            [{idxStr}] {label}
                          </span>
                          <span className="font-mono shrink-0">
                            {((ans.probabilities[idxStr] || 0) * 100).toFixed(0)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 5: SEMANTIC SEARCH & DOCUMENT ANALYZER ── */}
      {activeTab === "search-docs" && (
        <div className="grid lg:grid-cols-2 gap-4">
          {/* Semantic Search (gemini-embedding-2) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Search size={15} className="text-sky-600" /> Smart Semantic & Multimodal Search (gemini-embedding-2)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Ranks collective research papers and live bench results by vector cosine similarity using text or an uploaded image/file.
              </p>
            </div>

            <div className="space-y-2">
              <input
                value={semQuery}
                onChange={(e) => setSemQuery(e.target.value)}
                placeholder="Search mechanism, biomarker, or hypothesis…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs text-slate-600 flex items-center gap-1.5 cursor-pointer">
                  <Upload size={13} />
                  <span>{semFile ? semFile.name : "Optional reference image/audio"}</span>
                  <input
                    type="file"
                    accept="image/*,audio/*,.txt,.pdf"
                    onChange={(e) => setSemFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void runSemanticSearch()}
                  disabled={semBusy}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  {semBusy ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Search size={13} />
                  )}
                  Match Corpus
                </button>
              </div>
            </div>

            {semError && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {semError}
              </div>
            )}

            <div className="space-y-2 max-h-[300px] overflow-y-auto">
              {semMatches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      {m.title}
                    </span>
                    <span className="font-mono text-[11px] text-sky-600 shrink-0">
                      sim {(m.similarity * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-cyan-600">
                    {m.category}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {m.snippet}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Document & File Analyzer (gemini-4-hydrogen) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <FileText size={15} className="text-sky-600" /> Document & Lab Data Analyzer (gemini-4-hydrogen)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Upload .pdf, .docx, .xlsx, .pptx, .csv, .txt, or microscopy images to summarize endpoints, extract tables, and ask grounded questions.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex-1 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer hover:border-sky-500 flex items-center gap-2">
                  <Upload size={14} className="text-sky-600" />
                  <span className="truncate">
                    {docFile
                      ? `${docFile.name} (${Math.round(docFile.size / 1024)} KB)`
                      : "Choose PDF, DOCX, XLSX, PPTX, CSV, or Image…"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,.md,.json,image/*"
                    onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <select
                  value={docMode}
                  onChange={(e) =>
                    setDocMode(
                      e.target.value as "summarize" | "extract" | "qa"
                    )
                  }
                  aria-label="Analysis Mode"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="summarize">Summarize</option>
                  <option value="extract">Extract Structured Data</option>
                  <option value="qa">Grounded Q&A</option>
                </select>
              </div>

              <div className="flex gap-2">
                <input
                  value={docQuestion}
                  onChange={(e) => setDocQuestion(e.target.value)}
                  placeholder="Question or extraction instruction…"
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
                <button
                  type="button"
                  disabled={!docFile || docBusy}
                  onClick={() => void runDocAnalysis()}
                  className="px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  {docBusy ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <FileText size={13} />
                  )}
                  Analyze
                </button>
              </div>
            </div>

            {docError && (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {docError}
              </div>
            )}

            {docResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-[260px] overflow-y-auto text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                {docResult}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
