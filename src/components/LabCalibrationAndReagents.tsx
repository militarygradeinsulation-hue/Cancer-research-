import React, { useState } from "react";
import {
  Contrast,
  Droplet,
  FlaskConical,
  Pipette,
  SlidersHorizontal,
  Thermometer,
  Trash2,
  Vibrate,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  ActiveChamberReagent,
  LabEnvironmentState,
  REAGENT_CATALOG,
  ReagentDefinition,
  ReagentId,
} from "../types/labEnvironment";
import { triggerLabHaptic } from "../utils/labAudioHaptics";

interface LabCalibrationAndReagentsProps {
  labEnv: LabEnvironmentState;
  activeReagents: ActiveChamberReagent[];
  divisionRatePerDay: number;
  reactionEfficiencyPct: number;
  onUpdateLabEnv: (patch: Partial<LabEnvironmentState>) => void;
  onAddReagent: (reagentId: ReagentId) => void;
  onRemoveReagent: (reagentId: ReagentId) => void;
  onClearReagents: () => void;
}

export const LabCalibrationAndReagents: React.FC<
  LabCalibrationAndReagentsProps
> = ({
  labEnv,
  activeReagents,
  divisionRatePerDay,
  reactionEfficiencyPct,
  onUpdateLabEnv,
  onAddReagent,
  onRemoveReagent,
  onClearReagents,
}) => {
  const [isDragOverWell, setIsDragOverWell] = useState<boolean>(false);

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    reagent: ReagentDefinition
  ) => {
    e.dataTransfer.setData("text/reagent-id", reagent.id);
    e.dataTransfer.effectAllowed = "copy";
  };

  const handleDropOnWell = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverWell(false);
    const id = e.dataTransfer.getData("text/reagent-id") as ReagentId;
    if (id && REAGENT_CATALOG.some((r) => r.id === id)) {
      onAddReagent(id);
      triggerLabHaptic(labEnv.hapticsEnabled, "PIPETTE");
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Calibration Sidebar Panel (6 Cols): pH, Thermal Energy, Nutrients, Pipette Flow, Audio & Haptics, High-Contrast CVD */}
      <aside
        aria-label="Environmental Calibration & Accessibility Controls"
        className={`xl:col-span-6 p-5 rounded-xl border space-y-4 ${
          labEnv.highContrastCvd
            ? "bg-white border-slate-900"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Environmental Calibration & Sensory Controls
            </h3>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            Div Rate:{" "}
            <strong className="text-slate-900">
              {divisionRatePerDay.toFixed(3)}/d
            </strong>{" "}
            · Flux:{" "}
            <strong className="text-sky-700">
              {reactionEfficiencyPct.toFixed(1)}%
            </strong>
          </span>
        </div>

        {/* pH, Thermal Energy, Nutrients */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <label className="space-y-1.5 block">
            <div className="flex items-center justify-between font-medium text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Droplet className="w-3.5 h-3.5 text-sky-700" />
                Medium pH
              </span>
              <span className="font-mono font-bold tabular-nums text-sky-700">
                {labEnv.phLevel.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={6.2}
              max={7.8}
              step={0.1}
              value={labEnv.phLevel}
              onChange={(e) =>
                onUpdateLabEnv({ phLevel: Number(e.target.value) })
              }
              aria-label="Incubator fluid pH level"
              className="w-full accent-sky-700 cursor-pointer"
            />
            <div className="text-[10.5px] text-slate-500">
              {labEnv.phLevel < 6.9
                ? "Warburg Acidic TME"
                : labEnv.phLevel > 7.5
                ? "Alkaline Stress"
                : "Physiologic Buffer"}
            </div>
          </label>

          <label className="space-y-1.5 block">
            <div className="flex items-center justify-between font-medium text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Thermometer className="w-3.5 h-3.5 text-amber-700" />
                Thermal Energy
              </span>
              <span className="font-mono font-bold tabular-nums text-amber-700">
                {labEnv.temperatureC.toFixed(1)} °C
              </span>
            </div>
            <input
              type="range"
              min={33.0}
              max={42.0}
              step={0.2}
              value={labEnv.temperatureC}
              onChange={(e) =>
                onUpdateLabEnv({ temperatureC: Number(e.target.value) })
              }
              aria-label="Stage thermal energy temperature"
              className="w-full accent-amber-600 cursor-pointer"
            />
            <div className="text-[10.5px] text-slate-500">
              {labEnv.temperatureC >= 39.5
                ? "Hyperthermic Cytolysis"
                : labEnv.temperatureC <= 35.5
                ? "Metabolic Slowdown"
                : "Normothermic 37°C"}
            </div>
          </label>

          <label className="space-y-1.5 block">
            <div className="flex items-center justify-between font-medium text-slate-700">
              <span>Nutrients / Glucose</span>
              <span className="font-mono font-bold tabular-nums text-emerald-700">
                {labEnv.nutrientAvailabilityPct}%
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              step={1}
              value={labEnv.nutrientAvailabilityPct}
              onChange={(e) =>
                onUpdateLabEnv({
                  nutrientAvailabilityPct: Number(e.target.value),
                })
              }
              aria-label="Extracellular nutrient availability"
              className="w-full accent-emerald-700 cursor-pointer"
            />
            <div className="text-[10.5px] text-slate-500">
              Drives radial expansion shell
            </div>
          </label>
        </div>

        {/* Manual Pipette Flow & Compound Concentration */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
          <label className="space-y-1 block">
            <div className="flex items-center justify-between font-medium text-slate-700">
              <span className="inline-flex items-center gap-1">
                <Pipette className="w-3.5 h-3.5 text-sky-700" />
                Pipette Dispense Flow
              </span>
              <span className="font-mono font-bold tabular-nums text-slate-900">
                {labEnv.pipetteFlowUlSec} μL/s
              </span>
            </div>
            <input
              type="range"
              min={2}
              max={40}
              step={1}
              value={labEnv.pipetteFlowUlSec}
              onChange={(e) =>
                onUpdateLabEnv({ pipetteFlowUlSec: Number(e.target.value) })
              }
              className="w-full accent-sky-700 cursor-pointer"
            />
          </label>

          <label className="space-y-1 block">
            <div className="flex items-center justify-between font-medium text-slate-700">
              <span>Pipette Compound Concentration</span>
              <span className="font-mono font-bold tabular-nums text-rose-700">
                {labEnv.pipetteConcUm.toFixed(1)} μM
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={25}
              step={0.5}
              value={labEnv.pipetteConcUm}
              onChange={(e) =>
                onUpdateLabEnv({ pipetteConcUm: Number(e.target.value) })
              }
              className="w-full accent-rose-600 cursor-pointer"
            />
          </label>
        </div>

        {/* Audio Soundscape, Proximity Audio, Stage Haptics, High-Contrast CVD Mode */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={() =>
              onUpdateLabEnv({ soundEnabled: !labEnv.soundEnabled })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              labEnv.soundEnabled
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
            }`}
          >
            {labEnv.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            Metabolic Audio: {labEnv.soundEnabled ? "On" : "Off"}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateLabEnv({
                proximityAudioEnabled: !labEnv.proximityAudioEnabled,
              })
            }
            disabled={!labEnv.soundEnabled}
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-45 ${
              labEnv.proximityAudioEnabled && labEnv.soundEnabled
                ? "bg-sky-700 text-white border-sky-700"
                : "bg-slate-50 text-slate-700 border-slate-200"
            }`}
          >
            Zoom Proximity Hum
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !labEnv.hapticsEnabled;
              onUpdateLabEnv({ hapticsEnabled: next });
              triggerLabHaptic(next, "RESISTANCE");
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              labEnv.hapticsEnabled
                ? "bg-emerald-700 text-white border-emerald-700"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
            }`}
          >
            <Vibrate className="w-3.5 h-3.5" />
            Stage Haptics: {labEnv.hapticsEnabled ? "On" : "Off"}
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateLabEnv({ highContrastCvd: !labEnv.highContrastCvd })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              labEnv.highContrastCvd
                ? "bg-amber-400 text-slate-950 border-slate-900"
                : "bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400"
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
            High-Contrast CVD
          </button>
        </div>
      </aside>

      {/* Modular Drag-and-Drop Reagent Well Panel (6 Cols) */}
      <div
        className={`xl:col-span-6 p-5 rounded-xl border space-y-4 ${
          labEnv.highContrastCvd
            ? "bg-white border-slate-900"
            : "bg-white border-slate-200"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-sky-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Modular Drag-and-Drop Fluorescent Reagent Rack
            </h3>
          </div>
          {activeReagents.length > 0 && (
            <button
              type="button"
              onClick={onClearReagents}
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Purge All Stains
            </button>
          )}
        </div>

        {/* Draggable (and keyboard-clickable) Reagent Vials */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          {REAGENT_CATALOG.map((reagent) => {
            const isAdded = activeReagents.some((r) => r.id === reagent.id);
            const swatch = labEnv.highContrastCvd
              ? reagent.cvdHex
              : reagent.fluorescenceHex;
            return (
              <div
                key={reagent.id}
                draggable
                onDragStart={(e) => handleDragStart(e, reagent)}
                className={`p-2.5 rounded-lg border transition-colors cursor-grab active:cursor-grabbing flex flex-col justify-between gap-1.5 ${
                  isAdded
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-900 border-slate-200 hover:border-sky-400"
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-black/20"
                    style={{ backgroundColor: swatch }}
                  />
                  <span className="font-semibold truncate flex-1">
                    {reagent.shortLabel}
                  </span>
                </div>
                <p
                  className={`text-[10.5px] leading-snug line-clamp-2 ${
                    isAdded ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {reagent.target}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    isAdded
                      ? onRemoveReagent(reagent.id)
                      : onAddReagent(reagent.id)
                  }
                  className={`w-full py-1 px-2 text-[11px] font-semibold rounded transition-colors ${
                    isAdded
                      ? "bg-slate-800 hover:bg-rose-700 text-white"
                      : "bg-white hover:bg-sky-50 text-sky-800 border border-slate-200"
                  }`}
                >
                  {isAdded ? "Remove from Well" : "Drag or Add"}
                </button>
              </div>
            );
          })}
        </div>

        {/* Microscope Chamber Drop Target Well */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOverWell(true);
          }}
          onDragLeave={() => setIsDragOverWell(false)}
          onDrop={handleDropOnWell}
          className={`p-3.5 rounded-lg border-2 border-dashed transition-colors ${
            isDragOverWell
              ? "bg-sky-50 border-sky-600"
              : "bg-slate-50 border-slate-300"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">
              Active Slide Fluid Chamber Well (Drop Reagents Here)
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {activeReagents.length}/6 Stains Mixed · Optimal pH Window 6.6–7.4
            </span>
          </div>

          {activeReagents.length === 0 ? (
            <p className="text-[11px] text-slate-500 mt-1.5">
              Drag any reagent vial above into this fluid chamber (or click &ldquo;Drag or Add&rdquo;) to trigger live fluorescence membrane &amp; organelle staining reactions.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {activeReagents.map((ar) => {
                const def = REAGENT_CATALOG.find((r) => r.id === ar.id);
                if (!def) return null;
                return (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => onRemoveReagent(ar.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:border-rose-400 rounded-md text-[11px] font-mono text-slate-800"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs"
                      style={{
                        backgroundColor: labEnv.highContrastCvd
                          ? def.cvdHex
                          : def.fluorescenceHex,
                      }}
                    />
                    {def.shortLabel} ({ar.concentrationUm}μM) ×
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
