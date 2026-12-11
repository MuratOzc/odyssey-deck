import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AlertCircle,
  Bookmark,
  Cable,
  Check,
  Copy,
  Edit3,
  FlaskConical,
  Layers,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { api } from "../api";
import {
  ALL_LAYOUTS,
  ALL_SOURCES,
  LAYOUT_META,
  PRESET_ACCENTS,
  SOURCE_PORT_LABEL,
  presetMatchesStatus,
  type AppConfig,
  type AppSnapshot,
  type InputAlias,
  type Layout,
  type LightingEffect,
  type PaneChannel,
  type Preset,
  type SourceCode,
  type VcpDebugEntry,
} from "../types";
import { BrightnessControl } from "../components/BrightnessControl";
import { CoreLightingStudio } from "../components/CoreLightingStudio";
import { DEVICE_ICON_OPTIONS, DeviceIcon } from "../components/DeviceIcon";
import { LayoutThumbnail } from "../components/LayoutThumbnail";
import { MonitorCanvas } from "../components/MonitorCanvas";
import { PresetModal } from "../components/PresetModal";
import { SafetyBanner } from "../components/SafetyBanner";

type TabId = "deck" | "presets" | "lighting" | "inputs" | "lab";

interface MainViewProps {
  snapshot: AppSnapshot;
  progressStep: string | null;
  safetySeconds: number | null;
  onRefresh: (rediscover?: boolean) => void;
  onSelectLayout: (layout: Layout) => void;
  onSelectPaneSource: (channel: PaneChannel, source: SourceCode) => void;
  onSelectMainSource: (source: SourceCode) => void;
  onSelectAudio: (audioIndex: number) => void;
  onApplyPreset: (id: string) => void;
  onSavePreset: (preset: Preset) => void;
  onDeletePreset: (id: string) => void;
  onBrightness: (value: number) => Promise<void>;
  onToggleLighting: (on: boolean) => void;
  onLightingEffect: (effect: LightingEffect) => void;
  onLightingColour: (colour: number) => void;
  onUpdateAliases: (aliases: Record<SourceCode, InputAlias>) => void;
  onSaveSettings: (cfg: AppConfig) => void;
  onKeepSafety: () => void;
  onRevertSafety: () => void;
  onClearError: () => void;
}

