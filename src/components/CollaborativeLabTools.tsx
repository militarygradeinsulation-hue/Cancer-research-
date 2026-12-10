import React, { useMemo, useState } from "react";
import {
  ClipboardCheck,
  Database,
  Download,
  MessageSquarePlus,
  Search,
  Send,
  Terminal,
  Trash2,
  Users,
} from "lucide-react";
import {
  BatchSlideResult,
  ClipboardPinItem,
  LabEnvironmentState,
  SharedScientistNote,
} from "../types/labEnvironment";
import { DosingStrategy, TherapeuticAgent } from "../types/oncology";
import { RecordedExperimentEntry } from "./InteractiveScienceFloor";

interface CollaborativeLabToolsProps {
  labEnv: LabEnvironmentState;
  sharedNotes: SharedScientistNote[];
  clipboardPins: ClipboardPinItem[];
  batchSlideResults: BatchSlideResult[];
  recordedExperiments: RecordedExperimentEntry[];
  availableAgents: TherapeuticAgent[];
  onAddSharedNote: (noteText: string, coordTag: string) => void;
  onRemoveClipboardPin: (id: string) => void;
  onClearClipboard: () => void;
  onRunBatchSlideInjection: (concUm: number) => void;
  onExecuteConsoleCommand: (cmd: string) => string;
  onReplayExperiment: (
    cancerId: string,
    agentIds: string[],
    strategy: DosingStrategy
  ) => void;
  onClearPersistentArchive: () => void;
}

