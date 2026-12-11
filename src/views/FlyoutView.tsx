import {
  AlertCircle,
  ArrowUpRight,
  Loader2,
  Power,
  RefreshCw,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  LAYOUT_META,
  paletteSwatchColor,
  presetMatchesStatus,
  type AppSnapshot,
  type Layout,
  type PaneChannel,
  type SourceCode,
} from "../types";
import { BrightnessControl } from "../components/BrightnessControl";
import { LayoutThumbnail } from "../components/LayoutThumbnail";
import { MonitorCanvas } from "../components/MonitorCanvas";
import { SafetyBanner } from "../components/SafetyBanner";

const QUICK_LAYOUTS: Layout[] = [
  "OFF",
  "PBP2_50_50",
  "PBP2_LARGE_LEFT",
  "PBP3_EQUAL",
  "PIP",
];

interface FlyoutViewProps {
  snapshot: AppSnapshot;
  progressStep: string | null;
  safetySeconds: number | null;
  onRefresh: () => void;
  onOpenMain: () => void;
  onSelectLayout: (layout: Layout) => void;
  onSelectPaneSource: (channel: PaneChannel, source: SourceCode) => void;
  onSelectMainSource: (source: SourceCode) => void;
  onSelectAudio: (audioIndex: number) => void;
  onApplyPreset: (id: string) => void;
  onBrightness: (value: number) => Promise<void>;
  onToggleLighting: (on: boolean) => void;
  onKeepSafety: () => void;
  onRevertSafety: () => void;
  onClearError: () => void;
}

export function FlyoutView({
  snapshot,
  progressStep,
  safetySeconds,
  onRefresh,
  onOpenMain,
  onSelectLayout,
  onSelectPaneSource,
  onSelectMainSource,
  onSelectAudio,
  onApplyPreset,
  onBrightness,
  onToggleLighting,
  onKeepSafety,
  onRevertSafety,
  onClearError,
}: FlyoutViewProps) {
  const { status, extras, transport, config, lastError, busy } = snapshot;
  const connected = transport.kind !== "DISCONNECTED";
  const lighting = extras?.lighting ?? null;
  const lightingOn = lighting && lighting.source !== "OFF";
  const isCoreSync = lighting?.source === "CORE_SYNC";

  const transportShort =
    transport.kind === "NV_API"
      ? "NVAPI"
      : transport.kind === "DXVA2"
      ? "DXVA2"
      : transport.kind === "DDCUTIL"
      ? "ddcutil"
      : transport.kind === "BETTER_DISPLAY_CLI"
      ? "BetterDisplay"
      : "Offline";

  return (
    <div className="h-screen w-screen p-1.5 bg-transparent">
      <div className="h-full w-full rounded-2xl border border-white/12 bg-[#0b0f17]/95 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden text-slate-100">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/8 bg-white/[0.02]">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-400 to-indigo-500 flex items-center justify-center shadow-sm">
              <div className="w-3.5 h-1.5 rounded-[2px] bg-slate-950/90 flex gap-[1.5px] p-[1px]">
                <div className="flex-1 bg-sky-300 rounded-[1px]" />
                <div className="flex-1 bg-indigo-300 rounded-[1px]" />
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold tracking-tight leading-none">
                Odyssey Deck
              </div>
              <div className="flex items-center gap-1 mt-0.5 text-[10px] text-slate-400">
                {connected ? (
                  <Wifi className="w-2.5 h-2.5 text-emerald-400" />
                ) : (
                  <WifiOff className="w-2.5 h-2.5 text-rose-400" />
                )}
                <span>{transportShort}</span>
                {transport.hardwareId && (
                  <span className="font-mono text-slate-500">
                    · {transport.hardwareId}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={busy}
              onClick={onRefresh}
              title="Refresh monitor status"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/8 transition-colors cursor-pointer disabled:opacity-40"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${busy ? "animate-spin text-sky-400" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={onOpenMain}
              title="Expand to full Odyssey Deck"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-white/7 hover:bg-white/12 text-slate-200 border border-white/8 transition-colors cursor-pointer"
            >
              <span>Full Deck</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Scrollable Flyout Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
          {/* Busy / Progress Pill */}
          {busy && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-sky-400" />
              <span className="truncate">
                {progressStep || snapshot.busyStep || "Working…"}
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
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              <span className="flex-1 select-text">{lastError}</span>
              <button
                type="button"
                onClick={onClearError}
                className="text-rose-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Interactive 32:9 Monitor Preview */}
          <MonitorCanvas
            status={status}
            lighting={lighting}
            aliases={config.inputAliases}
            busy={busy}
            compact
            onSelectPaneSource={onSelectPaneSource}
            onSelectMainSource={onSelectMainSource}
            onSelectAudio={onSelectAudio}
          />

          {/* Quick Presets */}
          {config.presets.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">
                <span>Presets</span>
                <span>{config.presets.length} saved</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {config.presets.slice(0, 6).map((preset) => {
                  const active = presetMatchesStatus(preset, status);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onApplyPreset(preset.id)}
                      className={`group rounded-xl p-2 border text-left transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? "bg-sky-500/15 border-sky-400/55 shadow-[0_0_20px_-8px_rgba(56,189,248,0.8)]"
                          : "bg-white/[0.025] border-white/8 hover:bg-white/[0.06] hover:border-white/16"
                      }`}
                    >
                      <LayoutThumbnail
                        layout={preset.layout}
                        active={active}
                        accent={preset.accent}
                        className="w-full h-5"
                      />
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <span className="text-xs font-medium text-slate-100 truncate">
                          {preset.name}
                        </span>
                        {preset.hotkey && (
                          <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-white/8 text-slate-400 shrink-0">
                            {preset.hotkey}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Layouts */}
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-0.5">
              Quick Layouts
            </div>
            <div className="grid grid-cols-5 gap-1">
              {QUICK_LAYOUTS.map((l) => {
                const active = status?.layout === l;
                return (
                  <button
                    key={l}
                    type="button"
                    disabled={busy}
                    onClick={() => onSelectLayout(l)}
                    title={LAYOUT_META[l].label}
                    className={`rounded-xl p-1.5 border flex flex-col items-center gap-1 transition-all cursor-pointer disabled:opacity-45 ${
                      active
                        ? "bg-sky-500/20 border-sky-400/60 text-sky-200"
                        : "bg-white/[0.025] border-white/8 text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]"
                    }`}
                  >
                    <LayoutThumbnail
                      layout={l}
                      active={active}
                      className="w-full h-4"
                    />
                    <span className="text-[9px] font-medium truncate max-w-full">
                      {LAYOUT_META[l].shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Brightness */}
          <BrightnessControl
            brightness={extras?.brightness ?? null}
            disabled={busy}
            compact
            onChange={onBrightness}
          />

          {/* Core Lighting Quick Bar */}
          {lighting && (
            <div className="flex items-center justify-between rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="text-xs font-medium text-slate-200 truncate">
                  Core Lighting
                </span>
                {lightingOn && lighting.colour !== null && (
                  <span
                    className="w-3 h-3 rounded-full ring-1 ring-white/30 shrink-0"
                    style={{
                      backgroundColor: paletteSwatchColor(lighting.colour),
                    }}
                  />
                )}
              </div>
              <button
                type="button"
                disabled={busy || isCoreSync}
                onClick={() => onToggleLighting(!lightingOn)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 ${
                  lightingOn
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/40"
                    : "bg-white/6 text-slate-400 border border-white/10"
                }`}
              >
                <Power className="w-3 h-3" />
                <span>{isCoreSync ? "CoreSync" : lightingOn ? "On" : "Off"}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
