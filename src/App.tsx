import React, { useState } from "react";
import { ResearchCommandCenter } from "./components/ResearchCommandCenter";
import { OncologyEvidenceDashboard } from "./components/OncologyEvidenceDashboard";
import { TriangulationPanel } from "./components/TriangulationPanel";

export default function App() {
  const [scanTrigger, setScanTrigger] = useState<number>(0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      {/* STRICT 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-30 flex items-center justify-between flex-wrap md:flex-nowrap gap-3 px-4 md:px-6 py-3.5 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#"
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          OncoMatrix
        </a>

        {/* Zone 2: 5 concise single-line navigation text links */}
        <nav className="order-3 md:order-none w-full md:w-auto flex items-center gap-4 overflow-x-auto min-w-0 text-sm font-medium text-slate-600">
          <a href="#research-hive" className="text-sky-700 font-semibold whitespace-nowrap shrink-0">Research Hive</a>
          <a href="#triangulation" className="text-sky-700 font-semibold whitespace-nowrap shrink-0">Triangulation</a>
          <a
            href="#evidence-map"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Evidence Map
          </a>
          <a
            href="#drug-rankings"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Drug Rankings
          </a>
          <a
            href="#review-panel"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Review Panel
          </a>
          <a
            href="#cross-discipline"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Cross-Discipline
          </a>
          <a
            href="#daily-feed"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Daily Feed
          </a>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setScanTrigger((prev) => prev + 1)}
            className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Scan Live Sources
          </button>
        </div>
      </header>

      {/* MAIN PUBLISHED ONCOLOGY EVIDENCE WORKSPACE */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-8">
        <ResearchCommandCenter />
        <TriangulationPanel />
        <OncologyEvidenceDashboard externalScanTrigger={scanTrigger} />
      </main>

      {/* QUIET ACADEMIC RESEARCH & UNCERTAINTY FOOTER */}
      <footer className="mt-12 border-t border-slate-200 bg-white py-6 px-6">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p className="max-w-3xl leading-relaxed">
            <strong className="text-slate-700">
              Published Oncology Evidence & Uncertainty Notice:
            </strong>{" "}
            This dashboard synthesizes published peer-reviewed clinical trial metrics, ClinicalTrials.gov registry records, and FDA / EMA regulatory actions with explicit confidence intervals and methodological uncertainty notes. It is strictly for academic evidence evaluation and does not provide medical, treatment, or dosing advice.
          </p>
          <div className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
            ClinicalTrials.gov v2 · Europe PMC · openFDA · Open Targets
          </div>
        </div>
        <div className="max-w-[1400px] mx-auto mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
          Built by <strong className="font-semibold text-slate-800">The Architect</strong>{" "}
          <a href="https://aetheris.technology" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-700 hover:underline">Aetheris Technology</a>
        </div>
      </footer>
    </div>
  );
}
