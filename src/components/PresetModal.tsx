import { useEffect, useState, type CSSProperties } from "react";
import { Keyboard, ShieldCheck, SlidersHorizontal, Sparkles, Sun, X } from "lucide-react";
import {
  AIM_POINTS,
  ALL_LAYOUTS,
  ALL_SOURCES,
  COLOUR_TONES,
  EMPTY_PRESET_SETTINGS,
  EYE_SAVER_LEVELS,
  PICTURE_MODES,
  RESPONSE_TIMES,
  SCREEN_SIZES,
  LAYOUT_META,
  LIGHTING_EFFECTS,
  SOURCE_PORT_LABEL,
  type InputAlias,
  type Layout,
  type LightingEffect,
  type PaneChannel,
  type Preset,
  type PresetSettings,
  type SourceCode,
} from "../types";
import { LayoutThumbnail } from "./LayoutThumbnail";

const named = (names: readonly string[]) => (v: number | boolean) =>
  names[v as number] ?? String(v);
const onOff = (v: number | boolean) => (v ? "On" : "Off");

const SETTING_ITEMS: {
  key: keyof PresetSettings;
  label: string;
  format: (value: number | boolean) => string;
}[] = [
  { key: "pictureMode", label: "Picture Mode", format: named(PICTURE_MODES) },
  { key: "contrast", label: "Contrast", format: String },
  { key: "sharpness", label: "Sharpness", format: String },
  { key: "colourTone", label: "Colour Tone", format: named(COLOUR_TONES) },
  { key: "eyeSaver", label: "Eye Saver", format: named(EYE_SAVER_LEVELS) },
  { key: "redGain", label: "Red", format: String },
  { key: "greenGain", label: "Green", format: String },
  { key: "blueGain", label: "Blue", format: String },
  { key: "screenSize", label: "Screen Size", format: named(SCREEN_SIZES) },
  { key: "adaptiveSync", label: "Adaptive-Sync", format: onOff },
  { key: "responseTime", label: "Response Time", format: named(RESPONSE_TIMES) },
  { key: "blackEqualizer", label: "Black Equalizer", format: String },
  { key: "aimPoint", label: "Aim Point", format: named(AIM_POINTS) },
  { key: "volume", label: "Volume", format: String },
  { key: "muted", label: "Mute", format: onOff },
];

interface PresetModalProps {
  initial: Preset | null;
  current: PresetSettings;
  aliases: Record<SourceCode, InputAlias>;
  onClose: () => void;
  onSave: (preset: Preset) => void;
}

