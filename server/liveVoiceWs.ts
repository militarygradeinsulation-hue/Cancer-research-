import type { Server as HttpServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { LiveServerMessage, Modality } from "@google/genai";
import { getLiveAiClient, sanitizeModelError } from "./geminiClients.js";

export function attachLiveVoiceWebSocket(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const pathname = new URL(
      request.url || "/",
      `http://${request.headers.host || "localhost"}`
    ).pathname;

    if (pathname === "/api/studio/live-voice") {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    }
  });

  wss.on("connection", async (clientWs, request) => {
    let session: Awaited<
      ReturnType<ReturnType<typeof getLiveAiClient>["live"]["connect"]>
    > | null = null;
    let closed = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const url = new URL(
        request.url || "/",
        `http://${request.headers.host || "localhost"}`
      );
      const voiceName = url.searchParams.get("voice") || "Zephyr";
      const context = url.searchParams.get("context") || "";

      const liveAi = getLiveAiClient();
      session = await liveAi.live.connect({
        model: "gemini-4-live",
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
          systemInstruction:
            "You are Dr. OncoMatrix Live, a collaborative computational oncology and microscopy research partner speaking concisely in real time. " +
            "Discuss mechanisms of action, pathway crosstalk, combination synergies, and live cell bench observations clearly without giving patient medical advice. " +
            (context ? `Current lab context: ${context.slice(0, 600)}` : ""),
        },
        callbacks: {
          onopen: () => {
            sendSafe({ ready: true, voice: voiceName });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              sendSafe({ inputTranscript: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              sendSafe({ outputTranscript: content.outputTranscription.text });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({ audio: part.inlineData.data });
              }
            }
            if (content?.interrupted) {
              sendSafe({ interrupted: true });
            }
          },
          onerror: (err) => {
            sendSafe({
              error: sanitizeModelError(err, "Gemini Live voice"),
            });
          },
          onclose: () => {
            if (!closed) {
              sendSafe({ closed: true });
            }
          },
        },
      });
    } catch (err) {
      sendSafe({
        error: sanitizeModelError(err, "Gemini Live voice"),
      });
      clientWs.close();
      return;
    }

    clientWs.on("message", (raw) => {
      if (!session) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          audio?: string;
          image?: string;
          text?: string;
        };
        if (parsed.audio) {
          session.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (parsed.image) {
          session.sendRealtimeInput({
            video: {
              data: parsed.image.replace(/^data:[^;]+;base64,/, ""),
              mimeType: "image/jpeg",
            },
          });
        } else if (parsed.text) {
          session.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // ignore malformed frames
      }
    });

    clientWs.on("close", () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
    });
  });
}
