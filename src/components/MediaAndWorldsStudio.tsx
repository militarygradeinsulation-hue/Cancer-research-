import { useEffect, useMemo, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { GoogleGenAI } from "@google/genai";
import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Loader2,
  Palette,
  PenTool,
  Play,
  Square,
  Upload,
} from "lucide-react";

type MediaTab = "svg" | "video" | "genie";

interface SvgLayerModel {
  id: string;
  label: string;
  visible: boolean;
  tint: string;
}

interface SvgTextNodeModel {
  index: number;
  text: string;
}

interface MediaAndWorldsStudioProps {
  externalVideoSeed?: {
    nonce: number;
    imageDataUrl: string;
    prompt: string;
  };
}

const SVG_PRESETS = [
  "Clean scientific vector diagram with labeled <g> layers showing a Carcinoma Cell Membrane, Docked ERBB2/EGFR Inhibitor Clamp, Downstream RAS-PI3K Signaling Arrows, and Ferroptosis Lipid Peroxidation Core.",
  "Vector cross-section diagram with distinct <g> layers showing a Perfused Tumor Capillary Vessel, Red Blood Cells, Infiltrating CD8+ T-Cells, and Liposomal Nanoparticle Delivery.",
];

const GENIE_WORLD_PRESETS = [
  {
    label: "Nanobot Vascular Lumen Dive",
    prompt:
      "First-person microscopic POV gliding steadily forward from frame 0 through a translucent sunlit microvascular lumen alongside biconcave red blood cells and glowing immune T-cells approaching an iridescent cellular spheroid wall, smooth fluid acoustics.",
  },
  {
    label: "Tumor Extracellular Matrix Flight",
    prompt:
      "Continuous forward first-person micro-probe flight from frame 0 drifting smoothly between fibrous collagen matrix strands and glowing blue-green lipid membranes with floating vesicles, subtle fluid ripple acoustics.",
  },
];

function buildEditableSvg(
  rawSanitizedSvg: string,
  layers: SvgLayerModel[],
  textEdits: SvgTextNodeModel[]
): string {
  if (!rawSanitizedSvg) return "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSanitizedSvg, "image/svg+xml");
    const svgEl = doc.querySelector("svg");
    if (!svgEl) return rawSanitizedSvg;

    const topGroups = Array.from(svgEl.children).filter(
      (el) => el.tagName.toLowerCase() === "g"
    );

    if (layers.length > 0 && topGroups.length > 0) {
      const byId = new Map<string, Element>();
      topGroups.forEach((g, idx) => {
        const gid = g.getAttribute("id") || `layer-${idx}`;
        g.setAttribute("id", gid);
        byId.set(gid, g);
      });

      // Reorder and restyle per layers array
      for (const layer of layers) {
        const g = byId.get(layer.id);
        if (!g) continue;
        svgEl.appendChild(g);
        g.setAttribute("display", layer.visible ? "inline" : "none");
        if (layer.tint) {
          g.querySelectorAll("path,circle,ellipse,rect,polygon").forEach(
            (shape) => {
              const curFill = shape.getAttribute("fill");
              if (curFill && curFill !== "none") {
                shape.setAttribute("fill", layer.tint);
              }
            }
          );
        }
      }
    }

    const textEls = Array.from(svgEl.querySelectorAll("text"));
    textEdits.forEach((item) => {
      const target = textEls[item.index];
      if (target) {
        target.textContent = item.text;
      }
    });

    const serialized = new XMLSerializer().serializeToString(svgEl);
    return DOMPurify.sanitize(serialized, { USE_PROFILES: { svg: true } });
  } catch {
    return rawSanitizedSvg;
  }
}

function cleanMediaError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/402|RESOURCE_EXHAUSTED|prepayment|credits are depleted|billing#prepay/i.test(raw)) {
    return "This media modality requires active media quota; standard SVG Diagramming, AI Chat, Deep Research, and 3D Oncology Viewport remain active.";
  }
  return raw.replace(/https:\/\/ai\.(studio|google\.dev)[^\s]*/gi, "").trim();
}