export function PresetModal({
  initial,
  current,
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
  const [brightness, setBrightness] = useState<number>(initial?.brightness ?? 30);
  const [includeLighting, setIncludeLighting] = useState(
    initial?.lighting !== null && initial?.lighting !== undefined
  );
  const [lightingOn, setLightingOn] = useState(initial?.lighting?.on ?? true);
  const [lightingEffect, setLightingEffect] = useState<LightingEffect>(
    initial?.lighting?.effect ?? "STATIC"
  );
  const [lightingColour, setLightingColour] = useState<number>(
    initial?.lighting?.colour ?? 2
  );
  const [settings, setSettings] = useState<PresetSettings>({
    ...EMPTY_PRESET_SETTINGS,
    ...initial?.settings,
  });
  const [hotkey, setHotkey] = useState<string>(initial?.hotkey ?? "");
  const [askToKeep, setAskToKeep] = useState(initial?.askToKeep ?? true);
  const [recordingHotkey, setRecordingHotkey] = useState(false);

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
      settings,
      hotkey: hotkey.trim() || null,
      askToKeep,
      accent: "#e6a96c",
    };
    onSave(preset);
  };

  return (
    <div
      style={{ background: "var(--surface-scrim)" }}
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface-popover)",
          borderColor: "var(--border-strong)",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.55)",
        }}
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border p-5 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2
            style={{ color: "var(--text-primary)" }}
            className="text-[15px] font-semibold"
          >
            {initial?.name ? "Edit Preset" : "Save Preset"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{ color: "var(--text-muted)" }}
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Name */}
        <div>
          <label
            style={{ color: "var(--text-secondary)" }}
            className="block text-xs font-medium mb-1.5"
          >
            Name
          </label>
          <input
            type="text"
            required
            autoFocus
            placeholder="e.g. Work: Mac + PC, Gaming 240Hz"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={{
              background: "var(--surface-elevated)",
              borderColor: "var(--border-strong)",
              color: "var(--text-primary)",
            }}
            className="w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none"
          />
        </div>

        {/* Layout */}
        <div className="space-y-2">
          <label
            style={{ color: "var(--text-secondary)" }}
            className="block text-xs font-medium"
          >
            Layout
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {ALL_LAYOUTS.map((l) => {
              const active = layout === l;
              return (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLayout(l)}
                  style={{
                    background: active
                      ? "var(--inv-bg)"
                      : "var(--surface-elevated)",
                    borderColor: active
                      ? "var(--inv-bg)"
                      : "var(--border-subtle)",
                    color: active ? "var(--inv-text)" : "var(--text-secondary)",
                  }}
                  className="rounded-xl p-2 border flex flex-col items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <LayoutThumbnail layout={l} active={active} className="w-12 h-4" />
                  <span className="text-[11px] font-medium truncate max-w-full">
                    {LAYOUT_META[l].shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pane Inputs */}
        <div className="space-y-2">
          <label
            style={{ color: "var(--text-secondary)" }}
            className="block text-xs font-medium"
          >
            Input Sources
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {meta.panes.map((pane) => (
              <div
                key={pane.channel}
                style={{
                  background: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border p-2.5"
              >
                <div
                  style={{ color: "var(--text-muted)" }}
                  className="text-[10px] font-medium uppercase tracking-wider mb-1.5"
                >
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
                  style={{
                    background: "var(--surface-control)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                  className="w-full rounded-lg border px-2 py-1.5 text-xs focus:outline-none"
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
            <label
              style={{ color: "var(--text-secondary)" }}
              className="block text-xs font-medium"
            >
              Audio Pane
            </label>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setAudioSource(null)}
                style={{
                  background:
                    audioSource === null
                      ? "var(--inv-bg)"
                      : "var(--surface-elevated)",
                  color:
                    audioSource === null
                      ? "var(--inv-text)"
                      : "var(--text-secondary)",
                  borderColor: "var(--border-subtle)",
                }}
                className="px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
              >
                Keep Current
              </button>
              {meta.panes.map((pane) => (
                <button
                  key={pane.channel}
                  type="button"
                  onClick={() => setAudioSource(pane.audioIndex)}
                  style={{
                    background:
                      audioSource === pane.audioIndex
                        ? "var(--inv-bg)"
                        : "var(--surface-elevated)",
                    color:
                      audioSource === pane.audioIndex
                        ? "var(--inv-text)"
                        : "var(--text-secondary)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
                >
                  {pane.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Optional Brightness & Lighting */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            style={{
              background: "var(--surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3 space-y-2"
          >
            <label
              style={{ color: "var(--text-primary)" }}
              className="flex items-center justify-between text-xs font-medium cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5" />
                Brightness
              </span>
              <input
                type="checkbox"
                checked={includeBrightness}
                onChange={(e) => setIncludeBrightness(e.target.checked)}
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
                  style={
                    { "--range-fill": `${(brightness / 50) * 100}%` } as CSSProperties
                  }
                  className="w-full"
                />
                <span
                  style={{ color: "var(--text-secondary)" }}
                  className="text-xs tabular-nums w-9 text-right"
                >
                  {brightness}
                </span>
              </div>
            )}
          </div>

          <div
            style={{
              background: "var(--surface-elevated)",
              borderColor: "var(--border-subtle)",
            }}
            className="rounded-xl border p-3 space-y-2"
          >
            <label
              style={{ color: "var(--text-primary)" }}
              className="flex items-center justify-between text-xs font-medium cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Core Lighting
              </span>
              <input
                type="checkbox"
                checked={includeLighting}
                onChange={(e) => setIncludeLighting(e.target.checked)}
              />
            </label>
            {includeLighting && (
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setLightingOn(!lightingOn)}
                  style={{
                    background: lightingOn
                      ? "var(--inv-bg)"
                      : "var(--surface-control)",
                    color: lightingOn
                      ? "var(--inv-text)"
                      : "var(--text-secondary)",
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer"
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
                      style={{
                        background: "var(--surface-control)",
                        color: "var(--text-primary)",
                      }}
                      className="flex-1 rounded-md px-1.5 py-1 text-[11px]"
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
                      style={{
                        background: "var(--surface-control)",
                        color: "var(--text-primary)",
                      }}
                      className="w-11 rounded-md px-1.5 py-1 text-[11px] tabular-nums"
                    />
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            background: "var(--surface-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-xl border p-3 space-y-2.5"
        >
          <div
            style={{ color: "var(--text-primary)" }}
            className="flex items-center gap-1.5 text-xs font-medium"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Picture, game and sound</span>
            <div className="ml-auto flex gap-1.5">
              {(
                [
                  ["Current", current],
                  ["None", EMPTY_PRESET_SETTINGS],
                ] as const
              ).map(([name, value]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSettings({ ...value })}
                  style={{
                    background: "var(--surface-control)",
                    color: "var(--text-secondary)",
                  }}
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer"
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SETTING_ITEMS.map(({ key, label, format }) => {
              const saved = settings[key];
              const offered = saved ?? current[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={saved !== null}
                  disabled={offered === null}
                  title={
                    offered === null
                      ? "The monitor isn't reporting this right now"
                      : undefined
                  }
                  onClick={() =>
                    setSettings({
                      ...settings,
                      [key]: saved !== null ? null : current[key],
                    })
                  }
                  style={{
                    background:
                      saved !== null ? "var(--inv-bg)" : "var(--surface-control)",
                    color:
                      saved !== null ? "var(--inv-text)" : "var(--text-secondary)",
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {label}
                  {offered !== null && (
                    <span className="opacity-60"> {format(offered)}</span>
                  )}
                </button>
              );
            })}
          </div>
          <p style={{ color: "var(--text-muted)" }} className="text-[11px]">
            Highlighted settings are applied with the preset, using the value
            shown. The rest are left as they are.
          </p>
        </div>

        {/* Hotkey */}
        <div
          style={{
            background: "var(--surface-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <Keyboard
              style={{ color: "var(--text-muted)" }}
              className="w-4 h-4 shrink-0"
            />
            <span
              style={{ color: "var(--text-primary)" }}
              className="text-xs font-medium"
            >
              Global Shortcut
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRecordingHotkey(!recordingHotkey)}
              style={{
                background: recordingHotkey
                  ? "var(--inv-bg)"
                  : "var(--surface-control)",
                color: recordingHotkey
                  ? "var(--inv-text)"
                  : "var(--text-primary)",
                borderColor: "var(--border-subtle)",
              }}
              className="px-3 py-1 rounded-lg text-xs border cursor-pointer"
            >
              {recordingHotkey ? "Press keys…" : hotkey || "Record…"}
            </button>
            {hotkey && (
              <button
                type="button"
                onClick={() => setHotkey("")}
                style={{ color: "var(--text-muted)" }}
                className="text-xs hover:opacity-80 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <label
          style={{
            background: "var(--surface-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck
              style={{ color: "var(--text-muted)" }}
              className="w-4 h-4 shrink-0"
            />
            <div>
              <div
                style={{ color: "var(--text-primary)" }}
                className="text-xs font-medium"
              >
                Ask to keep changes
              </div>
              <div
                style={{ color: "var(--text-muted)" }}
                className="text-[11px]"
              >
                Safe Mode reverts this preset after 15s unless you confirm
              </div>
            </div>
          </div>
          <input
            type="checkbox"
            checked={askToKeep}
            onChange={(e) => setAskToKeep(e.target.checked)}
          />
        </label>

        {/* Footer */}
        <div
          style={{ borderColor: "var(--border-subtle)" }}
          className="flex items-center justify-end gap-2 pt-3 border-t"
        >
          <button
            type="button"
            onClick={onClose}
            style={{ color: "var(--text-secondary)" }}
            className="px-4 py-2 rounded-full text-xs font-medium hover:opacity-80 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            style={{
              background: "var(--inv-bg)",
              color: "var(--inv-text)",
            }}
            className="px-5 py-2 rounded-full text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            Save Preset
          </button>
        </div>
      </form>
    </div>
  );
}
