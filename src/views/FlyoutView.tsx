import {
  ArrowUpRight,
  Check,
  Contrast,
  Loader2,
  RefreshCw,
  Sun,
} from "lucide-react";
import {
  presetMatchesStatus,
  type AppSnapshot,
  type Layout,
  type PaneChannel,
  type SourceCode,
} from "../types";
import { LevelCapsule } from "../components/LevelCapsule";
import { LayoutThumbnail } from "../components/LayoutThumbnail";
import { LightingCapsule } from "../components/LightingCapsule";
import { MonitorCanvas } from "../components/MonitorCanvas";
import { SafetyBanner } from "../components/SafetyBanner";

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
  onContrast: (value: number) => Promise<void>;
  onToggleLighting: (on: boolean) => void;
  onKeepSafety: () => void;
  onRevertSafety: () => void;
  onClearError: () => void;
}

const FALLBACK_QUICK_LAYOUTS: { id: Layout; label: string }[] = [
  { id: "OFF", label: "Single Display" },
  { id: "PBP2_50_50", label: "50 / 50 Split" },
  { id: "PBP2_LARGE_LEFT", label: "21:9 + 11:9" },
];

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
  onContrast,
  onToggleLighting,
  onKeepSafety,
  onRevertSafety,
}: FlyoutViewProps) {
  const { status, extras, config, busy } = snapshot;

  return (
    <div
      style={{ padding: "var(--flyout-inset)" }}
      className="h-screen w-screen bg-transparent"
    >
      <div
        style={{
          background: "var(--surface-flyout)",
          borderColor: "var(--border-window)",
          borderWidth: "var(--window-border)",
          boxShadow: "var(--specular-top), 0 22px 54px rgba(0, 0, 0, 0.65)",
          color: "var(--text-primary)",
        }}
        className="h-full w-full rounded-[var(--window-radius)] border-solid flex flex-col overflow-hidden backdrop-blur-2xl"
      >
        {/* Clean Centered Header */}
        <div
          style={{ borderColor: "var(--border-subtle)" }}
          className="px-4 py-3 border-b flex items-center justify-between"
        >
          <button
            type="button"
            disabled={busy}
            onClick={onRefresh}
            title="Refresh"
            style={{ color: "var(--text-muted)" }}
            className="p-1 rounded-lg hover:bg-[var(--surface-control)] cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} />
          </button>
          <span className="text-[13px] font-semibold tracking-[-0.01em]">
            Odyssey Deck
          </span>
          <button
            type="button"
            onClick={onOpenMain}
            title="Open Full Deck"
            style={{ color: "var(--text-muted)" }}
            className="p-1 rounded-lg hover:bg-[var(--surface-control)] cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 flex flex-col gap-3.5">
          {busy && (
            <div
              style={{
                background: "var(--surface-elevated)",
                color: "var(--text-secondary)",
              }}
              className="rounded-xl px-3 py-1.5 flex items-center gap-2 text-[11px]"
            >
              <Loader2 className="w-3 h-3 animate-spin shrink-0" />
              <span className="truncate">
                {progressStep || snapshot.busyStep || "Updating…"}
              </span>
            </div>
          )}

          {safetySeconds !== null && (
            <SafetyBanner
              secondsLeft={safetySeconds}
              onKeep={onKeepSafety}
              onRevert={onRevertSafety}
            />
          )}

          {/* Compact Curved 32:9 Monitor */}
          <MonitorCanvas
            status={status}
            lighting={extras?.lighting ?? null}
            aliases={config.inputAliases}
            busy={busy}
            compact
            onSelectPaneSource={onSelectPaneSource}
            onSelectMainSource={onSelectMainSource}
            onSelectAudio={onSelectAudio}
          />

          {/* Preset List (or Quick Layouts if no presets saved yet) */}
          <div
            style={{ borderColor: "var(--border-subtle)" }}
            className="pt-2.5 border-t space-y-1"
          >
            {config.presets.length > 0
              ? config.presets.slice(0, 4).map((preset) => {
                  const active = presetMatchesStatus(preset, status);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onApplyPreset(preset.id)}
                      style={{
                        background: active
                          ? "var(--surface-control)"
                          : "transparent",
                        color: "var(--text-primary)",
                      }}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--surface-control)] transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span style={{ color: "var(--text-secondary)" }}>
                          <LayoutThumbnail
                            layout={preset.layout}
                            active={active}
                            withStand
                            className="w-7 h-4"
                          />
                        </span>
                        <span className="text-xs font-medium truncate">
                          {preset.name}
                        </span>
                      </div>
                      {active && (
                        <Check
                          style={{ color: "var(--accent-warm)" }}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      )}
                    </button>
                  );
                })
              : FALLBACK_QUICK_LAYOUTS.map((item) => {
                  const active = status?.layout === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={busy}
                      onClick={() => onSelectLayout(item.id)}
                      style={{
                        background: active
                          ? "var(--surface-control)"
                          : "transparent",
                        color: "var(--text-primary)",
                      }}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--surface-control)] transition-colors cursor-pointer disabled:opacity-45"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span style={{ color: "var(--text-secondary)" }}>
                          <LayoutThumbnail
                            layout={item.id}
                            active={active}
                            withStand
                            className="w-7 h-4"
                          />
                        </span>
                        <span className="text-xs font-medium truncate">
                          {item.label}
                        </span>
                      </div>
                      {active && (
                        <Check
                          style={{ color: "var(--accent-warm)" }}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      )}
                    </button>
                  );
                })}
          </div>

          {/* Control Center Capsules */}
          <div className="mt-auto space-y-2.5 pt-1">
            <LevelCapsule
              label="Brightness"
              name="Brightness"
              icon={<Sun className="w-4 h-4" />}
              value={extras?.brightness ?? null}
              max={50}
              disabled={busy}
              compact
              onChange={onBrightness}
            />
            <LevelCapsule
              label="Contrast"
              name="Contrast"
              icon={<Contrast className="w-4 h-4" />}
              value={extras?.contrast ?? null}
              max={50}
              disabled={busy}
              compact
              onChange={onContrast}
            />
            <LightingCapsule
              lighting={extras?.lighting ?? null}
              busy={busy}
              compact
              onToggle={onToggleLighting}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
