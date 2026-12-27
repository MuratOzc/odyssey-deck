import { useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  AlertCircle,
  ArrowLeftRight,
  Bookmark,
  Download,
  Edit3,
  Gamepad2,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  isThreeWayLayout,
  presetMatchesStatus,
  type AppConfig,
  type AppSnapshot,
  type InputAlias,
  type Layout,
  type PaneChannel,
  type Preset,
  type PresetSettings,
  type SourceCode,
} from "../types";
import { LayoutSelector } from "../components/LayoutSelector";
import { LayoutThumbnail } from "../components/LayoutThumbnail";
import { MonitorCanvas } from "../components/MonitorCanvas";
import { PresetModal } from "../components/PresetModal";
import { SafetyBanner } from "../components/SafetyBanner";
import { SettingsSheet } from "../components/SettingsSheet";
import {
  GameTab,
  PictureTab,
  SoundLightingTab,
  type ControlHandlers,
} from "./ControlTabs";
import { useUpdater } from "../updater";

type TabId = "presets" | "picture" | "game" | "sound";

const TABS: { id: TabId; label: string; Icon: LucideIcon }[] = [
  { id: "presets", label: "Presets", Icon: Bookmark },
  { id: "picture", label: "Picture", Icon: ImageIcon },
  { id: "game", label: "Game", Icon: Gamepad2 },
  { id: "sound", label: "Sound & Lighting", Icon: Lightbulb },
];

const TAB_STORAGE_KEY = "odyssey-deck.tab";

interface MainViewProps extends ControlHandlers {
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
  onSwapPanes: () => void;
  onPipInset: (change: { size?: number; position?: number }) => void;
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
  onSwapPanes,
  onPipInset,
  onUpdateAliases,
  onSaveSettings,
  onKeepSafety,
  onRevertSafety,
  onClearError,
  ...controls
}: MainViewProps) {
  const [tab, setTab] = useState<TabId>(() => {
    const saved = localStorage.getItem(TAB_STORAGE_KEY);
    return TABS.some((t) => t.id === saved) ? (saved as TabId) : "picture";
  });
  const selectTab = (id: TabId) => {
    setTab(id);
    localStorage.setItem(TAB_STORAGE_KEY, id);
  };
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

  const currentSettings: PresetSettings = {
    pictureMode: extras?.pictureMode ?? null,
    contrast: extras?.contrast ?? null,
    sharpness: extras?.sharpness ?? null,
    colourTone: extras?.colourTone ?? null,
    eyeSaver: extras?.eyeSaver ?? null,
    blackEqualizer: extras?.blackEqualizer ?? null,
    redGain: extras?.redGain ?? null,
    greenGain: extras?.greenGain ?? null,
    blueGain: extras?.blueGain ?? null,
    screenSize: extras?.screenSize ?? null,
    adaptiveSync: extras?.adaptiveSync ?? null,
    responseTime: controls.responseTime,
    aimPoint: extras?.aimPoint ?? null,
    volume: extras?.volume ?? null,
    muted: extras?.muted ?? null,
  };

  const openSaveCurrentPreset = () => {
    const layout = status?.layout ?? "PBP2_50_50";
    const lit = extras?.lighting;
    setEditingPreset({
      id: crypto.randomUUID(),
      name: "",
      layout,
      paneSources: { ...(status?.paneSources ?? {}) },
      audioSource: layout === "OFF" ? null : status?.audioSource ?? null,
      brightness: extras?.brightness ?? null,
      lighting:
        lit?.source === "MANUAL"
          ? { on: true, effect: lit.effect, colour: lit.colour }
          : lit?.source === "OFF"
          ? { on: false, effect: null, colour: null }
          : null,
      settings: currentSettings,
      hotkey: null,
      askToKeep: true,
      accent: "#e6a96c",
    });
  };

  return (
    <div
      style={{
        background: "var(--surface-window)",
        borderColor: "var(--border-window)",
        borderWidth: "var(--window-border)",
        boxShadow: "var(--specular-top), 0 28px 70px rgba(0, 0, 0, 0.55)",
        color: "var(--text-primary)",
      }}
      className="h-screen w-screen rounded-[var(--window-radius)] border-solid flex flex-col overflow-hidden backdrop-blur-2xl"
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

        <section className="space-y-4">
          <div
            role="tablist"
            style={{ background: "var(--surface-control)" }}
            className="w-fit mx-auto p-1 rounded-full flex gap-0.5"
          >
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectTab(id)}
                  style={{
                    background: active ? "var(--surface-window)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-secondary)",
                    boxShadow: active ? "var(--specular-top)" : undefined,
                  }}
                  className="h-7 px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer hover:text-[var(--text-primary)]"
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
          </div>

          {tab === "picture" && (
            <PictureTab extras={extras} status={status} busy={busy} {...controls} />
          )}
          {tab === "game" && (
            <GameTab extras={extras} status={status} busy={busy} {...controls} />
          )}
          {tab === "sound" && (
            <SoundLightingTab
              extras={extras}
              status={status}
              busy={busy}
              {...controls}
            />
          )}
        </section>

        {tab === "presets" && (
        <section className="space-y-2">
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
        )}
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
          current={currentSettings}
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
