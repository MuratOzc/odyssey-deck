import { useState } from "react";
import { Check, ChevronDown, Volume2, VolumeX } from "lucide-react";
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
import { DeviceIcon } from "./DeviceIcon";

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
  const isOff = layout === "OFF";
  const threeWay = isThreeWayLayout(layout);

  // Ambient Core Lighting glow behind the monitor chassis
  const glowStyle = (() => {
    if (!lighting || lighting.source === "OFF") {
      return {
        background:
          "radial-gradient(ellipse at 50% 50%, rgba(56,189,248,0.12), transparent 70%)",
        className: "",
      };
    }
    if (
      lighting.source === "CORE_SYNC" ||
      lighting.effect === "RAINBOW" ||
      lighting.effect === "AURORA" ||
      lighting.effect === "AURORA_ROTATION"
    ) {
      return {
        background:
          "linear-gradient(90deg, rgba(56,189,248,0.42), rgba(167,139,250,0.44), rgba(52,211,153,0.42), rgba(244,114,182,0.42))",
        className: "animate-aurora",
      };
    }
    const swatch =
      lighting.colour !== null
        ? paletteSwatchColor(lighting.colour)
        : "rgba(56, 189, 248, 0.7)";
    return {
      background: `radial-gradient(ellipse at 50% 50%, ${swatch}, transparent 72%)`,
      className: lighting.effect === "BREATHING" ? "animate-breathe" : "",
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

  const renderPaneContent = (
    pane: { channel: PaneChannel; label: string; audioIndex: number },
    isSubPip = false
  ) => {
    const src = status?.paneSources[pane.channel];
    const alias = src ? aliases[src] : null;
    const isAudioActive = !isOff && status?.audioSource === pane.audioIndex;
    const unreported = threeWay && pane.channel !== "PANE3" && !src;
    const isMenuOpen = openPane === pane.channel;

    return (
      <div
        className={`relative h-full w-full flex flex-col justify-between transition-all duration-200 ${
          compact ? "p-2" : "p-3"
        } ${
          isMenuOpen
            ? "ring-2 ring-sky-400/80 bg-slate-900/95"
            : "hover:bg-slate-800/75"
        }`}
        style={{
          background:
            alias && !isMenuOpen
              ? `linear-gradient(155deg, ${alias.color}20 0%, rgba(15, 23, 42, 0.88) 70%)`
              : undefined,
        }}
      >
        {/* Top row: Pane badge + Audio routing pill */}
        <div className="flex items-center justify-between gap-1">
          <span
            className={`font-medium uppercase tracking-wider text-slate-400 ${
              compact ? "text-[9px]" : "text-[10px]"
            }`}
          >
            {isSubPip ? "PiP Sub" : pane.label}
          </span>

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
                  ? "Active audio source"
                  : `Route audio to ${pane.label}`
              }
              className={`inline-flex items-center gap-1 rounded-full transition-all cursor-pointer disabled:opacity-40 ${
                compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]"
              } ${
                isAudioActive
                  ? "bg-sky-400/20 text-sky-300 ring-1 ring-sky-400/50"
                  : "bg-slate-950/60 text-slate-500 hover:text-slate-200 hover:bg-slate-800"
              }`}
            >
              {isAudioActive ? (
                <Volume2 className={compact ? "w-2.5 h-2.5" : "w-3 h-3"} />
              ) : (
                <VolumeX className={compact ? "w-2.5 h-2.5" : "w-3 h-3"} />
              )}
              {!compact && <span>{isAudioActive ? "Audio" : "Mute"}</span>}
            </button>
          )}
        </div>

        {/* Center / Bottom: Device alias button */}
        <button
          type="button"
          disabled={busy || !status}
          onClick={() => setOpenPane(isMenuOpen ? null : pane.channel)}
          className="mt-auto flex items-center justify-between gap-1.5 w-full text-left rounded-lg px-2 py-1.5 bg-slate-950/55 hover:bg-slate-950/85 border border-white/8 hover:border-white/20 transition-all cursor-pointer disabled:opacity-50"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className="flex items-center justify-center rounded-md shrink-0"
              style={{
                width: compact ? 18 : 24,
                height: compact ? 18 : 24,
                backgroundColor: alias ? `${alias.color}25` : "rgba(148,163,184,0.12)",
                color: alias ? alias.color : "#94a3b8",
              }}
            >
              <DeviceIcon
                name={alias?.icon ?? "monitor"}
                className={compact ? "w-3 h-3" : "w-3.5 h-3.5"}
              />
            </span>
            <div className="min-w-0">
              <div
                className={`font-semibold text-slate-100 truncate leading-tight ${
                  compact ? "text-[11px]" : "text-xs"
                }`}
              >
                {alias
                  ? alias.name
                  : unreported
                  ? "Not reported"
                  : status
                  ? "Unknown"
                  : "Offline"}
              </div>
              {!compact && (
                <div className="text-[10px] text-slate-400 font-mono truncate">
                  {src
                    ? SOURCE_PORT_LABEL[src]
                    : unreported
                    ? "Click to assign"
                    : "—"}
                </div>
              )}
            </div>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>

        {/* Source Picker Popover */}
        {isMenuOpen && (
          <div
            className="absolute inset-x-1.5 top-1.5 z-30 rounded-xl bg-slate-950/95 backdrop-blur-xl border border-white/15 shadow-2xl p-1.5 flex flex-col gap-0.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
              <span>Select Input</span>
              <button
                type="button"
                onClick={() => setOpenPane(null)}
                className="text-slate-500 hover:text-slate-200 cursor-pointer"
              >
                ESC
              </button>
            </div>
            {ALL_SOURCES.map((sourceCode) => {
              const a = aliases[sourceCode];
              const selected = src === sourceCode;
              return (
                <button
                  key={sourceCode}
                  type="button"
                  onClick={() => handleSourcePick(pane.channel, sourceCode)}
                  className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                    selected
                      ? "bg-sky-500/20 text-sky-200"
                      : "hover:bg-white/8 text-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: a.color }}
                    />
                    <span className="text-xs font-medium truncate">{a.name}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-slate-500">
                      {SOURCE_PORT_LABEL[sourceCode]}
                    </span>
                    {selected && <Check className="w-3 h-3 text-sky-400" />}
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
      {/* Ambient Core Lighting Glow Halo */}
      <div
        className={`pointer-events-none absolute -inset-x-3 -inset-y-2 rounded-3xl blur-2xl opacity-55 transition-all duration-700 ${glowStyle.className}`}
        style={{ background: glowStyle.background }}
      />

      {/* Curved Odyssey G95NC Outer Bezel */}
      <div className="relative z-10 w-full rounded-2xl p-[5px] bg-gradient-to-b from-slate-700/80 via-slate-900 to-slate-950 shadow-[0_18px_45px_-12px_rgba(0,0,0,0.85)] border border-white/12">
        {/* True 32:9 Display Area */}
        <div
          className="relative w-full rounded-[11px] bg-slate-950 overflow-visible"
          style={{ aspectRatio: compact ? "32 / 11" : "32 / 9.8" }}
        >
          {isPip ? (
            <div className="relative w-full h-full rounded-[11px] overflow-visible">
              <div className="w-full h-full rounded-[11px] overflow-visible border border-white/8">
                {renderPaneContent(meta.panes[0])}
              </div>
              <div
                className={`absolute right-2.5 top-2.5 z-20 rounded-lg border border-sky-400/50 bg-slate-900/95 shadow-2xl overflow-visible ${
                  compact ? "w-[44%] h-[58%]" : "w-[36%] h-[58%]"
                }`}
              >
                {renderPaneContent(meta.panes[1], true)}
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
                    className="h-full rounded-[9px] border border-white/8 bg-slate-900/85 overflow-visible"
                  >
                    {renderPaneContent(pane)}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Subtle metallic chin */}
        <div className="flex items-center justify-between px-3 pt-1 pb-0.5 text-[9px] tracking-widest uppercase text-slate-500">
          <span className="font-mono">
            {meta.resolutionText} · {meta.aspectText}
          </span>
          <span className="font-semibold text-slate-400/80">
            ODYSSEY NEO G9 57&quot;
          </span>
          <span className="font-mono">
            {status
              ? `E2 0x${status.layoutStatusRaw
                  .toString(16)
                  .toUpperCase()
                  .padStart(4, "0")}`
              : "NO SIGNAL"}
          </span>
        </div>
      </div>

      {/* Minimalist Stand Silhouette */}
      {!compact && (
        <div className="relative z-0 flex flex-col items-center -mt-0.5">
          <div className="w-12 h-3 bg-gradient-to-b from-slate-800 to-slate-900 border-x border-white/10" />
          <div className="w-40 h-1.5 rounded-full bg-gradient-to-r from-transparent via-slate-600/70 to-transparent" />
        </div>
      )}
    </div>
  );
}
