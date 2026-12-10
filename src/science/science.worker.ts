// Worker thread: runs trial and solver jobs for the collective off the main thread.
import { runJob, type Job } from "./trial";
self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  const { id, job } = e.data;
  try {
    (self as unknown as Worker).postMessage({ id, ok: true, result: runJob(job) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