export const CollaborativeLabTools: React.FC<CollaborativeLabToolsProps> = ({
  labEnv,
  sharedNotes,
  clipboardPins,
  batchSlideResults,
  recordedExperiments,
  availableAgents,
  onAddSharedNote,
  onRemoveClipboardPin,
  onClearClipboard,
  onRunBatchSlideInjection,
  onExecuteConsoleCommand,
  onReplayExperiment,
  onClearPersistentArchive,
}) => {
  // Shared Observation Notes input
  const [noteInput, setNoteInput] = useState<string>("");
  const [coordInput, setCoordInput] = useState<string>(
    `Z=${labEnv.zFocusUm >= 0 ? "+" : ""}${labEnv.zFocusUm}μm`
  );

  // Searchable Persistent Terminal Archive state
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [originFilter, setOriginFilter] = useState<string>("ALL");

  // Keyboard-Accessible Command Console state
  const [consoleInput, setConsoleInput] = useState<string>("");
  const [consoleLog, setConsoleLog] = useState<string[]>([
    "ONCOMATRIX LAB CONSOLE READY · Type 'help' or use quick batch slide commands below.",
    `SYNC LAYER: BroadcastChannel('oncomatrix-lab-sync') bound · ${availableAgents.length} active compounds indexed.`,
  ]);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [batchConcUm, setBatchConcUm] = useState<number>(5.0);

  const filteredArchive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recordedExperiments.filter((rec) => {
      if (originFilter !== "ALL" && rec.origin !== originFilter) return false;
      if (!q) return true;
      return (
        rec.expId.toLowerCase().includes(q) ||
        rec.cancerName.toLowerCase().includes(q) ||
        rec.formulaLabel.toLowerCase().includes(q) ||
        rec.keyFinding.toLowerCase().includes(q)
      );
    });
  }, [originFilter, recordedExperiments, searchQuery]);

  const submitNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    onAddSharedNote(noteInput.trim(), coordInput.trim() || "Slide-Center");
    setNoteInput("");
  };

  const submitCommand = (rawCmd: string) => {
    const clean = rawCmd.trim();
    if (!clean) return;
    const output = onExecuteConsoleCommand(clean);
    setConsoleLog((prev) => [`> ${clean}`, output, ...prev.slice(0, 18)]);
    setCmdHistory((prev) => [clean, ...prev.slice(0, 20)]);
    setHistoryIdx(-1);
    setConsoleInput("");
  };

  const handleExportArchiveJson = () => {
    const blob = new Blob([JSON.stringify(recordedExperiments, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `oncomatrix-persistent-lab-db-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Row 1: Multi-User AI Scientist Sync & Shared Notes (6 Cols) + Virtual Clipboard Canvas (6 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Multi-User Synchronization & Live Shared Observation Notes */}
        <div
          className={`lg:col-span-6 p-5 rounded-xl border flex flex-col justify-between gap-4 ${
            labEnv.highContrastCvd
              ? "bg-white border-slate-900"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Real-Time Multi-Scientist Sample Sync &amp; Observation Feed
                </h3>
              </div>
              <span className="font-mono text-[11px] text-emerald-700 font-semibold">
                ● Live Multi-Tab + 5 AI Peers
              </span>
            </div>

            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {sharedNotes.map((n) => (
                <div
                  key={n.id}
                  className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                    n.isUserNote
                      ? "bg-sky-50/70 border-sky-200"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10.5px]">
                    <span className="font-bold text-slate-900">
                      {n.author} · {n.discipline}
                    </span>
                    <span className="text-slate-500">
                      {n.coordinateTag} ·{" "}
                      {new Date(n.timestamp).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-slate-700 leading-snug">{n.note}</p>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={submitNote}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2 border-t border-slate-100"
          >
            <input
              type="text"
              value={coordInput}
              onChange={(e) => setCoordInput(e.target.value)}
              aria-label="Sample coordinate tag"
              placeholder="Z=+0μm"
              className="w-24 px-2.5 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            />
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              aria-label="Share observation note across AI & synced collaborators"
              placeholder="Post observation note onto live sample..."
              className="flex-1 min-w-[160px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-sky-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg whitespace-nowrap"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Share Note
            </button>
          </form>
        </div>

        {/* Virtual Clipboard Comparative Canvas */}
        <div
          className={`lg:col-span-6 p-5 rounded-xl border flex flex-col justify-between gap-4 ${
            labEnv.highContrastCvd
              ? "bg-white border-slate-900"
              : "bg-white border-slate-200"
          }`}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-sky-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Virtual Clipboard Side-by-Side Analysis ({clipboardPins.length})
                </h3>
              </div>
              {clipboardPins.length > 0 && (
                <button
                  type="button"
                  onClick={onClearClipboard}
                  className="text-xs font-medium text-rose-700 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Board
                </button>
              )}
            </div>

            {clipboardPins.length === 0 ? (
              <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-lg text-center text-xs text-slate-500">
                Click <strong>&ldquo;Pin Snapshot&rdquo;</strong> on the microscope bar to pin comparative sample points side-by-side here.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                {clipboardPins.map((pin) => (
                  <div
                    key={pin.id}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-slate-900 line-clamp-1">
                        {pin.title}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveClipboardPin(pin.id)}
                        aria-label={`Remove ${pin.title}`}
                        className="text-slate-400 hover:text-rose-600 font-bold"
                      >
                        ×
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-600 line-clamp-1">
                      {pin.formulaLabel}
                    </div>
                    <div className="grid grid-cols-3 gap-1 pt-1 font-mono tabular-nums text-[10.5px]">
                      <div>
                        <span className="text-slate-400 block">Extinct</span>
                        <strong className="text-sky-700">
                          {pin.extinctionPct.toFixed(1)}%
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Mut Rate</span>
                        <strong className="text-rose-700">
                          {pin.mutationRateMutMbDay.toFixed(1)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Rxn Eff</span>
                        <strong className="text-emerald-700">
                          {pin.reactionEfficiencyPct.toFixed(0)}%
                        </strong>
                      </div>
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">
                      pH {pin.phLevel.toFixed(1)} · {pin.temperatureC.toFixed(1)}°C · PFS {pin.medianPfsDays}d
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Keyboard-Accessible Command Console + Simultaneous 4-Slide Batch Injector */}
      <div
        className={`p-5 rounded-xl border space-y-4 ${
          labEnv.highContrastCvd
            ? "bg-white border-slate-900"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-700" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Keyboard Command Console &amp; Multi-Slide Batch Compound Injector
              </h3>
              <p className="text-xs text-slate-500">
                Batch-inject top candidate compounds across 4 test slides simultaneously or run keyboard CLI commands
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 font-mono text-slate-700">
              <span>Batch Conc:</span>
              <input
                type="number"
                min={0.5}
                max={50}
                step={0.5}
                value={batchConcUm}
                onChange={(e) => setBatchConcUm(Number(e.target.value) || 5)}
                className="w-16 px-2 py-1 bg-slate-50 border border-slate-300 rounded font-mono font-bold text-slate-900"
              />
              <span>μM</span>
            </label>
            <button
              type="button"
              onClick={() => onRunBatchSlideInjection(batchConcUm)}
              className="px-3.5 py-1.5 bg-sky-700 hover:bg-sky-800 text-white font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              Batch-Inject Across 4 Slides
            </button>
          </div>
        </div>

        {/* Simultaneous 4-Slide Comparative Assay Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {batchSlideResults.map((slide) => (
            <div
              key={slide.slideId}
              className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2"
            >
              <div className="flex items-center justify-between font-mono text-[11px]">
                <span className="font-bold text-sky-700">{slide.slideLabel}</span>
                <span className="text-slate-500">{slide.concUm.toFixed(1)} μM</span>
              </div>
              <div className="font-bold text-slate-900 line-clamp-1">
                {slide.agentName}
              </div>
              <div className="grid grid-cols-3 gap-1 font-mono tabular-nums text-[11px]">
                <div>
                  <span className="text-[10px] text-slate-400 block">Extinct</span>
                  <strong className="text-slate-900">
                    {slide.extinctionPct.toFixed(1)}%
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Mut/Drift</span>
                  <strong className="text-rose-700">
                    {slide.mutationDriftPct.toFixed(1)}%
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">CTCAE</span>
                  <strong className="text-slate-900">
                    Gr {slide.toxicityGrade.toFixed(2)}
                  </strong>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onReplayExperiment(
                    slide.agentId ? "" : "",
                    [slide.agentId],
                    slide.strategy
                  )
                }
                className="w-full py-1 px-2 text-[11px] font-medium bg-white hover:bg-sky-50 border border-slate-300 rounded text-slate-800"
              >
                Inspect Slide in 3D Stage
              </button>
            </div>
          ))}
        </div>

        {/* Interactive Dark Keyboard Terminal Console */}
        <div className="dk bg-[#070C15] border border-slate-800 rounded-lg p-3.5 space-y-2.5 text-xs font-mono">
          <div className="max-h-28 overflow-y-auto space-y-1 text-slate-300">
            {consoleLog.map((line, i) => (
              <div
                key={i}
                className={
                  line.startsWith(">") ? "text-sky-300 font-semibold" : "text-slate-300"
                }
              >
                {line}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitCommand(consoleInput);
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2 border-t border-slate-800"
          >
            <span className="text-emerald-400 font-bold">lab@oncomatrix:~$</span>
            <input
              type="text"
              value={consoleInput}
              onChange={(e) => setConsoleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp" && cmdHistory.length > 0) {
                  e.preventDefault();
                  const nextIdx = Math.min(cmdHistory.length - 1, historyIdx + 1);
                  setHistoryIdx(nextIdx);
                  setConsoleInput(cmdHistory[nextIdx] || "");
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  if (historyIdx <= 0) {
                    setHistoryIdx(-1);
                    setConsoleInput("");
                  } else {
                    const nextIdx = historyIdx - 1;
                    setHistoryIdx(nextIdx);
                    setConsoleInput(cmdHistory[nextIdx] || "");
                  }
                }
              }}
              aria-label="Laboratory batch command console input"
              placeholder="Try: inject --conc 8.0 | set --ph 6.7 --temp 39.5 | flush | stain FITC_ANNEXIN"
              className="flex-1 min-w-[200px] bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1 bg-sky-700 hover:bg-sky-600 text-white rounded text-[11px] font-semibold"
            >
              <Send className="w-3 h-3" />
              Run
            </button>
          </form>
        </div>
      </div>

      {/* Row 3: Persistent Searchable Logging Terminal & Research Database */}
      <div
        className={`rounded-xl border overflow-hidden ${
          labEnv.highContrastCvd
            ? "bg-white border-slate-900"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="p-4 bg-slate-900 text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold">
                Persistent Searchable Laboratory Terminal &amp; Experiment Database
              </h3>
              <p className="text-[11px] text-slate-300 font-mono">
                {recordedExperiments.length} persisted archive records (localStorage synchronized across sessions)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search persistent experiment archive"
                placeholder="Search ID, agent, cancer..."
                className="pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-md text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              />
            </div>

            <select
              value={originFilter}
              onChange={(e) => setOriginFilter(e.target.value)}
              aria-label="Filter experiment origin"
              className="px-2.5 py-1.5 bg-slate-800 border border-slate-700 rounded-md text-xs text-white"
            >
              <option value="ALL">All Origins</option>
              <option value="AI_COLLECTIVE">AI Collective Cycles</option>
              <option value="STATION_SYNTHESIS">Station Synthesis</option>
              <option value="HYPOTHESIS_BENCH">Bench / Batch</option>
            </select>

            <button
              type="button"
              onClick={handleExportArchiveJson}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-sky-700 hover:bg-sky-600 text-white rounded-md font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Export DB
            </button>

            {recordedExperiments.length > 0 && (
              <button
                type="button"
                onClick={onClearPersistentArchive}
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-rose-700 text-slate-200 rounded-md font-medium"
              >
                Clear DB
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-mono text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Exp ID</th>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Malignancy &amp; Formula</th>
                <th className="py-2.5 px-3 text-right">Extinction</th>
                <th className="py-2.5 px-3 text-right">CI</th>
                <th className="py-2.5 px-3 text-right">CTCAE</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredArchive.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-6 text-center text-slate-500 font-mono"
                  >
                    No archived experiments match current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredArchive.map((rec, rowIdx) => (
                  <tr
                    key={rec.uid || `${rec.expId}-${rec.recordedAt}-${rowIdx}`}
                    className="hover:bg-slate-50"
                  >
                    <td className="py-2 px-3 font-mono text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                      {rec.expId}
                    </td>
                    <td className="py-2 px-3 font-mono text-[10.5px] text-slate-500 whitespace-nowrap">
                      {new Date(rec.recordedAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </td>
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">
                        {rec.cancerName.split(" (")[0]} · {rec.formulaLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">
                        {rec.keyFinding}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold tabular-nums text-sky-700 whitespace-nowrap">
                      {rec.extinctionPct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {rec.meanCi.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      Gr {rec.peakToxicityGrade.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onReplayExperiment(
                            rec.cancerId,
                            rec.agentIds,
                            rec.strategy
                          )
                        }
                        className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-medium"
                      >
                        Replay 3D
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
