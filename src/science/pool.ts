// Browser worker pool: teams submit jobs, workers run them in parallel.
import { runJob, type Job } from "./trial";

export class WorkerPool {
  size: number;
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private queue: Array<{ id: number; job: Job; res: (v: unknown) => void; rej: (e: Error) => void }> = [];
  private pending = new Map<number, { res: (v: unknown) => void; rej: (e: Error) => void; w: Worker }>();
  private seq = 0;
  busy = 0;
  completed = 0;

  constructor(size?: number) {
    const hc = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 4 : 4;
    this.size = Math.max(1, Math.min(8, size ?? hc - 1));
    if (typeof Worker === "undefined") { this.size = 0; return; }
    try {
      for (let i = 0; i < this.size; i++) {
        const w = new Worker(new URL("./science.worker.ts", import.meta.url), { type: "module" });
        w.onmessage = (e) => this.done(w, e.data);
        w.onerror = (e) => { e.preventDefault(); };
        this.workers.push(w); this.idle.push(w);
      }
    } catch { this.size = 0; this.workers = []; this.idle = []; }
  }
  private done(w: Worker, m: { id: number; ok: boolean; result?: unknown; error?: string }) {
    const p = this.pending.get(m.id);
    this.pending.delete(m.id);
    this.busy--; this.completed++;
    this.idle.push(w);
    if (p) m.ok ? p.res(m.result) : p.rej(new Error(m.error));
    this.pump();
  }
  private pump() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!, t = this.queue.shift()!;
      this.pending.set(t.id, { res: t.res, rej: t.rej, w });
      this.busy++;
      w.postMessage({ id: t.id, job: t.job });
    }
  }
  get queued() { return this.queue.length; }
  run = (job: Job): Promise<unknown> => {
    if (!this.size) return new Promise((res, rej) => setTimeout(() => { try { res(runJob(job)); } catch (e) { rej(e as Error); } }, 0));
    return new Promise((res, rej) => { this.queue.push({ id: ++this.seq, job, res, rej }); this.pump(); });
  };
  terminate() { this.workers.forEach((w) => w.terminate()); this.workers = []; this.idle = []; }
}
