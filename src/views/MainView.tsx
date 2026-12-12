import { useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AlertCircle,
  Contrast,
  Download,
  Edit3,
  Loader2,
  Activity,
  ArrowLeftRight,
  ChevronDown,
  Crosshair,
  Eye,
  Focus,
  Gauge,
  Image as ImageIcon,
  Minus,
  Moon,
  Plus,
  RefreshCw,
  Scaling,
  Settings,
  Sun,
  Thermometer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  isThreeWayLayout,
  AIM_POINTS,
  AIM_POINT_RESET_POSITION,
  AIM_X_RANGE,
  AIM_Y_RANGE,
  RESPONSE_TIMES,
  COLOUR_TONES,
  SCREEN_SIZES,
  PICTURE_MODES,
  presetMatchesStatus,
  type AppConfig,
  type AppSnapshot,
  type InputAlias,
  type Layout,
  type LightingEffect,
  type PaneChannel,
  type Preset,
  type SourceCode,
} from "../types";
import { LevelCapsule } from "../components/LevelCapsule";
import { LayoutSelector } from "../components/LayoutSelector";
import { LayoutThumbnail } from "../components/LayoutThumbnail";
import { LightingCapsule, LightingDrawer } from "../components/LightingCapsule";
import { MonitorCanvas } from "../components/MonitorCanvas";
import { PresetModal } from "../components/PresetModal";
import { SafetyBanner } from "../components/SafetyBanner";
import { SettingsSheet } from "../components/SettingsSheet";
import { useUpdater } from "../updater";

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
  onContrast: (value: number) => Promise<void>;
  onSwapPanes: () => void;
  onPipInset: (change: { size?: number; position?: number }) => void;
  onVolume: (value: number) => Promise<void>;
  onSharpness: (value: number) => Promise<void>;
  onColourGain: (
    channel: "red" | "green" | "blue"
  ) => (value: number) => Promise<void>;
  onMute: (muted: boolean) => void;
  onBlackEqualizer: (value: number) => Promise<void>;
  onEyeSaver: (level: number) => void;
  onAimPoint: (value: number) => void;
  onAimPosition: (x: number, y: number) => void;
  responseTime: number | null;
  onResponseTime: (value: number) => void;
  onScreenSize: (value: number) => void;
  onColourTone: (tone: number) => void;
  onAdaptiveSync: (on: boolean) => void;
  onPictureMode: (mode: number) => void;
  levelsPending: boolean;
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
  onContrast,
  onSwapPanes,
  onPipInset,
  onVolume,
  onSharpness,
  onColourGain,
  onMute,
  onBlackEqualizer,
  onEyeSaver,
  onAimPoint,
  onAimPosition,
  responseTime,
  onResponseTime,
  onScreenSize,
  onColourTone,
  onAdaptiveSync,
  onPictureMode,
  levelsPending,
  onToggleLighting,
  onLightingEffect,
  onLightingColour,
  onUpdateAliases,
  onSaveSettings,
  onKeepSafety,
  onRevertSafety,
  onClearError,
}: MainViewProps) {
  const [lightingExpanded, setLightingExpanded] = useState(false);
  const [pictureExpanded, setPictureExpanded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<Preset | null | undefined>(
    undefined
  );
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const updater = useUpdater(snapshot.config.checkUpdates);
  const update = updater.state;

  const { status, extras, transport, config, lastError, busy } = snapshot;
  const connected = transport.kind !== "DISCONNECTED";
  const appWindow = getCurrentWindow();

  const transportBadge =
    transport.kind === "NV_API"
      ? "NVAPI"
      : transport.kind === "DXVA2"
      ? transport.hardwareId ?? "DXVA2"
      : transport.kind === "DDCUTIL"
      ? "ddcutil"
      : transport.kind === "BETTER_DISPLAY_CLI"
      ? "BetterDisplay"
      : "Offline";

  const openSaveCurrentPreset = () => {
    const layout = status?.layout ?? "PBP2_50_50";
    setEditingPreset({
      id: crypto.randomUUID(),
      name: "",
      layout,
      paneSources: { ...(status?.paneSources ?? {}) },
      audioSource: layout === "OFF" ? null : status?.audioSource ?? null,
      brightness: extras?.brightness ?? null,
      lighting: null,
      hotkey: null,
      accent: "#e6a96c",
    });
  };

  return (
    <div
      style={{
        background: "var(--surface-window)",
        borderColor: "var(--border-window)",
        boxShadow: "var(--specular-top), 0 28px 70px rgba(0, 0, 0, 0.55)",
        color: "var(--text-primary)",
      }}
      className="h-screen w-screen rounded-[16px] border flex flex-col overflow-hidden backdrop-blur-2xl"
    >
      {/* Minimal Studio Header */}
      <header
        data-tauri-drag-region
        style={{ borderColor: "var(--border-subtle)" }}
        className="h-12 shrink-0 px-5 border-b flex items-center justify-between"
      >
        <div data-tauri-drag-region className="flex items-center gap-2.5">
          <span
            data-tauri-drag-region
            className="text-[14px] font-semibold tracking-[-0.01em]"
          >
            Odyssey Deck
          </span>
          <span
            style={{
              background: connected
                ? "var(--status-ok)"
                : "var(--status-err)",
            }}
            className="w-2 h-2 rounded-full"
          />
          <span
            style={{
              background: "var(--surface-control)",
              color: "var(--text-secondary)",
            }}
            className="px-2 py-0.5 rounded-md text-[11px] font-medium"
          >
            {transportBadge}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onRefresh(true)}
            title="Refresh monitor state"
            style={{ color: "var(--text-secondary)" }}
            className="p-2 rounded-lg hover:bg-[var(--surface-control)] transition-colors cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Settings, Inputs & Protocol Lab"
            style={{ color: "var(--text-secondary)" }}
            className="p-2 rounded-lg hover:bg-[var(--surface-control)] transition-colors cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
          <div
            style={{ background: "var(--border-subtle)" }}
            className="w-px h-4 mx-1"
          />
          <button
            type="button"
            onClick={() => void appWindow.minimize()}
            style={{ color: "var(--text-muted)" }}
            className="p-1.5 rounded-lg hover:bg-[var(--surface-control)] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void appWindow.close()}
            title={config.closeToTray ? "Hide to tray" : "Quit"}
            style={{ color: "var(--text-muted)" }}
            className="p-1.5 rounded-lg hover:bg-[var(--surface-control)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Single-Column Calm Studio Body */}
      <main className="flex-1 overflow-y-auto px-7 py-6 space-y-6">
        {/* Progress Indicator */}
        {busy && (
          <div
            style={{
              background: "var(--surface-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            className="rounded-xl border px-3.5 py-2 flex items-center gap-2 text-xs"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>{progressStep || snapshot.busyStep || "Updating monitor…"}</span>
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
          <div
            style={{
              background: "var(--status-err-bg)",
              borderColor: "var(--status-err-border)",
              color: "var(--status-err)",
            }}
            className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2 text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1 select-text">{lastError}</span>
            <button
              type="button"
              onClick={onClearError}
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {(update.phase === "downloading" ||
          (update.phase === "available" && !updateDismissed)) && (
          <div
            style={{
              background: "var(--accent-warm-soft)",
              borderColor: "var(--accent-warm-border)",
              color: "var(--text-primary)",
            }}
            className="rounded-xl border px-3.5 py-2 flex items-center gap-2.5 text-xs"
          >
            {update.phase === "downloading" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="flex-1">
                  Downloading version {update.version}
                  {update.percent !== null ? ` — ${update.percent}%` : "…"}
                </span>
              </>
            ) : (
              <>
                <Download
                  style={{ color: "var(--accent-warm)" }}
                  className="w-3.5 h-3.5 shrink-0"
                />
                <span className="flex-1">
                  Version {update.version} is available.
                </span>
                <button
                  type="button"
                  onClick={updater.install}
                  style={{
                    background: "var(--inv-bg)",
                    color: "var(--inv-text)",
                  }}
                  className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer"
                >
                  Install and restart
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateDismissed(true)}
                  title="Later"
                  className="opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        )}

        {/* 1. Curved 32:9 Odyssey Neo G9 57" Centerpiece */}
        <section className="pt-1">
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

        {/* 2. All 9 Layouts (4 Primary Modes + Inline 2-Way / 3-Way Proportions) */}
        <section>
          <LayoutSelector
            currentLayout={status?.layout ?? null}
            rememberedLayout={status?.rememberedLayout ?? null}
            busy={busy}
            onSelectLayout={onSelectLayout}
          />
          {status && status.layout !== "OFF" && (
            <button
              type="button"
              disabled={busy}
              onClick={onSwapPanes}
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="mt-2.5 w-full h-10 rounded-full border flex items-center justify-center gap-2 text-[13px] font-semibold disabled:opacity-50"
            >
              <ArrowLeftRight className="w-[16px] h-[16px]" />
              <span>
                {status.layout === "PIP"
                  ? "Swap Main and Inset"
                  : isThreeWayLayout(status.layout)
                  ? "Swap Panes 1 and 2"
                  : "Swap Panes"}
              </span>
            </button>
          )}
          {status && status.layout === "PIP" && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="mt-2.5 rounded-2xl border px-4 py-3 flex items-center gap-3 text-[13px] font-semibold"
            >
              <span>Inset</span>
              <div className="flex gap-1.5">
                {["Small", "Large"].map((name, index) => {
                  const active = ((status.pipBits >> 4) & 0x03) === index;
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={busy}
                      onClick={() => onPipInset({ size: index })}
                      style={{
                        background: active
                          ? "var(--inv-bg)"
                          : "var(--surface-control)",
                        color: active
                          ? "var(--inv-text)"
                          : "var(--text-secondary)",
                      }}
                      className="px-3 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
              <div className="ml-auto grid grid-cols-2 gap-1">
                {["Top left", "Top right", "Bottom left", "Bottom right"].map(
                  (name, index) => {
                    const active = ((status.pipBits >> 6) & 0x03) === index;
                    return (
                      <button
                        key={name}
                        type="button"
                        title={name}
                        aria-label={name}
                        aria-pressed={active}
                        disabled={busy}
                        onClick={() => onPipInset({ position: index })}
                        style={{
                          background: active
                            ? "var(--inv-bg)"
                            : "var(--surface-control)",
                        }}
                        className="w-7 h-4 rounded-[4px] cursor-pointer disabled:opacity-45"
                      />
                    );
                  }
                )}
              </div>
            </div>
          )}
        </section>

        {/* 3. Control Center Capsules: Brightness + Core Lighting */}
        <section className="space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <LevelCapsule
              label="Brightness"
                pending={levelsPending}
              icon={<Sun className="w-[17px] h-[17px]" />}
              value={extras?.brightness ?? null}
              max={50}
              disabled={busy}
              onChange={onBrightness}
            />
            <LightingCapsule
              lighting={extras?.lighting ?? null}
              busy={busy}
              expanded={lightingExpanded}
              onExpandToggle={() => setLightingExpanded((v) => !v)}
              onToggle={onToggleLighting}
            />
          </div>

          {(extras?.contrast != null || extras?.volume != null) && (
            <div className="grid grid-cols-2 gap-3">
              <LevelCapsule
                label="Contrast"
                pending={levelsPending}
                icon={<Contrast className="w-[17px] h-[17px]" />}
                value={extras?.contrast ?? null}
                max={50}
                disabled={busy}
                onChange={onContrast}
              />
              <LevelCapsule
                label="Volume"
                icon={<Volume2 className="w-[17px] h-[17px]" />}
                value={extras?.volume ?? null}
                max={100}
                disabled={busy}
                onChange={onVolume}
              />
            </div>
          )}

          {extras && extras.pictureMode == null && status?.layout !== "OFF" && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              className="h-11 rounded-full border flex items-center gap-2.5 px-4 text-[13px] font-medium opacity-70"
            >
              <ImageIcon className="w-[17px] h-[17px]" />
              <span>Picture Mode is locked by the monitor in split and PiP layouts</span>
            </div>
          )}

          {extras?.pictureMode != null && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              className={`border ${
                pictureExpanded ? "rounded-2xl" : "rounded-full"
              }`}
            >
              <button
                type="button"
                aria-expanded={pictureExpanded}
                onClick={() => setPictureExpanded((v) => !v)}
                style={{ color: "var(--text-primary)" }}
                className="w-full h-11 flex items-center gap-2.5 px-4 text-[13px] font-semibold cursor-pointer"
              >
                <ImageIcon className="w-[17px] h-[17px]" />
                <span>{PICTURE_MODES[extras.pictureMode]}</span>
                <span
                  style={{ color: "var(--text-muted)" }}
                  className="font-medium"
                >
                  Picture Mode
                </span>
                <ChevronDown
                  style={{ color: "var(--text-muted)" }}
                  className={`ml-auto w-4 h-4 transition-transform ${
                    pictureExpanded ? "rotate-180" : ""
                  }`}
                />
              </button>
              {pictureExpanded && (
                <div className="px-4 pb-4 pt-1 flex flex-wrap gap-1.5">
                  {PICTURE_MODES.map((name, index) => {
                    const active = extras.pictureMode === index;
                    return (
                      <button
                        key={name}
                        type="button"
                        disabled={busy}
                        onClick={() => onPictureMode(index)}
                        style={{
                          background: active
                            ? "var(--inv-bg)"
                            : "var(--surface-control)",
                          color: active
                            ? "var(--inv-text)"
                            : "var(--text-secondary)",
                        }}
                        className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {(extras?.blackEqualizer != null || extras?.adaptiveSync != null) && (
            <div className="grid grid-cols-2 gap-3">
              <LevelCapsule
                label="Black Equalizer"
                pending={levelsPending}
                icon={<Moon className="w-[17px] h-[17px]" />}
                value={extras?.blackEqualizer ?? null}
                max={10}
                disabled={busy}
                onChange={onBlackEqualizer}
              />
              <button
                type="button"
                disabled={busy || extras?.adaptiveSync == null}
                aria-pressed={extras?.adaptiveSync === true}
                onClick={() => onAdaptiveSync(extras?.adaptiveSync !== true)}
                style={{
                  background: extras?.adaptiveSync
                    ? "var(--accent-warm)"
                    : "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: extras?.adaptiveSync ? "#1a1612" : "var(--text-primary)",
                }}
                className="h-11 rounded-full border flex items-center justify-center gap-2 text-[13px] font-semibold disabled:opacity-50"
              >
                <Activity className="w-[17px] h-[17px]" />
                <span>
                  Adaptive-Sync {extras?.adaptiveSync ? "On" : "Off"}
                </span>
              </button>
            </div>
          )}

          {extras?.eyeSaver != null && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="h-11 rounded-full border flex items-center gap-2.5 px-4 text-[13px] font-semibold"
            >
              <Eye className="w-[17px] h-[17px]" />
              <span>Eye Saver</span>
              <div className="ml-auto flex gap-1.5">
                {["Off", "Low", "High"].map((name, index) => {
                  const active = extras.eyeSaver === index;
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={busy}
                      onClick={() => onEyeSaver(index)}
                      style={{
                        background: active
                          ? "var(--inv-bg)"
                          : "var(--surface-control)",
                        color: active
                          ? "var(--inv-text)"
                          : "var(--text-secondary)",
                      }}
                      className="px-3 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {extras?.colourTone != null && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="h-11 rounded-full border flex items-center gap-2.5 px-4 text-[13px] font-semibold"
            >
              <Thermometer className="w-[17px] h-[17px]" />
              <span>Colour Tone</span>
              <div className="ml-auto flex gap-1.5">
                {COLOUR_TONES.map((name, index) => {
                  const active = extras.colourTone === index;
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={busy}
                      onClick={() => onColourTone(index)}
                      style={{
                        background: active
                          ? "var(--inv-bg)"
                          : "var(--surface-control)",
                        color: active
                          ? "var(--inv-text)"
                          : "var(--text-secondary)",
                      }}
                      className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div
            style={{
              background: "var(--surface-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            className="h-11 rounded-full border flex items-center gap-2.5 px-4 text-[13px] font-semibold"
          >
            <Gauge className="w-[17px] h-[17px]" />
            <span>Response Time</span>
            <div className="ml-auto flex gap-1.5">
              {RESPONSE_TIMES.map((name, index) => {
                const active = responseTime === index;
                return (
                  <button
                    key={name}
                    type="button"
                    disabled={busy || extras?.adaptiveSync === true}
                    title={
                      extras?.adaptiveSync
                        ? "Turn Adaptive-Sync off to change response time"
                        : undefined
                    }
                    onClick={() => onResponseTime(index)}
                    style={{
                      background: active
                        ? "var(--inv-bg)"
                        : "var(--surface-control)",
                      color: active
                        ? "var(--inv-text)"
                        : "var(--text-secondary)",
                    }}
                    className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>

          {extras?.aimPoint != null && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-2xl border px-4 py-3 space-y-2.5 text-[13px] font-semibold"
            >
              <div className="flex items-center gap-2.5">
                <Crosshair className="w-[17px] h-[17px]" />
                <span>Virtual Aim Point</span>
                <button
                  type="button"
                  disabled={busy || extras.aimPoint === 0}
                  onClick={() => onAimPoint(AIM_POINT_RESET_POSITION)}
                  style={{
                    background: "var(--surface-control)",
                    color: "var(--text-secondary)",
                  }}
                  className="ml-auto px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                >
                  Reset Position
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {AIM_POINTS.map((name, index) => {
                  const active = extras.aimPoint === index;
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={busy}
                      onClick={() => onAimPoint(index)}
                      style={{
                        background: active
                          ? "var(--inv-bg)"
                          : "var(--surface-control)",
                        color: active
                          ? "var(--inv-text)"
                          : "var(--text-secondary)",
                      }}
                      className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
              {extras.aimPoint !== 0 && extras.aimPosition && (
                <div
                  role="button"
                  aria-label="Aim point position"
                  onClick={(e) => {
                    if (busy) return;
                    const r = e.currentTarget.getBoundingClientRect();
                    const fx = (e.clientX - r.left) / r.width;
                    const fy = (e.clientY - r.top) / r.height;
                    onAimPosition(
                      Math.round(AIM_X_RANGE[0] + fx * (AIM_X_RANGE[1] - AIM_X_RANGE[0])),
                      Math.round(AIM_Y_RANGE[0] + fy * (AIM_Y_RANGE[1] - AIM_Y_RANGE[0]))
                    );
                  }}
                  style={{
                    background: "var(--surface-control)",
                    aspectRatio: "4 / 1",
                  }}
                  className="relative w-full rounded-lg cursor-crosshair"
                >
                  <span
                    style={{
                      left: `${
                        ((extras.aimPosition.x - AIM_X_RANGE[0]) /
                          (AIM_X_RANGE[1] - AIM_X_RANGE[0])) *
                        100
                      }%`,
                      top: `${
                        ((extras.aimPosition.y - AIM_Y_RANGE[0]) /
                          (AIM_Y_RANGE[1] - AIM_Y_RANGE[0])) *
                        100
                      }%`,
                      background: "var(--accent-warm)",
                    }}
                    className="absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  />
                </div>
              )}
            </div>
          )}

          {extras?.screenSize != null && (
            <div
              style={{
                background: "var(--surface-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              className="rounded-2xl border px-4 py-3 space-y-2.5 text-[13px] font-semibold"
            >
              <div className="flex items-center gap-2.5">
                <Scaling className="w-[17px] h-[17px]" />
                <span>Screen Size</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SCREEN_SIZES.map((name, index) => {
                  const active = extras.screenSize === index;
                  return (
                    <button
                      key={name}
                      type="button"
                      disabled={busy}
                      onClick={() => onScreenSize(index)}
                      style={{
                        background: active
                          ? "var(--inv-bg)"
                          : "var(--surface-control)",
                        color: active
                          ? "var(--inv-text)"
                          : "var(--text-secondary)",
                      }}
                      className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(extras?.sharpness != null || extras?.muted != null) && (
            <div className="grid grid-cols-2 gap-3">
              <LevelCapsule
                label="Sharpness"
                pending={levelsPending}
                icon={<Focus className="w-[17px] h-[17px]" />}
                value={extras?.sharpness ?? null}
                max={20}
                disabled={busy}
                onChange={onSharpness}
              />
              <button
                type="button"
                disabled={busy || extras?.muted == null}
                aria-pressed={extras?.muted === true}
                onClick={() => onMute(extras?.muted !== true)}
                style={{
                  background: extras?.muted
                    ? "var(--accent-warm)"
                    : "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: extras?.muted ? "#1a1612" : "var(--text-primary)",
                }}
                className="h-11 rounded-full border flex items-center justify-center gap-2 text-[13px] font-semibold disabled:opacity-50"
              >
                {extras?.muted ? (
                  <VolumeX className="w-[17px] h-[17px]" />
                ) : (
                  <Volume2 className="w-[17px] h-[17px]" />
                )}
                <span>{extras?.muted ? "Muted" : "Mute"}</span>
              </button>
            </div>
          )}

          {extras?.redGain != null &&
            extras?.greenGain != null &&
            extras?.blueGain != null && (
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["red", "Red gain", "R", extras.redGain],
                    ["green", "Green gain", "G", extras.greenGain],
                    ["blue", "Blue gain", "B", extras.blueGain],
                  ] as const
                ).map(([channel, label, letter, value]) => (
                  <LevelCapsule
                    key={channel}
                    label={label}
                pending={levelsPending}
                    icon={
                      <span className="w-[17px] text-center text-[13px] font-bold">
                        {letter}
                      </span>
                    }
                    value={value}
                    max={100}
                    disabled={busy}
                    onChange={onColourGain(channel)}
                  />
                ))}
              </div>
            )}

          {lightingExpanded && extras?.lighting && (
            <LightingDrawer
              lighting={extras.lighting}
              busy={busy}
              onEffect={onLightingEffect}
              onColour={onLightingColour}
            />
          )}
        </section>

        {/* 4. Calm Horizontal Presets List */}
        <section
          style={{ borderColor: "var(--border-subtle)" }}
          className="pt-5 border-t space-y-2"
        >
          <div className="flex items-center justify-between pb-1">
            <h2
              style={{ color: "var(--text-secondary)" }}
              className="text-xs font-medium tracking-wide uppercase"
            >
              Presets
            </h2>
            <button
              type="button"
              disabled={busy}
              onClick={openSaveCurrentPreset}
              style={{
                background: "var(--surface-control)",
                color: "var(--text-primary)",
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Current</span>
            </button>
          </div>

          {config.presets.length === 0 ? (
            <div
              style={{ color: "var(--text-muted)" }}
              className="py-6 text-center text-xs"
            >
              Save your favourite layout, input routing, brightness, and shortcut as a one-click preset.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {config.presets.map((preset) => {
                const active = presetMatchesStatus(preset, status);
                return (
                  <div
                    key={preset.id}
                    className="group py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onApplyPreset(preset.id)}
                      className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer disabled:opacity-50"
                    >
                      <span
                        style={{
                          color: active
                            ? "var(--text-primary)"
                            : "var(--text-secondary)",
                        }}
                        className="shrink-0"
                      >
                        <LayoutThumbnail
                          layout={preset.layout}
                          active={active}
                          withStand
                          className="w-10 h-6"
                        />
                      </span>
                      <span className="text-[13.5px] font-medium truncate">
                        {preset.name}
                      </span>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingPreset(preset)}
                        title="Edit preset"
                        style={{ color: "var(--text-muted)" }}
                        className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-[var(--surface-control)] transition-opacity cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        title="Delete preset"
                        style={{ color: "var(--text-muted)" }}
                        className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-[var(--surface-control)] transition-opacity cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {active ? (
                        <span
                          style={{
                            color: "var(--accent-warm)",
                            borderColor: "var(--accent-warm-border)",
                            background: "var(--accent-warm-soft)",
                          }}
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-medium border"
                        >
                          Active
                        </span>
                      ) : preset.hotkey ? (
                        <span
                          style={{
                            color: "var(--text-secondary)",
                            borderColor: "var(--border-subtle)",
                            background: "var(--surface-elevated)",
                          }}
                          className="px-2 py-0.5 rounded-md text-[11px] border font-mono"
                        >
                          {preset.hotkey}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onApplyPreset(preset.id)}
                          style={{
                            background: "var(--surface-control)",
                            color: "var(--text-primary)",
                          }}
                          className="px-3 py-1 rounded-full text-xs font-medium hover:opacity-90 cursor-pointer disabled:opacity-45"
                        >
                          Apply
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Modals */}
      {settingsOpen && (
        <SettingsSheet
          config={config}
          transport={transport}
          busy={busy}
          updater={updater}
          onClose={() => setSettingsOpen(false)}
          onSaveSettings={onSaveSettings}
          onUpdateAliases={onUpdateAliases}
        />
      )}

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