export function MainView({
  snapshot,
  progressStep,
  safetySeconds,
  onRefresh,
  onSelectLayout,
  onSelectPaneSource,
  onSelectMainSource,
  onSelectAudio,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  onBrightness,
  onToggleLighting,
  onLightingEffect,
  onLightingColour,
  onUpdateAliases,
  onSaveSettings,
  onKeepSafety,
  onRevertSafety,
  onClearError,
}: MainViewProps) {
  const [tab, setTab] = useState<TabId>("deck");
  const [editingPreset, setEditingPreset] = useState<Preset | null | undefined>(
    undefined
  );
  const [aliasDraft, setAliasDraft] = useState<Record<SourceCode, InputAlias>>(
    snapshot.config.inputAliases
  );
  const [aliasesDirty, setAliasesDirty] = useState(false);
  const [debugEntries, setDebugEntries] = useState<VcpDebugEntry[] | null>(null);
  const [scanningVcps, setScanningVcps] = useState(false);
  const [copiedDebug, setCopiedDebug] = useState(false);
  const [autostart, setAutostart] = useState(false);

  const { status, extras, transport, config, lastError, busy } = snapshot;
  const connected = transport.kind !== "DISCONNECTED";

  useEffect(() => {
    setAliasDraft(config.inputAliases);
    setAliasesDirty(false);
  }, [config.inputAliases]);

  useEffect(() => {
    void api.getAutostart().then(setAutostart);
  }, []);

  const appWindow = getCurrentWindow();

  const openSaveCurrentPreset = () => {
    const layout = status?.layout ?? "PBP2_50_50";
    const preset: Preset = {
      id: crypto.randomUUID(),
      name: "",
      layout,
      paneSources: { ...(status?.paneSources ?? {}) },
      audioSource: layout === "OFF" ? null : status?.audioSource ?? null,
      brightness: extras?.brightness ?? null,
      lighting: null,
      hotkey: null,
      accent: PRESET_ACCENTS[config.presets.length % PRESET_ACCENTS.length],
    };
    setEditingPreset(preset);
  };

  const handleScanVcps = async () => {
    setScanningVcps(true);
    try {
      const entries = await api.probeDebugVcps();
      setDebugEntries(entries);
    } finally {
      setScanningVcps(false);
    }
  };

  const handleCopyDebug = async () => {
    if (!debugEntries) return;
    const report = [
      `Odyssey Deck Diagnostics`,
      `Transport: ${transport.kind} (${transport.detail})`,
      `Hardware ID: ${transport.hardwareId ?? "N/A"}`,
      `---`,
      ...debugEntries.map(
        (e) =>
          `${e.code}  ${e.label.padEnd(28)}  ${e.hex ?? "----"}  ${
            e.note ?? ""
          }`
      ),
    ].join("\n");
    await navigator.clipboard.writeText(report);
    setCopiedDebug(true);
    setTimeout(() => setCopiedDebug(false), 1800);
  };

  const navItems: { id: TabId; label: string; icon: React.ReactNode; badge?: string }[] = [
    { id: "deck", label: "Deck", icon: <Layers className="w-4 h-4" /> },
    {
      id: "presets",
      label: "Presets",
      icon: <Bookmark className="w-4 h-4" />,
      badge: config.presets.length > 0 ? String(config.presets.length) : undefined,
    },
    { id: "lighting", label: "Lighting", icon: <Sparkles className="w-4 h-4" /> },
    { id: "inputs", label: "Inputs", icon: <Cable className="w-4 h-4" /> },
    { id: "lab", label: "Lab & Settings", icon: <FlaskConical className="w-4 h-4" /> },
  ];

  return (
    <div className="h-screen w-screen rounded-2xl border border-white/10 bg-[#080b12] text-slate-100 flex flex-col overflow-hidden shadow-2xl">
      {/* Custom Frameless Titlebar */}
      <header
        data-tauri-drag-region
        className="h-11 shrink-0 flex items-center justify-between px-4 border-b border-white/8 bg-[#0c101a]"
      >
        <div data-tauri-drag-region className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shadow">
            <div className="w-3.5 h-1.5 rounded-[2px] bg-slate-950/90 flex gap-[1.5px] p-[1px]">
              <div className="flex-1 bg-sky-300 rounded-[1px]" />
              <div className="flex-1 bg-indigo-300 rounded-[1px]" />
            </div>
          </div>
          <span
            data-tauri-drag-region
            className="text-sm font-semibold tracking-tight text-slate-100"
          >
            Odyssey Deck
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
              connected
                ? transport.kind === "NV_API"
                  ? "bg-violet-500/15 text-violet-300 border-violet-400/30"
                  : "bg-emerald-500/12 text-emerald-300 border-emerald-400/25"
                : "bg-rose-500/12 text-rose-300 border-rose-400/25"
            }`}
          >
            {connected ? (
              <Wifi className="w-3 h-3" />
            ) : (
              <WifiOff className="w-3 h-3" />
            )}
            <span>
              {transport.kind === "NV_API"
                ? "NVAPI Fallback"
                : transport.kind === "DXVA2"
                ? `DXVA2${transport.hardwareId ? ` · ${transport.hardwareId}` : ""}`
                : transport.detail}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRefresh(true)}
            title="Re-scan monitor connections and refresh"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs text-slate-300 hover:text-white hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin text-sky-400" : ""}`} />
            <span>Refresh</span>
          </button>
          <div className="w-px h-4 bg-white/10 mx-1.5" />
          <button
            type="button"
            onClick={() => void appWindow.minimize()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void appWindow.toggleMaximize()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
          >
            <Square className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => void appWindow.close()}
            title={config.closeToTray ? "Hide to system tray" : "Quit Odyssey Deck"}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-200 hover:bg-rose-500/25 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="flex-1 flex min-h-0">
        {/* Sidebar */}
        <aside className="w-48 shrink-0 border-r border-white/8 bg-[#0a0e17] p-3 flex flex-col justify-between">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                    active
                      ? "bg-sky-500/16 text-sky-200 border border-sky-400/35 shadow-[0_0_24px_-10px_rgba(56,189,248,0.8)]"
                      : "text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    <span>{item.label}</span>
                  </span>
                  {item.badge && (
                    <span className="px-1.5 py-0.5 rounded-md bg-white/8 text-[10px] font-mono text-slate-300">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Bottom Hardware Summary */}
          <div className="rounded-xl border border-white/8 bg-white/[0.02] p-3 space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500">
              Hardware Target
            </div>
            <div className="text-xs font-semibold text-slate-200">
              Odyssey Neo G9 57&quot;
            </div>
            <div className="text-[11px] text-slate-400 font-mono">
              G95NC · FW 1009.2+
            </div>
            {status?.layout === "OFF" && status.rememberedLayout && (
              <div className="pt-1 text-[10px] text-slate-500 border-t border-white/6">
                Remembers:{" "}
                <span className="text-slate-300">
                  {LAYOUT_META[status.rememberedLayout].shortLabel}
                </span>
              </div>
            )}
          </div>
        </aside>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Global Busy / Progress Bar */}
          {busy && (
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-400/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-200">
              <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
              <span className="font-medium">
                {progressStep || snapshot.busyStep || "Communicating with monitor…"}
              </span>
            </div>
          )}

          {/* Safety Countdown */}
          {safetySeconds !== null && (
            <SafetyBanner
              secondsLeft={safetySeconds}
              onKeep={onKeepSafety}
              onRevert={onRevertSafety}
            />
          )}

          {/* Error Banner */}
          {lastError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="flex-1 select-text leading-relaxed">{lastError}</span>
              <button
                type="button"
                onClick={onClearError}
                className="text-rose-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ==================== DECK TAB ==================== */}
          {tab === "deck" && (
            <div className="space-y-6">
              {/* Hero Interactive 32:9 Monitor Canvas */}
              <section className="rounded-2xl border border-white/8 bg-gradient-to-b from-white/[0.03] to-transparent p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-base font-semibold text-slate-100">
                      Live Monitor Canvas
                    </h1>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Click any pane to switch its input, or click a speaker pill to route audio.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !status}
                    onClick={openSaveCurrentPreset}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/35 transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Save as Preset</span>
                  </button>
                </div>

                <MonitorCanvas
                  status={status}
                  lighting={extras?.lighting ?? null}
                  aliases={config.inputAliases}
                  busy={busy}
                  onSelectPaneSource={onSelectPaneSource}
                  onSelectMainSource={onSelectMainSource}
                  onSelectAudio={onSelectAudio}
                />
              </section>

              {/* Layout Grid */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Layouts (VCP 0xE2)
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    Active:{" "}
                    <span className="text-slate-200 font-medium">
                      {status ? LAYOUT_META[status.layout].label : "Unknown"}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {ALL_LAYOUTS.map((l) => {
                    const meta = LAYOUT_META[l];
                    const active = status?.layout === l;
                    return (
                      <button
                        key={l}
                        type="button"
                        disabled={busy}
                        onClick={() => onSelectLayout(l)}
                        className={`rounded-xl p-3 border text-left transition-all cursor-pointer disabled:opacity-45 ${
                          active
                            ? "bg-sky-500/16 border-sky-400/60 shadow-[0_0_24px_-10px_rgba(56,189,248,0.85)]"
                            : "bg-white/[0.025] border-white/8 hover:bg-white/[0.06] hover:border-white/15"
                        }`}
                      >
                        <LayoutThumbnail layout={l} active={active} />
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {meta.label}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                            {meta.aspectText}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Quick Brightness + Core Lighting Row */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <BrightnessControl
                  brightness={extras?.brightness ?? null}
                  disabled={busy}
                  onChange={onBrightness}
                />
                <div className="rounded-xl border border-white/8 bg-white/[0.03] px-4 py-3.5 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                      <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                      <span>Core Lighting</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {extras?.lighting
                        ? extras.lighting.source === "CORE_SYNC"
                          ? "CoreSync active (OSD controlled)"
                          : extras.lighting.source === "MANUAL"
                          ? `Manual · ${extras.lighting.effect ?? "Active"}`
                          : "Off"
                        : "Not detected"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("lighting")}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white/7 hover:bg-white/12 text-slate-200 border border-white/10 cursor-pointer"
                  >
                    Open Studio
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* ==================== PRESETS TAB ==================== */}
          {tab === "presets" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-base font-semibold text-slate-100">
                    Preset Studio
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    One-click setups combining layout, input routing, audio, brightness, Core Lighting, and global hotkeys.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {status && (
                    <button
                      type="button"
                      onClick={openSaveCurrentPreset}
                      className="px-3 py-2 rounded-xl text-xs font-medium bg-white/6 hover:bg-white/10 text-slate-200 border border-white/10 cursor-pointer"
                    >
                      Snapshot Current
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingPreset(null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Preset</span>
                  </button>
                </div>
              </div>

              {config.presets.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.015] p-10 text-center space-y-3">
                  <Bookmark className="w-8 h-8 text-slate-600 mx-auto" />
                  <div className="text-sm font-medium text-slate-300">
                    No presets saved yet
                  </div>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Create presets like &quot;Work 50/50&quot; or &quot;Gaming 240Hz&quot; with optional brightness, Core Lighting, and global keyboard shortcuts.
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingPreset(null)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create First Preset</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {config.presets.map((preset) => {
                    const active = presetMatchesStatus(preset, status);
                    const meta = LAYOUT_META[preset.layout];
                    return (
                      <div
                        key={preset.id}
                        className={`rounded-2xl p-4 border transition-all flex flex-col gap-3 ${
                          active
                            ? "bg-sky-500/12 border-sky-400/55 shadow-[0_0_30px_-12px_rgba(56,189,248,0.85)]"
                            : "bg-white/[0.025] border-white/8 hover:border-white/15"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: preset.accent }}
                            />
                            <h3 className="text-sm font-semibold text-slate-100 truncate">
                              {preset.name}
                            </h3>
                            {active && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-400/20 text-sky-300 border border-sky-400/40">
                                Active
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditingPreset(preset)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/8 cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeletePreset(preset.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <LayoutThumbnail
                          layout={preset.layout}
                          active={active}
                          accent={preset.accent}
                          className="w-full h-8"
                        />

                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          {meta.panes.map((pane) => {
                            const src = preset.paneSources[pane.channel];
                            const alias = src ? config.inputAliases[src] : null;
                            return (
                              <span
                                key={pane.channel}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.05] text-slate-300 border border-white/6"
                              >
                                <span className="text-slate-500">{pane.label}:</span>
                                <span className="font-medium">
                                  {alias?.name ?? "—"}
                                </span>
                              </span>
                            );
                          })}
                          {preset.brightness !== null && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-300 border border-amber-400/20">
                              {Math.round((preset.brightness / 50) * 100)}% Bri
                            </span>
                          )}
                          {preset.hotkey && (
                            <span className="px-2 py-0.5 rounded-md bg-white/8 text-slate-300 font-mono">
                              {preset.hotkey}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onApplyPreset(preset.id)}
                          className="mt-auto w-full py-2 rounded-xl text-xs font-semibold bg-white/8 hover:bg-sky-500 hover:text-slate-950 text-slate-100 transition-colors cursor-pointer disabled:opacity-45"
                        >
                          Apply Preset
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==================== LIGHTING TAB ==================== */}
          {tab === "lighting" && (
            <div className="space-y-5">
              <div>
                <h1 className="text-base font-semibold text-slate-100">
                  Brightness & Core Lighting Studio
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Control panel luminance (VCP 0x10) and rear Core Lighting effects & colours (VCP 0xF8–0xFA).
                </p>
              </div>
              <BrightnessControl
                brightness={extras?.brightness ?? null}
                disabled={busy}
                onChange={onBrightness}
              />
              <CoreLightingStudio
                lighting={extras?.lighting ?? null}
                busy={busy}
                onToggle={onToggleLighting}
                onEffect={onLightingEffect}
                onColour={onLightingColour}
              />
            </div>
          )}

          {/* ==================== INPUTS TAB ==================== */}
          {tab === "inputs" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-base font-semibold text-slate-100">
                    Connected Devices & Port Aliases
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Give each physical port on your G95NC a friendly device name, icon, and colour tag.
                  </p>
                </div>
                {aliasesDirty && (
                  <button
                    type="button"
                    onClick={() => onUpdateAliases(aliasDraft)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer"
                  >
                    Save Aliases
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {ALL_SOURCES.map((src) => {
                  const item = aliasDraft[src];
                  return (
                    <div
                      key={src}
                      className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-8 h-8 rounded-xl flex items-center justify-center"
                            style={{
                              backgroundColor: `${item.color}25`,
                              color: item.color,
                            }}
                          >
                            <DeviceIcon name={item.icon} className="w-4 h-4" />
                          </span>
                          <div>
                            <div className="text-xs font-semibold text-slate-100">
                              {SOURCE_PORT_LABEL[src]}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500">
                              {src}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] text-slate-400 mb-1">
                          Device Label
                        </label>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => {
                            setAliasDraft({
                              ...aliasDraft,
                              [src]: { ...item, name: e.target.value },
                            });
                            setAliasesDirty(true);
                          }}
                          className="w-full rounded-xl bg-slate-950 border border-white/10 px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1 flex-wrap">
                          {DEVICE_ICON_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              title={opt.label}
                              onClick={() => {
                                setAliasDraft({
                                  ...aliasDraft,
                                  [src]: { ...item, icon: opt.id },
                                });
                                setAliasesDirty(true);
                              }}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                item.icon === opt.id
                                  ? "bg-sky-500/20 border-sky-400/50 text-sky-200"
                                  : "bg-white/[0.03] border-white/8 text-slate-400 hover:text-slate-200"
                              }`}
                            >
                              <DeviceIcon name={opt.id} className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          {PRESET_ACCENTS.slice(0, 6).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => {
                                setAliasDraft({
                                  ...aliasDraft,
                                  [src]: { ...item, color: c },
                                });
                                setAliasesDirty(true);
                              }}
                              className={`w-4 h-4 rounded-full cursor-pointer ${
                                item.color === c
                                  ? "ring-2 ring-white ring-offset-1 ring-offset-slate-950"
                                  : "opacity-70 hover:opacity-100"
                              }`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ==================== LAB & SETTINGS TAB ==================== */}
          {tab === "lab" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-base font-semibold text-slate-100">
                  Settings & DDC/CI Protocol Lab
                </h1>
                <p className="text-xs text-slate-400 mt-0.5">
                  Configure desktop behaviour and inspect raw VCP registers safely (read-only).
                </p>
              </div>

              {/* Behaviour Settings */}
              <div className="rounded-2xl border border-white/8 bg-white/[0.025] divide-y divide-white/8">
                <label className="flex items-center justify-between px-4 py-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Safety Revert Countdown (15s)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Automatically revert layout or input changes if you don&apos;t confirm them.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.enableSafetyCountdown}
                    onChange={(e) =>
                      onSaveSettings({
                        ...config,
                        enableSafetyCountdown: e.target.checked,
                      })
                    }
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between px-4 py-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Close Window to System Tray
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Keep Odyssey Deck running silently in the tray for instant flyout & global hotkeys.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.closeToTray}
                    onChange={(e) =>
                      onSaveSettings({
                        ...config,
                        closeToTray: e.target.checked,
                      })
                    }
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between px-4 py-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Start at Login (Minimized to Tray)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Launch Odyssey Deck automatically when you sign in.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={autostart}
                    onChange={async (e) => {
                      const next = await api.setAutostart(e.target.checked);
                      setAutostart(next);
                    }}
                    className="accent-sky-400 w-4 h-4"
                  />
                </label>
              </div>

              {/* Protocol Lab */}
              <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Read-Only VCP Register Scanner
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Safely reads known codes and undecoded Samsung vendor registers (0xE0–0xFE). Never writes.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {debugEntries && (
                      <button
                        type="button"
                        onClick={() => void handleCopyDebug()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-white/7 hover:bg-white/12 text-slate-200 cursor-pointer"
                      >
                        {copiedDebug ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedDebug ? "Copied" : "Copy"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || scanningVcps}
                      onClick={() => void handleScanVcps()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-400/40 cursor-pointer disabled:opacity-45"
                    >
                      {scanningVcps ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FlaskConical className="w-3.5 h-3.5" />
                      )}
                      <span>{scanningVcps ? "Scanning…" : "Run VCP Scan"}</span>
                    </button>
                  </div>
                </div>

                {debugEntries && (
                  <div className="rounded-xl bg-slate-950/90 border border-white/8 overflow-hidden">
                    <table className="w-full text-left text-[11px] font-mono">
                      <thead className="bg-white/[0.03] text-slate-400 border-b border-white/8">
                        <tr>
                          <th className="px-3 py-2">VCP</th>
                          <th className="px-3 py-2">Register</th>
                          <th className="px-3 py-2">Hex</th>
                          <th className="px-3 py-2">Decoded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5 select-text">
                        {debugEntries.map((row) => (
                          <tr key={row.code} className="hover:bg-white/[0.02]">
                            <td className="px-3 py-1.5 text-sky-300">{row.code}</td>
                            <td className="px-3 py-1.5 text-slate-300 font-sans">
                              {row.label}
                            </td>
                            <td className="px-3 py-1.5 text-slate-100">
                              {row.hex ?? <span className="text-slate-600">—</span>}
                            </td>
                            <td className="px-3 py-1.5 text-slate-400">
                              {row.note ?? ""}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Preset Modal */}
      {editingPreset !== undefined && (
        <PresetModal
          initial={editingPreset}
          aliases={config.inputAliases}
          onClose={() => setEditingPreset(undefined)}
          onSave={(preset) => {
            onSavePreset(preset);
            setEditingPreset(undefined);
          }}
        />
      )}
    </div>
  );
}
