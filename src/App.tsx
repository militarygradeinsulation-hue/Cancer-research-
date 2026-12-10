import React, { useState } from "react";
import { AutonomousCollectiveWorkspace } from "./components/AutonomousCollectiveWorkspace";
import { ResearchCommandCenter } from "./components/ResearchCommandCenter";
import { OncologyEvidenceDashboard } from "./components/OncologyEvidenceDashboard";
import { LiveLabSection } from "./components/LiveLabSection";
import { ScienceCollectiveSection } from "./components/ScienceCollectiveSection";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage:
        error?.message || "Unexpected rendering error in simulation stage.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white border border-rose-200 rounded-xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">
            Simulation Module Recovery
          </h2>
          <p className="text-sm text-slate-600">{this.state.errorMessage}</p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, errorMessage: "" })}
            className="px-4 py-2 text-xs font-semibold text-white bg-sky-700 hover:bg-sky-800 rounded-lg transition-colors"
          >
            Reload Simulation Workspace
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [isAutonomousActive, setIsAutonomousActive] = useState<boolean>(true);
  const [scanTrigger, setScanTrigger] = useState<number>(0);

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0e0d] text-slate-900">
      {/* STRICT 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 px-4 md:px-6 py-3.5 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          <svg width="30" height="30" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" fill="#0b0e0d" stroke="#27302d"/><circle cx="16" cy="18" r="7" fill="none" stroke="#5cf08a" strokeWidth="2"/><circle cx="16" cy="18" r="3" fill="#7a9cff"/><ellipse cx="29" cy="27" rx="6" ry="3.6" fill="#ff7a59" opacity=".9"/><circle cx="27" cy="14" r="3.5" fill="#ff5fae"/></svg>
          OncoMatrix
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="#live-lab"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Live Lab
          </a>
          <a
            href="#science-collective"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Science
          </a>
          <a
            href="#experiment-sim"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Cell Experiments
          </a>
          <a
            href="#polymathic-lab"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Polymathic Lab
          </a>
          <a
            href="#research-hive"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Research Hive
          </a>
          <a
            href="#evidence-map"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Evidence Map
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

      {/* MAIN SIMULATION, HIVE & EVIDENCE WORKSPACE */}
      <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 py-8 space-y-14">
        <WorkspaceErrorBoundary>
          <LiveLabSection />
        </WorkspaceErrorBoundary>
        <WorkspaceErrorBoundary>
          <ScienceCollectiveSection />
        </WorkspaceErrorBoundary>
        <WorkspaceErrorBoundary>
          <AutonomousCollectiveWorkspace
            isAutonomousActive={isAutonomousActive}
            onToggleAutonomous={() => setIsAutonomousActive((prev) => !prev)}
          />

          <div className="border-t border-slate-200 pt-10">
            <ResearchCommandCenter />
          </div>

          <div className="border-t border-slate-200 pt-10">
            <OncologyEvidenceDashboard externalScanTrigger={scanTrigger} />
          </div>
        </WorkspaceErrorBoundary>
      </main>

      {/* QUIET ACADEMIC RESEARCH & UNCERTAINTY FOOTER */}
      <footer className="mt-12 border-t border-slate-200 bg-white py-6 px-6">
        <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <p className="max-w-3xl leading-relaxed">
            <strong className="text-slate-700">
              Published Oncology Evidence & Uncertainty Notice:
            </strong>{" "}
            This dashboard synthesizes published peer-reviewed clinical trial metrics, ClinicalTrials.gov registry records, and FDA / EMA regulatory actions with explicit confidence intervals and methodological uncertainty notes. In-silico cellular experiments are exploratory systems-biology simulations and do not provide medical, treatment, or dosing advice.
          </p>
          <div className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
            ClinicalTrials.gov v2 · NCBI PubMed · Open Targets · FDA / EMA EPAR
          </div>
        </div>
        <div className="max-w-[1400px] mx-auto mt-5 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
          Built by <strong className="font-semibold text-slate-800">The Architect</strong>{" "}
          <a
            href="https://aetheris.technology"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-sky-700 hover:underline"
          >
            Aetheris Technology
          </a>
        </div>
      </footer>
    </div>
  );
}
