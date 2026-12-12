import { ChevronDown, Lock } from "lucide-react";
import {
  LIGHTING_EFFECTS,
  PALETTE_COLUMNS,
  PALETTE_ROWS,
  paletteSwatchColor,
  type LightingEffect,
  type LightingStatus,
} from "../types";

interface LightingCapsuleProps {
  lighting: LightingStatus | null;
  busy: boolean;
  compact?: boolean;
  expanded?: boolean;
  onExpandToggle?: () => void;
  onToggle: (on: boolean) => void;
}

export function LightingCapsule({
  lighting,
  busy,
  compact = false,
  expanded = false,
  onExpandToggle,
  onToggle,
}: LightingCapsuleProps) {
  const isCoreSync = lighting?.source === "CORE_SYNC";
  const isOn = lighting !== null && lighting.source !== "OFF";
  const activeEffectMeta = LIGHTING_EFFECTS.find((e) => e.id === lighting?.effect);

  const orbColor = (() => {
    if (!lighting || !isOn) return "transparent";
    if (
      isCoreSync ||
      lighting.effect === "RAINBOW" ||
      lighting.effect === "AURORA" ||
      lighting.effect === "AURORA_ROTATION"
    ) {
      return "conic-gradient(from 40deg, #f59e0b, #ec4899, #8b5cf6, #38bdf8, #34d399, #f59e0b)";
    }
    return lighting.colour !== null
      ? paletteSwatchColor(lighting.colour)
      : "#f59e0b";
  })();

  const label = !lighting
    ? "Lighting N/A"
    : isCoreSync
    ? "CoreSync"
    : !isOn
    ? "Off"
    : activeEffectMeta?.label ?? "Core Lighting";

  return (
    <div
      style={{
        background: "var(--capsule-track)",
        borderColor: "var(--border-subtle)",
        height: compact ? 38 : 44,
      }}
      className="w-full rounded-full border flex items-center justify-between px-3.5 gap-2"
    >
      {/* Left: Glowing colour orb + effect name (clickable in main to expand palette) */}
      <button
        type="button"
        disabled={!lighting || !onExpandToggle}
        onClick={onExpandToggle}
        className={`flex items-center gap-2.5 min-w-0 flex-1 text-left ${
          lighting && onExpandToggle ? "cursor-pointer" : "cursor-default"
        }`}
      >
        <span
          className="w-[18px] h-[18px] rounded-full shrink-0 transition-all"
          style={{
            background: orbColor,
            border: isOn ? "none" : "1.5px solid var(--text-muted)",
            boxShadow:
              isOn && !orbColor.startsWith("conic")
                ? `0 0 10px ${orbColor}`
                : undefined,
          }}
        />
        <span
          style={{
            color: lighting ? "var(--text-primary)" : "var(--text-muted)",
          }}
          className="text-[13px] font-medium truncate shrink-0"
        >
          {compact ? label : "Core Lighting"}
        </span>
        {!compact && (
          <span
            style={{ color: "var(--text-muted)" }}
            className="text-xs font-medium truncate"
          >
            {label}
          </span>
        )}
        {!compact && lighting && onExpandToggle && (
          <ChevronDown
            style={{ color: "var(--text-muted)" }}
            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
              expanded ? "rotate-180" : ""
            }`}
          />
        )}
      </button>

      {/* Right: macOS-style switch */}
      {lighting && (
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          disabled={busy || isCoreSync}
          onClick={(e) => {
            e.stopPropagation();
            onToggle(!isOn);
          }}
          title={isCoreSync ? "Managed by CoreSync in monitor OSD" : "Toggle Core Lighting"}
          style={{
            background: isOn
              ? "var(--accent-warm)"
              : "var(--surface-control-hover)",
          }}
          className="relative w-10 h-6 rounded-full transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-45"
        >
          <span
            className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-150 ${
              isOn ? "left-[18px]" : "left-0.5"
            }`}
          />
        </button>
      )}
    </div>
  );
}

/** Inline expandable Core Lighting studio panel shown right beneath the capsules when opened. */
export function LightingDrawer({
  lighting,
  busy,
  onEffect,
  onColour,
}: {
  lighting: LightingStatus;
  busy: boolean;
  onEffect: (effect: LightingEffect) => void;
  onColour: (colour: number) => void;
}) {
  const isCoreSync = lighting.source === "CORE_SYNC";
  const activeEffectMeta = LIGHTING_EFFECTS.find((e) => e.id === lighting.effect);
  const showPalette = lighting.source === "MANUAL" && activeEffectMeta?.hasColour;

  if (isCoreSync) {
    return (
      <div
        style={{
          background: "var(--surface-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        className="rounded-2xl border px-4 py-3 flex items-center gap-2.5 text-xs"
      >
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>
          CoreSync is enabled on the monitor. Turn CoreSync off in the G95NC OSD to pick manual effects or colours here.
        </span>
      </div>
    );
  }

  if (lighting.source !== "MANUAL") {
    return (
      <div
        style={{
          background: "var(--surface-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-muted)",
        }}
        className="rounded-2xl border px-4 py-3 text-xs"
      >
        Toggle Core Lighting on above to choose effects and OSD palette colours.
      </div>
    );
  }

  return (
    <div
      style={{
        background: "var(--surface-elevated)",
        borderColor: "var(--border-subtle)",
      }}
      className="rounded-2xl border p-4 space-y-3.5"
    >
      {/* Effects */}
      <div className="flex flex-wrap gap-1.5">
        {LIGHTING_EFFECTS.map((eff) => {
          const active = lighting.effect === eff.id;
          return (
            <button
              key={eff.id}
              type="button"
              disabled={busy}
              onClick={() => onEffect(eff.id)}
              style={{
                background: active ? "var(--inv-bg)" : "var(--surface-control)",
                color: active ? "var(--inv-text)" : "var(--text-secondary)",
              }}
              className="px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-45"
            >
              {eff.label}
            </button>
          );
        })}
      </div>

      {/* 13x4 OSD Swatch Matrix */}
      {showPalette && (
        <div className="space-y-1.5">
          {Array.from({ length: PALETTE_ROWS }).map((_, row) => (
            <div
              key={row}
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${PALETTE_COLUMNS}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: PALETTE_COLUMNS }).map((_, col) => {
                const idx = row * PALETTE_COLUMNS + col;
                const selected = lighting.colour === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={busy}
                    onClick={() => onColour(idx)}
                    title={`Colour #${idx}`}
                    style={{ backgroundColor: paletteSwatchColor(idx) }}
                    className={`aspect-square rounded-full border border-[var(--border-strong)] transition-transform cursor-pointer disabled:opacity-45 ${
                      selected
                        ? "scale-115 ring-2 ring-white ring-offset-2 ring-offset-[var(--surface-elevated)]"
                        : "hover:scale-110"
                    }`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
