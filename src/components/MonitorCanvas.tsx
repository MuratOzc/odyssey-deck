import { useState } from "react";
import { Check, Volume2, VolumeX } from "lucide-react";
import {
  ALL_SOURCES,
  LAYOUT_META,
  SOURCE_PORT_LABEL,
  isThreeWayLayout,
  paletteSwatchColor,
  type InputAlias,
  type Layout,
  type LightingStatus,
  type MonitorStatus,
  type PaneChannel,
  type SourceCode,
} from "../types";
import { PortGlyph } from "./PortGlyph";

interface MonitorCanvasProps {
  status: MonitorStatus | null;
  lighting: LightingStatus | null;
  aliases: Record<SourceCode, InputAlias>;
  busy: boolean;
  compact?: boolean;
  onSelectPaneSource: (channel: PaneChannel, source: SourceCode) => void;
  onSelectMainSource: (source: SourceCode) => void;
  onSelectAudio: (audioIndex: number) => void;
}

/**
 * Curved 32:9 Samsung Odyssey Neo G9 57" hardware centerpiece with subtle real
 * Core Lighting rear aura, interactive click-to-switch panes, and inline audio badge.
 */
export function MonitorCanvas({
  status,
  lighting,
  aliases,
  busy,
  compact = false,
  onSelectPaneSource,
  onSelectMainSource,
  onSelectAudio,
}: MonitorCanvasProps) {
  const [openPane, setOpenPane] = useState<PaneChannel | null>(null);

  const layout: Layout = status?.layout ?? "OFF";
  const meta = LAYOUT_META[layout];
  const isPip = layout === "PIP";
  const pipBits = status?.pipBits ?? 0;
  const isOff = layout === "OFF";
  const threeWay = isThreeWayLayout(layout);

  // Subtle realistic rear Core Lighting halo behind the curved chassis.
  const aura = (() => {
    if (!lighting || lighting.source === "OFF") {
      return null;
    }
    if (
      lighting.source === "CORE_SYNC" ||
      lighting.effect === "RAINBOW" ||
      lighting.effect === "AURORA" ||
      lighting.effect === "AURORA_ROTATION"
    ) {
      return {
        background:
          "radial-gradient(ellipse at 25% 50%, rgba(235, 165, 100, 0.42), transparent 60%), radial-gradient(ellipse at 75% 50%, rgba(160, 145, 235, 0.36), transparent 60%)",
        className: "aura-aurora",
      };
    }
    const swatch =
      lighting.colour !== null
        ? paletteSwatchColor(lighting.colour)
        : "hsl(28, 90%, 56%)";
    return {
      background: `radial-gradient(ellipse at 50% 52%, ${swatch}, transparent 72%)`,
      className: lighting.effect === "BREATHING" ? "aura-breathe" : "",
    };
  })();

  const handleSourcePick = (channel: PaneChannel, src: SourceCode) => {
    setOpenPane(null);
    if (isOff) {
      onSelectMainSource(src);
    } else {
      onSelectPaneSource(channel, src);
    }
  };

  const renderPane = (
    pane: { channel: PaneChannel; label: string; audioIndex: number },
    isSubPip = false
  ) => {
    const src = status?.paneSources[pane.channel];
    const alias = src ? aliases[src] : null;
    const isAudioActive = !isOff && status?.audioSource === pane.audioIndex;
    const unreported = threeWay && pane.channel !== "PANE3" && !src;
    const isMenuOpen = openPane === pane.channel;

    const primaryLabel = alias
      ? alias.name
      : unreported
      ? "Not reported"
      : status
      ? "Unassigned"
      : "Offline";

    const secondaryLabel = src
      ? SOURCE_PORT_LABEL[src]
      : unreported
      ? "Click to set"
      : "";

    return (
      <div
        role="button"
        tabIndex={busy || !status ? -1 : 0}
        onClick={(e) => {
          e.stopPropagation();
          if (busy || !status) return;
          setOpenPane(isMenuOpen ? null : pane.channel);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (!busy && status) setOpenPane(isMenuOpen ? null : pane.channel);
          } else if (e.key === "Escape") {
            setOpenPane(null);
          }
        }}
        style={{
          background: isMenuOpen
            ? "var(--surface-pane-hover)"
            : "var(--surface-pane)",
          borderColor: isMenuOpen
            ? "var(--border-strong)"
            : "var(--border-subtle)",
        }}
        className={`relative h-full w-full rounded-[7px] border transition-colors duration-150 flex flex-col items-center justify-center text-center cursor-pointer group ${
          compact ? "px-2 py-1.5" : "px-3 py-2"
        } ${busy || !status ? "opacity-65 cursor-default" : ""}`}
      >
        {/* Subtle pane corner tag when 3-way or PiP */}
        {(isSubPip || threeWay) && !compact && (
          <span
            style={{ color: "var(--text-muted)" }}
            className="absolute top-1.5 left-2 text-[9px] font-medium tracking-wide uppercase"
          >
            {isSubPip ? "PiP" : pane.label}
          </span>
        )}

        {/* Main centered label: "Gaming PC · DisplayPort" + inline audio toggle */}
        <div
          className={`flex items-center justify-center gap-1.5 max-w-full ${
            threeWay || compact ? "flex-col gap-0.5" : "flex-row"
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 max-w-full">
            {src && !compact && (
              <span style={{ color: "var(--text-secondary)" }} className="shrink-0">
                <PortGlyph source={src} className="w-3.5 h-3.5" />
              </span>
            )}
            <span
              style={{ color: "var(--text-primary)" }}
              className={`font-medium truncate leading-tight ${
                compact ? "text-[10.5px]" : threeWay ? "text-xs" : "text-[13px]"
              }`}
            >
              {primaryLabel}
            </span>
            {!compact && !threeWay && secondaryLabel && (
              <span
                style={{ color: "var(--text-secondary)" }}
                className="text-[12px] shrink-0"
              >
                · {secondaryLabel}
              </span>
            )}
          </div>

          {!compact && threeWay && secondaryLabel && (
            <span
              style={{ color: "var(--text-muted)" }}
              className="text-[10px] truncate"
            >
              {secondaryLabel}
            </span>
          )}

          {compact && secondaryLabel && (
            <span
              style={{ color: "var(--text-muted)" }}
              className="text-[9px] truncate"
            >
              {secondaryLabel}
            </span>
          )}

          {/* Inline Speaker Badge */}
          {!isOff && status && (
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAudio(pane.audioIndex);
              }}
              title={
                isAudioActive
                  ? "Audio playing from this pane"
                  : `Switch audio to ${pane.label}`
              }
              style={{
                background: isAudioActive
                  ? "var(--surface-control-hover)"
                  : "transparent",
                color: isAudioActive
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
              }}
              className={`rounded-md transition-opacity cursor-pointer disabled:opacity-40 ${
                compact
                  ? "absolute top-1 right-1 p-0.5"
                  : threeWay
                  ? "absolute top-1.5 right-1.5 p-1"
                  : "p-1 shrink-0"
              } ${
                isAudioActive
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-80 hover:!opacity-100"
              }`}
            >
              {isAudioActive ? (
                <Volume2 className={compact ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} />
              ) : (
                <VolumeX className={compact ? "w-2.5 h-2.5" : "w-3.5 h-3.5"} />
              )}
            </button>
          )}
        </div>

        {/* Frosted Source Picker Popover */}
        {isMenuOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "var(--surface-popover)",
              borderColor: "var(--border-strong)",
              boxShadow: "0 16px 40px rgba(0, 0, 0, 0.5)",
            }}
            className="absolute left-1/2 -translate-x-1/2 top-full mt-2 z-40 w-48 rounded-xl border p-1.5 text-left backdrop-blur-xl"
          >
            <div
              style={{ color: "var(--text-muted)" }}
              className="px-2 py-1 text-[10px] font-medium uppercase tracking-wider"
            >
              {isOff ? "Main Input" : `${pane.label} Input`}
            </div>
            {ALL_SOURCES.map((sourceCode) => {
              const a = aliases[sourceCode];
              const selected = src === sourceCode;
              return (
                <button
                  key={sourceCode}
                  type="button"
                  onClick={() => handleSourcePick(pane.channel, sourceCode)}
                  style={{
                    background: selected
                      ? "var(--surface-control-hover)"
                      : "transparent",
                    color: "var(--text-primary)",
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs hover:opacity-90 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span style={{ color: "var(--text-secondary)" }}>
                      <PortGlyph source={sourceCode} className="w-3.5 h-3.5" />
                    </span>
                    <span className="truncate font-medium">{a.name}</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      style={{ color: "var(--text-muted)" }}
                      className="text-[10px]"
                    >
                      {SOURCE_PORT_LABEL[sourceCode]}
                    </span>
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="relative flex flex-col items-center w-full"
      onClick={() => openPane && setOpenPane(null)}
    >
      {/* Subtle Realistic Rear Core Lighting Aura */}
      {aura && (
        <div
          className={`pointer-events-none absolute inset-x-4 -inset-y-2 rounded-full blur-2xl opacity-50 transition-all duration-700 ${aura.className}`}
          style={{ background: aura.background }}
        />
      )}

      {/* Curved Odyssey Neo G9 57" Hardware Bezel */}
      <div
        className="relative z-10 w-full"
        style={{
          perspective: "1100px",
        }}
      >
        <div
          style={{
            background: "var(--bezel-outer)",
            borderColor: "var(--bezel-edge)",
            boxShadow:
              "0 18px 42px -12px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.14)",
          }}
          className={`w-full border ${
            compact ? "rounded-[10px] p-[4px]" : "rounded-[13px] p-[6px]"
          }`}
        >
          {/* Inner 32:9 Display Area */}
          <div
            style={{
              background: "var(--bezel-inner)",
              aspectRatio: compact ? "32 / 10.6" : "32 / 9.8",
            }}
            className="relative w-full rounded-[8px] p-[4px] overflow-visible"
          >
            {isPip ? (
              <div className="relative w-full h-full">
                {renderPane(meta.panes[0])}
                <div
                  className={`absolute z-20 shadow-2xl ${
                    pipBits & 0x40 ? "right-2" : "left-2"
                  } ${pipBits & 0x80 ? "bottom-2" : "top-2"} ${
                    pipBits & 0x10
                      ? compact
                        ? "w-[44%] h-[60%]"
                        : "w-[36%] h-[58%]"
                      : compact
                      ? "w-[32%] h-[46%]"
                      : "w-[26%] h-[44%]"
                  }`}
                >
                  {renderPane(meta.panes[1], true)}
                </div>
              </div>
            ) : (
              <div className="flex w-full h-full gap-1.5">
                {meta.panes.map((pane, idx) => {
                  const flexGrow = meta.paneWidths[idx] ?? 1;
                  return (
                    <div
                      key={pane.channel}
                      style={{ flex: `${flexGrow} 1 0%` }}
                      className="h-full min-w-0"
                    >
                      {renderPane(pane)}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Iconic Slim Brushed-Aluminum V-Stand */}
      <svg
        viewBox="0 0 280 34"
        className={`relative z-0 -mt-[1px] ${compact ? "w-36 h-4" : "w-56 h-7"}`}
        fill="none"
      >
        <defs>
          <linearGradient id="odyssey-neck" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--bezel-outer)" />
            <stop offset="100%" stopColor="var(--stand-top)" />
          </linearGradient>
          <linearGradient id="odyssey-foot" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--stand-top)" stopOpacity="0.45" />
            <stop offset="50%" stopColor="var(--stand-base)" stopOpacity="0.95" />
            <stop offset="100%" stopColor="var(--stand-top)" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <path d="M128 0 H152 L149 20 H131 Z" fill="url(#odyssey-neck)" />
        <path
          d="M140 17 L44 31 L56 33 L140 22 L224 33 L236 31 Z"
          fill="url(#odyssey-foot)"
        />
      </svg>
    </div>
  );
}
