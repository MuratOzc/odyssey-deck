import { useEffect, useState } from "react";
import { Keyboard, Sparkles, Sun, X } from "lucide-react";
import {
  ALL_LAYOUTS,
  ALL_SOURCES,
  LAYOUT_META,
  LIGHTING_EFFECTS,
  PRESET_ACCENTS,
  SOURCE_PORT_LABEL,
  type InputAlias,
  type Layout,
  type LightingEffect,
  type PaneChannel,
  type Preset,
  type SourceCode,
} from "../types";
import { LayoutThumbnail } from "./LayoutThumbnail";

interface PresetModalProps {
  initial: Preset | null;
  aliases: Record<SourceCode, InputAlias>;
  onClose: () => void;
  onSave: (preset: Preset) => void;
}

export function PresetModal({
  initial,
  aliases,
  onClose,
  onSave,
}: PresetModalProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [layout, setLayout] = useState<Layout>(initial?.layout ?? "PBP2_50_50");
  const [paneSources, setPaneSources] = useState<
    Partial<Record<PaneChannel, SourceCode>>
  >(initial?.paneSources ?? { PANE1: "DP", PANE2: "HDMI1" });
  const [audioSource, setAudioSource] = useState<number | null>(
    initial?.audioSource ?? null
  );
  const [includeBrightness, setIncludeBrightness] = useState(
    initial?.brightness !== null && initial?.brightness !== undefined
  );
  const [brightness, setBrightness] = useState<number>(initial?.brightness ?? 35);
  const [includeLighting, setIncludeLighting] = useState(
    initial?.lighting !== null && initial?.lighting !== undefined
  );
  const [lightingOn, setLightingOn] = useState(initial?.lighting?.on ?? true);
  const [lightingEffect, setLightingEffect] = useState<LightingEffect>(
    initial?.lighting?.effect ?? "STATIC"
  );
  const [lightingColour, setLightingColour] = useState<number>(
    initial?.lighting?.colour ?? 7
  );
  const [hotkey, setHotkey] = useState<string>(initial?.hotkey ?? "");
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [accent, setAccent] = useState(initial?.accent ?? PRESET_ACCENTS[0]);

  const meta = LAYOUT_META[layout];

  useEffect(() => {
    if (!recordingHotkey) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingHotkey(false);
        return;
      }
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;
      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Ctrl");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");
      if (e.metaKey) parts.push("Super");
      const key =
        e.key.length === 1 ? e.key.toUpperCase() : e.key.replace(/^Arrow/, "");
      parts.push(key);
      if (parts.length >= 2) {
        setHotkey(parts.join("+"));
        setRecordingHotkey(false);
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [recordingHotkey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const filteredPanes: Partial<Record<PaneChannel, SourceCode>> = {};
    for (const p of meta.panes) {
      filteredPanes[p.channel] = paneSources[p.channel] ?? "DP";
    }
    const preset: Preset = {
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      layout,
      paneSources: filteredPanes,
      audioSource: layout === "OFF" ? null : audioSource,
      brightness: includeBrightness ? brightness : null,
      lighting: includeLighting
        ? {
            on: lightingOn,
            effect: lightingOn ? lightingEffect : null,
            colour: lightingOn ? lightingColour : null,
          }
        : null,
      hotkey: hotkey.trim() || null,
      accent,
    };
    onSave(preset);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/12 bg-slate-950 shadow-2xl p-5 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100">
            {initial ? "Edit Preset" : "Create Preset"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Name & Accent */}
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Preset Name
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g. Work 50/50, Gaming 240Hz, Night Mode"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl bg-white/[0.04] border border-white/12 px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/70"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              Accent
            </label>
            <div className="flex items-center gap-1.5 h-[38px]">
              {PRESET_ACCENTS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAccent(c)}
                  className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                    accent === c
                      ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-slate-950"
                      : "opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Layout Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">
            Layout
          </label>
          <div className="grid grid-cols-3 gap-2">
            {ALL_LAYOUTS.map((l) => {
              const active = layout === l;
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLayout(l)}
                  className={`rounded-xl p-2 border text-left transition-all cursor-pointer ${
                    active
                      ? "border-sky-400/60 bg-sky-500/15"
                      : "border-white/8 bg-white/[0.02] hover:bg-white/[0.05]"
                  }`}
                >
                  <LayoutThumbnail layout={l} active={active} accent={accent} />
                  <div className="mt-1 text-[11px] font-medium text-slate-200 truncate">
                    {LAYOUT_META[l].shortLabel}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pane Inputs */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">
            Input Routing
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {meta.panes.map((pane) => (
              <div
                key={pane.channel}
                className="rounded-xl border border-white/8 bg-white/[0.025] p-2.5"
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                  {pane.label}
                </div>
                <select
                  value={paneSources[pane.channel] ?? "DP"}
                  onChange={(e) =>
                    setPaneSources({
                      ...paneSources,
                      [pane.channel]: e.target.value as SourceCode,
                    })
                  }
                  className="w-full rounded-lg bg-slate-900 border border-white/10 px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                >
                  {ALL_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {aliases[s].name} ({SOURCE_PORT_LABEL[s]})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Optional Audio */}
        {layout !== "OFF" && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-400">
              Audio Source (optional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAudioSource(null)}
                className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                  audioSource === null
                    ? "bg-sky-500/20 text-sky-200 border-sky-400/50"
                    : "bg-white/[0.03] text-slate-400 border-white/8"
                }`}
              >
                Keep Current
              </button>
              {meta.panes.map((pane) => (
                <button
                  key={pane.channel}
                  type="button"
                  onClick={() => setAudioSource(pane.audioIndex)}
                  className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                    audioSource === pane.audioIndex
                      ? "bg-sky-500/20 text-sky-200 border-sky-400/50"
                      : "bg-white/[0.03] text-slate-300 border-white/8"
                  }`}
                >
                  {pane.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Optional Brightness & Core Lighting */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-white/8 bg-white/[0.025] p-3 space-y-2">
            <label className="flex items-center justify-between text-xs font-medium text-slate-200 cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                Set Brightness
              </span>
              <input
                type="checkbox"
                checked={includeBrightness}
                onChange={(e) => setIncludeBrightness(e.target.checked)}
                className="accent-sky-400"
              />
            </label>
            {includeBrightness && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="range"
                  min={0}
                  max={50}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
                <span className="text-xs font-mono text-slate-300 w-10 text-right">
                  {Math.round((brightness / 50) * 100)}%
                </span>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/8 bg-white/[0.025] p-3 space-y-2">
            <label className="flex items-center justify-between text-xs font-medium text-slate-200 cursor-pointer">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                Set Core Lighting
              </span>
              <input
                type="checkbox"
                checked={includeLighting}
                onChange={(e) => setIncludeLighting(e.target.checked)}
                className="accent-sky-400"
              />
            </label>
            {includeLighting && (
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLightingOn(!lightingOn)}
                  className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer ${
                    lightingOn
                      ? "bg-sky-500/20 text-sky-200 border-sky-400/40"
                      : "bg-white/5 text-slate-400 border-white/10"
                  }`}
                >
                  {lightingOn ? "On" : "Off"}
                </button>
                {lightingOn && (
                  <>
                    <select
                      value={lightingEffect}
                      onChange={(e) =>
                        setLightingEffect(e.target.value as LightingEffect)
                      }
                      className="flex-1 rounded-md bg-slate-900 border border-white/10 px-2 py-1 text-[11px] text-slate-200"
                    >
                      {LIGHTING_EFFECTS.map((eff) => (
                        <option key={eff.id} value={eff.id}>
                          {eff.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={51}
                      value={lightingColour}
                      onChange={(e) =>
                        setLightingColour(
                          Math.max(0, Math.min(51, Number(e.target.value)))
                        )
                      }
                      title="OSD palette index (0-51)"
                      className="w-12 rounded-md bg-slate-900 border border-white/10 px-1.5 py-1 text-[11px] font-mono text-slate-200"
                    />
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Global Hotkey */}
        <div className="rounded-xl border border-white/8 bg-white/[0.025] p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-slate-400" />
            <div>
              <div className="text-xs font-medium text-slate-200">
                Global Hotkey
              </div>
              <div className="text-[11px] text-slate-500">
                Works anywhere on your desktop (e.g. Ctrl+Alt+1)
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRecordingHotkey(!recordingHotkey)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                recordingHotkey
                  ? "border-sky-400 bg-sky-500/20 text-sky-200 animate-pulse"
                  : "border-white/12 bg-slate-900 text-slate-200 hover:border-white/25"
              }`}
            >
              {recordingHotkey
                ? "Press keys…"
                : hotkey || "Record Shortcut"}
            </button>
            {hotkey && (
              <button
                type="button"
                onClick={() => setHotkey("")}
                className="text-xs text-slate-500 hover:text-slate-200 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/8">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-white/6 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors cursor-pointer"
          >
            {initial ? "Save Changes" : "Create Preset"}
          </button>
        </div>
      </form>
    </div>
  );
}