export function MediaAndWorldsStudio({
  externalVideoSeed,
}: MediaAndWorldsStudioProps) {
  const [activeTab, setActiveTab] = useState<MediaTab>("svg");

  // ── 1. Editable Layered SVG (gemini-nano-banana-3) ──
  const [svgPrompt, setSvgPrompt] = useState<string>(SVG_PRESETS[0]);
  const [svgAspect, setSvgAspect] = useState<"16:9" | "1:1" | "4:3">("16:9");
  const [svgBusy, setSvgBusy] = useState<boolean>(false);
  const [svgError, setSvgError] = useState<string | null>(null);
  const [baseSanitizedSvg, setBaseSanitizedSvg] = useState<string>("");
  const [layers, setLayers] = useState<SvgLayerModel[]>([]);
  const [textNodes, setTextNodes] = useState<SvgTextNodeModel[]>([]);

  const generateSvg = async () => {
    if (!svgPrompt.trim() || svgBusy) return;
    setSvgBusy(true);
    setSvgError(null);
    try {
      const res = await fetch("/api/studio/layered-svg", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: svgPrompt.trim(),
          aspectRatio: svgAspect,
        }),
      });
      const json = (await res.json()) as { svg?: string; error?: string };
      if (!res.ok || !json.svg) {
        throw new Error(json.error || `SVG generation failed (${res.status})`);
      }

      const clean = DOMPurify.sanitize(json.svg, { USE_PROFILES: { svg: true } });
      setBaseSanitizedSvg(clean);

      const doc = new DOMParser().parseFromString(clean, "image/svg+xml");
      const svgEl = doc.querySelector("svg");
      const parsedLayers: SvgLayerModel[] = [];
      const parsedTexts: SvgTextNodeModel[] = [];

      if (svgEl) {
        Array.from(svgEl.children).forEach((el, idx) => {
          if (el.tagName.toLowerCase() === "g") {
            const id = el.getAttribute("id") || `layer-${idx + 1}`;
            parsedLayers.push({
              id,
              label:
                el.getAttribute("inkscape:label") ||
                el.getAttribute("data-name") ||
                id,
              visible: true,
              tint: "",
            });
          }
        });
        Array.from(svgEl.querySelectorAll("text")).forEach((t, idx) => {
          const content = (t.textContent || "").trim();
          if (content) parsedTexts.push({ index: idx, text: content });
        });
      }

      setLayers(parsedLayers);
      setTextNodes(parsedTexts);
    } catch (err) {
      setSvgError(cleanMediaError(err));
    } finally {
      setSvgBusy(false);
    }
  };

  const renderedSvg = useMemo(
    () => buildEditableSvg(baseSanitizedSvg, layers, textNodes),
    [baseSanitizedSvg, layers, textNodes]
  );

  const exportSvgFile = () => {
    if (!renderedSvg) return;
    const blob = new Blob([renderedSvg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oncomatrix-diagram-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const moveLayer = (idx: number, dir: -1 | 1) => {
    setLayers((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  // ── 2. Omni Video Generation & Image Animation (gemini-omni-1.2-flash) ──
  const [videoPrompt, setVideoPrompt] = useState<string>(
    "Fluorescent confocal microscopy time-lapse: glowing green cytotoxic T-cells swarming and disrupting a magenta tumor cluster inside a dark microvascular chamber, crisp optical depth of field."
  );
  const [videoAspect, setVideoAspect] = useState<"16:9" | "9:16">("16:9");
  const [videoDuration, setVideoDuration] = useState<"5s" | "10s">("5s");
  const [seedImageUrl, setSeedImageUrl] = useState<string>("");
  const [seedImageFile, setSeedImageFile] = useState<File | null>(null);
  const [videoBusy, setVideoBusy] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [outputVideoUrl, setOutputVideoUrl] = useState<string>("");

  useEffect(() => {
    if (!externalVideoSeed) return;
    setActiveTab("video");
    setSeedImageFile(null);
    setSeedImageUrl(externalVideoSeed.imageDataUrl);
    if (externalVideoSeed.prompt) setVideoPrompt(externalVideoSeed.prompt);
  }, [externalVideoSeed]);

  const generateVideo = async () => {
    if ((!videoPrompt.trim() && !seedImageFile && !seedImageUrl) || videoBusy) {
      return;
    }
    setVideoBusy(true);
    setVideoError(null);
    try {
      let res: Response;
      if (seedImageFile) {
        const form = new FormData();
        form.append("image", seedImageFile);
        form.append("prompt", videoPrompt.trim());
        form.append("aspectRatio", videoAspect);
        form.append("duration", videoDuration);
        res = await fetch("/api/studio/video", { method: "POST", body: form });
      } else {
        res = await fetch("/api/studio/video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt: videoPrompt.trim(),
            aspectRatio: videoAspect,
            duration: videoDuration,
            imageBase64: seedImageUrl || undefined,
            imageMimeType: seedImageUrl ? "image/png" : undefined,
          }),
        });
      }
      const json = (await res.json()) as {
        videoDataUrl?: string;
        error?: string;
      };
      if (!res.ok || !json.videoDataUrl) {
        throw new Error(json.error || `Video synthesis failed (${res.status})`);
      }
      setOutputVideoUrl(json.videoDataUrl);
    } catch (err) {
      setVideoError(cleanMediaError(err));
    } finally {
      setVideoBusy(false);
    }
  };

  // ── 3. Genie 4 Interactive Playable Microenvironment World ──
  const genieVideoRef = useRef<HTMLVideoElement | null>(null);
  const genieHandleRef = useRef<{
    sendKey: (
      action: "key_down" | "key_up",
      input:
        | "key_w"
        | "key_a"
        | "key_s"
        | "key_d"
        | "arrow_up"
        | "arrow_down"
        | "arrow_left"
        | "arrow_right"
    ) => Promise<void>;
    steerWorld: (text: string) => Promise<void>;
    stop: () => Promise<void>;
  } | null>(null);

  const [worldPrompt, setWorldPrompt] = useState<string>(
    GENIE_WORLD_PRESETS[0].prompt
  );
  const [genieStatus, setGenieStatus] = useState<
    "idle" | "connecting" | "live" | "error"
  >("idle");
  const [genieError, setGenieError] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(120);

  const stopGenieWorld = async () => {
    if (genieHandleRef.current) {
      const h = genieHandleRef.current;
      genieHandleRef.current = null;
      await h.stop();
    }
    setGenieStatus("idle");
  };

  useEffect(() => {
    return () => {
      void genieHandleRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (genieStatus !== "live") return;
    setRemainingSec(120);
    const iv = window.setInterval(() => {
      setRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(iv);
  }, [genieStatus]);

  useEffect(() => {
    if (genieStatus !== "live") return;
    const keyMap: Record<
      string,
      | "key_w"
      | "key_a"
      | "key_s"
      | "key_d"
      | "arrow_up"
      | "arrow_down"
      | "arrow_left"
      | "arrow_right"
    > = {
      KeyW: "key_w",
      KeyA: "key_a",
      KeyS: "key_s",
      KeyD: "key_d",
      ArrowUp: "arrow_up",
      ArrowDown: "arrow_down",
      ArrowLeft: "arrow_left",
      ArrowRight: "arrow_right",
    };

    const held = new Set<string>();
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const mapped = keyMap[e.code];
      if (!mapped || !genieHandleRef.current) return;
      held.add(e.code);
      void genieHandleRef.current.sendKey("key_down", mapped);
    };
    const onUp = (e: KeyboardEvent) => {
      const mapped = keyMap[e.code];
      if (!mapped || !genieHandleRef.current) return;
      held.delete(e.code);
      void genieHandleRef.current.sendKey("key_up", mapped);
    };
    const onBlur = () => {
      if (!genieHandleRef.current) return;
      held.forEach((code) => {
        const mapped = keyMap[code];
        if (mapped) void genieHandleRef.current?.sendKey("key_up", mapped);
      });
      held.clear();
    };

    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      onBlur();
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [genieStatus]);

  const startGenieWorld = async () => {
    if (genieStatus === "connecting" || genieStatus === "live") return;
    setGenieError(null);
    setGenieStatus("connecting");

    try {
      const res = await fetch("/api/studio/genie/token", { method: "POST" });
      const json = (await res.json()) as {
        interactionId?: string;
        authToken?: string;
        error?: string;
      };
      if (!res.ok || !json.interactionId || !json.authToken) {
        throw new Error(json.error || `Genie token error (${res.status})`);
      }

      const clientAi = new GoogleGenAI({
        apiKey: json.authToken,
        apiVersion: "v1beta",
      });

      const session = await clientAi.interactions.connect(json.interactionId, {
        transport: "webrtc",
      });
      if (genieVideoRef.current) {
        session.transport.setVideoElement(genieVideoRef.current);
      }

      const ended = (async () => {
        try {
          for await (const event of session.receive()) {
            const ev = event as {
              event_type?: string;
              error?: { message?: string };
            };
            if (ev.event_type === "error") {
              setGenieError(cleanMediaError(ev.error?.message || "Genie 4 session error."));
              setGenieStatus("error");
            } else if (ev.event_type === "interaction.completed") {
              setGenieStatus("idle");
            }
          }
        } catch (err) {
          setGenieError(cleanMediaError(err));
          setGenieStatus("error");
        }
      })();

      await session.send({
        event_type: "world_setup",
        world_prompt: { text: worldPrompt.trim() },
      } as never);

      let cooldownUntil = 0;
      const steerWorld = async (text: string) => {
        if (Date.now() < cooldownUntil) return;
        cooldownUntil = Date.now() + 2000;
        for (let i = 0; i < 10; i++) {
          await session.send(text);
          await new Promise((r) => setTimeout(r, 150));
        }
      };

      genieHandleRef.current = {
        sendKey: async (action, input) => {
          await session.send({
            event_type: "user_action",
            action,
            input,
          } as never);
        },
        steerWorld,
        stop: async () => {
          try {
            await session.complete();
            await ended;
          } catch {
            session.detach();
          }
        },
      };

      setGenieStatus("live");
    } catch (err) {
      setGenieError(cleanMediaError(err));
      setGenieStatus("error");
    }
  };

  return (
    <section id="media-worlds-studio" className="space-y-4 scroll-mt-20">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-600">
            <Film size={15} /> Visual Synthesis, Layered SVGs & Playable Worlds
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
            Editable Diagrams, Omni Video & Genie 4 Worlds
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Generate editable vector pathway schematics with live layer reordering, synthesize or animate microscopy clips in 16:9 / 9:16, or pilot real-time 720p@24fps Genie 4 worlds.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "svg", label: "Editable Layered SVG", icon: PenTool },
            { id: "video", label: "Omni Video & Animate", icon: Film },
            { id: "genie", label: "Playable World (Genie 4)", icon: Gamepad2 },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id as MediaTab)}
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

      {/* ── TAB 1: EDITABLE LAYERED SVG ── */}
      {activeTab === "svg" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {SVG_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSvgPrompt(preset)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-sky-500 text-xs text-slate-800"
              >
                Preset {idx + 1}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={svgPrompt}
              onChange={(e) => setSvgPrompt(e.target.value)}
              placeholder="Describe scientific schematic and desired <g> layers…"
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            />
            <select
              value={svgAspect}
              onChange={(e) =>
                setSvgAspect(e.target.value as "16:9" | "1:1" | "4:3")
              }
              aria-label="SVG Aspect Ratio"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
            >
              <option value="16:9">16:9</option>
              <option value="4:3">4:3</option>
              <option value="1:1">1:1</option>
            </select>
            <button
              type="button"
              onClick={() => void generateSvg()}
              disabled={svgBusy}
              className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {svgBusy ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <PenTool size={14} />
              )}
              Generate SVG Layers
            </button>
          </div>

          {svgError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {svgError}
            </div>
          )}

          {renderedSvg && (
            <div className="grid lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-[#0b0e0d] p-4 flex flex-col gap-3">
                <div
                  className="w-full overflow-hidden rounded-lg flex items-center justify-center [&>svg]:w-full [&>svg]:h-auto [&>svg]:max-h-[420px]"
                  dangerouslySetInnerHTML={{ __html: renderedSvg }}
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={exportSvgFile}
                    className="px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download size={13} /> Export Edited .SVG
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-4 max-h-[480px] overflow-y-auto">
                <div>
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 mb-2">
                    <Palette size={13} className="text-sky-600" /> Vector Layers ({layers.length})
                  </div>
                  {layers.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No top-level &lt;g&gt; groups parsed; text nodes remain editable below.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {layers.map((layer, idx) => (
                        <div
                          key={layer.id}
                          className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setLayers((prev) =>
                                prev.map((l) =>
                                  l.id === layer.id
                                    ? { ...l, visible: !l.visible }
                                    : l
                                )
                              )
                            }
                            aria-label="Toggle layer visibility"
                            className="text-slate-600 hover:text-sky-600"
                          >
                            {layer.visible ? (
                              <Eye size={13} />
                            ) : (
                              <EyeOff size={13} />
                            )}
                          </button>
                          <span className="flex-1 truncate font-mono text-[11px] text-slate-800">
                            {layer.label}
                          </span>
                          <input
                            type="color"
                            value={layer.tint || "#5cf08a"}
                            onChange={(e) =>
                              setLayers((prev) =>
                                prev.map((l) =>
                                  l.id === layer.id
                                    ? { ...l, tint: e.target.value }
                                    : l
                                )
                              )
                            }
                            title="Recolor layer fills"
                            className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => moveLayer(idx, -1)}
                            disabled={idx === 0}
                            className="text-slate-500 disabled:opacity-30"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveLayer(idx, 1)}
                            disabled={idx === layers.length - 1}
                            className="text-slate-500 disabled:opacity-30"
                          >
                            <ArrowDown size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {textNodes.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="text-xs font-semibold text-slate-900">
                      Edit Labels ({textNodes.length})
                    </div>
                    {textNodes.map((node) => (
                      <input
                        key={node.index}
                        value={node.text}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTextNodes((prev) =>
                            prev.map((n) =>
                              n.index === node.index ? { ...n, text: val } : n
                            )
                          );
                        }}
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900"
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: VIDEO GENERATION & IMAGE ANIMATOR ── */}
      {activeTab === "video" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-900 block mb-1">
                  Video Motion / Microscopy Prompt
                </label>
                <textarea
                  rows={4}
                  value={videoPrompt}
                  onChange={(e) => setVideoPrompt(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={videoAspect}
                  onChange={(e) =>
                    setVideoAspect(e.target.value as "16:9" | "9:16")
                  }
                  aria-label="Video Aspect Ratio"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="9:16">9:16 Vertical</option>
                </select>
                <select
                  value={videoDuration}
                  onChange={(e) =>
                    setVideoDuration(e.target.value as "5s" | "10s")
                  }
                  aria-label="Video Duration"
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="5s">5 seconds</option>
                  <option value="10s">10 seconds</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 cursor-pointer hover:border-sky-500 flex items-center gap-2">
                  <Upload size={14} className="text-sky-600" />
                  <span className="truncate">
                    {seedImageFile
                      ? seedImageFile.name
                      : seedImageUrl
                        ? "3D Viewport Frame Attached"
                        : "Optional Starting Image (Animate Frame)…"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setSeedImageFile(f);
                      setSeedImageUrl(f ? URL.createObjectURL(f) : "");
                    }}
                    className="hidden"
                  />
                </label>
                {seedImageUrl && (
                  <div className="relative rounded-lg overflow-hidden border border-slate-200">
                    <img
                      src={seedImageUrl}
                      alt="Starting frame"
                      className="w-full h-28 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSeedImageFile(null);
                        setSeedImageUrl("");
                      }}
                      className="absolute top-1.5 right-1.5 rounded bg-slate-900/80 text-white px-2 py-0.5 text-[10px]"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={videoBusy}
                onClick={() => void generateVideo()}
                className="w-full px-4 py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {videoBusy ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Film size={14} />
                )}
                {seedImageUrl || seedImageFile
                  ? "Animate Frame (gemini-omni-1.2-flash)"
                  : "Generate Video (gemini-omni-1.2-flash)"}
              </button>

              {videoError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {videoError}
                </div>
              )}
            </div>

            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-[#0b0e0d] min-h-[340px] flex flex-col items-center justify-center p-4">
              {outputVideoUrl ? (
                <div className="w-full space-y-2">
                  <video
                    src={outputVideoUrl}
                    controls
                    autoPlay
                    loop
                    playsInline
                    className="w-full max-h-[380px] rounded-lg bg-black"
                  />
                  <div className="flex justify-end">
                    <a
                      href={outputVideoUrl}
                      download={`oncomatrix-omni-${Date.now()}.mp4`}
                      className="px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download size={13} /> Download MP4
                    </a>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 text-center max-w-md">
                  Synthesized video from text prompts or captured 3D molecular frames will stream and play here.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: PLAYABLE GENIE 4 WORLD ── */}
      {activeTab === "genie" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Real-Time Playable Microenvironment Simulation (models/genie-4)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Interactive 720p @ 24fps WebRTC simulation stream. Use WASD / Arrow keys when live to steer through the cellular lumen (120s max session cap).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {genieStatus === "live" && (
                <span className="font-mono text-xs text-sky-600">
                  Live · {remainingSec}s
                </span>
              )}
              {genieStatus === "live" || genieStatus === "connecting" ? (
                <button
                  type="button"
                  onClick={() => void stopGenieWorld()}
                  className="px-4 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Square size={13} /> Complete & Stop Session
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startGenieWorld()}
                  className="px-4 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Play size={13} /> Launch Playable World
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {GENIE_WORLD_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={genieStatus === "live"}
                onClick={() => setWorldPrompt(p.prompt)}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-800 disabled:opacity-50"
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            disabled={genieStatus === "live"}
            value={worldPrompt}
            onChange={(e) => setWorldPrompt(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
          />

          {genieError && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {genieError}
            </div>
          )}

          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-[#0b0e0d] aspect-video max-h-[440px] w-full flex items-center justify-center">
            <video
              ref={genieVideoRef}
              autoPlay
              playsInline
              className="w-full h-full object-contain"
            />
            {genieStatus !== "live" && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <span className="text-xs font-mono text-slate-400">
                  {genieStatus === "connecting"
                    ? "Negotiating WebRTC interaction & ephemeral auth token…"
                    : "Press Launch Playable World to start WebRTC stream"}
                </span>
              </div>
            )}
          </div>

          {genieStatus === "live" && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono text-slate-500">
                Controls: W / A / S / D move · Arrow keys look
              </span>
              <div className="flex flex-wrap gap-2">
                {[
                  "Release bright green fluorescent targeted nanoparticle tracer ahead",
                  "Accelerate immune T-cell swarm engagement along tumor boundary",
                ].map((impulse) => (
                  <button
                    key={impulse}
                    type="button"
                    onClick={() => void genieHandleRef.current?.steerWorld(impulse)}
                    className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:border-sky-500 text-xs text-slate-800"
                  >
                    {impulse}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
