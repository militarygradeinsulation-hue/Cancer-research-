// Synthesized Web Audio soundscape & browser haptic feedback utilities
// Strictly non-blocking, user-initiated audio context with reactive metabolic & optical-zoom coupling

class LabAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private metabolicOsc: OscillatorNode | null = null;
  private metabolicGain: GainNode | null = null;
  private stageHumOsc: OscillatorNode | null = null;
  private stageHumFilter: BiquadFilterNode | null = null;
  private stageHumGain: GainNode | null = null;
  private isRunning = false;

  private ensureContext() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public start() {
    const ctx = this.ensureContext();
    if (!ctx || this.isRunning) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.06, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;

    // Metabolic activity harmonic oscillator (frequency shifts with division/reaction rate)
    const metOsc = ctx.createOscillator();
    metOsc.type = "sine";
    metOsc.frequency.setValueAtTime(174, ctx.currentTime);
    const metGain = ctx.createGain();
    metGain.gain.setValueAtTime(0.18, ctx.currentTime);
    metOsc.connect(metGain);
    metGain.connect(master);
    metOsc.start();
    this.metabolicOsc = metOsc;
    this.metabolicGain = metGain;

    // Proximity-based microscope condenser / equipment hum (intensifies with opticalZoom)
    const humOsc = ctx.createOscillator();
    humOsc.type = "triangle";
    humOsc.frequency.setValueAtTime(64, ctx.currentTime);
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.setValueAtTime(140, ctx.currentTime);
    const humGain = ctx.createGain();
    humGain.gain.setValueAtTime(0.08, ctx.currentTime);
    humOsc.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(master);
    humOsc.start();
    this.stageHumOsc = humOsc;
    this.stageHumFilter = humFilter;
    this.stageHumGain = humGain;

    this.isRunning = true;
  }

  public stop() {
    if (!this.isRunning) return;
    try {
      this.metabolicOsc?.stop();
      this.stageHumOsc?.stop();
      this.masterGain?.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
    this.metabolicOsc = null;
    this.metabolicGain = null;
    this.stageHumOsc = null;
    this.stageHumFilter = null;
    this.stageHumGain = null;
    this.masterGain = null;
    this.isRunning = false;
  }

  public updateTelemetry(params: {
    soundEnabled: boolean;
    proximityAudioEnabled: boolean;
    metabolicRateNorm: number; // 0..1.5
    opticalZoom: number; // 0.9..2.4
  }) {
    if (!params.soundEnabled) {
      if (this.isRunning) this.stop();
      return;
    }
    if (!this.isRunning) {
      this.start();
    }
    const ctx = this.ctx;
    if (!ctx || !this.metabolicOsc || !this.metabolicGain) return;

    const t = ctx.currentTime;
    const clampedRate = Math.max(0.05, Math.min(1.6, params.metabolicRateNorm));
    // Shift pitch gently between 155 Hz (quiescent) and 340 Hz (rapid mitosis/reaction)
    const targetFreq = 155 + clampedRate * 115;
    this.metabolicOsc.frequency.setTargetAtTime(targetFreq, t, 0.12);
    this.metabolicGain.gain.setTargetAtTime(0.12 + clampedRate * 0.12, t, 0.12);

    if (this.stageHumGain && this.stageHumFilter && this.stageHumOsc) {
      const zoomNorm = Math.max(
        0,
        Math.min(1, (params.opticalZoom - 0.9) / 1.5)
      );
      const humLevel = params.proximityAudioEnabled
        ? 0.06 + zoomNorm * 0.34
        : 0.04;
      this.stageHumGain.gain.setTargetAtTime(humLevel, t, 0.1);
      this.stageHumFilter.frequency.setTargetAtTime(
        110 + zoomNorm * 220,
        t,
        0.1
      );
      this.stageHumOsc.frequency.setTargetAtTime(60 + zoomNorm * 28, t, 0.12);
    }
  }

  public playActionPulse(kind: "PIPETTE" | "FLUSH" | "REAGENT" | "CLICK") {
    if (!this.isRunning) return;
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();

    if (kind === "PIPETTE") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + 0.09);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === "FLUSH") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.35);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.4);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }
}

export const labAudioEngine = new LabAudioEngine();

export function triggerLabHaptic(
  enabled: boolean,
  pattern: "TICK" | "PIPETTE" | "FLUSH" | "RESISTANCE"
) {
  if (!enabled || typeof navigator === "undefined" || !navigator.vibrate) {
    return;
  }
  try {
    if (pattern === "TICK") navigator.vibrate(10);
    else if (pattern === "PIPETTE") navigator.vibrate([14, 18, 14]);
    else if (pattern === "RESISTANCE") navigator.vibrate([8, 12, 8]);
    else if (pattern === "FLUSH") navigator.vibrate([30, 20, 45]);
  } catch {
    // Graceful no-op in unsupported environments
  }
}
