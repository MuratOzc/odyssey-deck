import { Lock, Power, Sparkles } from "lucide-react";
import {
  LIGHTING_EFFECTS,
  PALETTE_COLUMNS,
  PALETTE_ROWS,
  paletteSwatchColor,
  type LightingEffect,
  type LightingStatus,
} from "../types";

interface CoreLightingStudioProps {
  lighting: LightingStatus | null;
  busy: boolean;
  onToggle: (on: boolean) => void;
  onEffect: (effect: LightingEffect) => void;
  onColour: (colour: number) => void;
}

export function CoreLightingStudio({
  lighting,
  busy,
  onToggle,
  onEffect,
  onColour,
}: CoreLightingStudioProps) {
  if (!lighting) {
    return (
      <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-6 text-center text-sm text-slate-400">
        Core Lighting codes (<code className="font-mono text-slate-300">0xF8–0xFA</code>) are not responding on this monitor right now.
      </div>
    );
  }

  const isCoreSync = lighting.source === "CORE_SYNC";
  const isOn = lighting.source !== "OFF";
  const activeEffectMeta = LIGHTING_EFFECTS.find((e) => e.id === lighting.effect);
  const showPalette = lighting.source === "MANUAL" && activeEffectMeta?.hasColour;

  return (
    <div className="space-y-4">
      {/* Power & Mode Header */}
      <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3.5">
        <div className="flex items-center gap-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/10"
            style={{
              backgroundColor:
                isOn && lighting.colour !== null
                  ? `${paletteSwatchColor(lighting.colour)}33`
                  : "rgba(56,189,248,0.12)",
              color:
                isOn && lighting.colour !== null
                  ? paletteSwatchColor(lighting.colour)
                  : "#38bdf8",
            }}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-100">
              Rear Core Lighting
            </div>
            <div className="text-xs text-slate-400">
              {isCoreSync
                ? "Managed by CoreSync (read-only over DDC)"
                : isOn
                ? `${activeEffectMeta?.label ?? "Manual"} mode active`
                : "Off"}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={busy || isCoreSync}
          onClick={() => onToggle(!isOn)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-45 ${
            isOn
              ? "bg-sky-500/20 text-sky-300 border border-sky-400/40 hover:bg-sky-500/30"
              : "bg-white/6 text-slate-300 border border-white/10 hover:bg-white/10"
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          <span>{isOn ? "On" : "Off"}</span>
        </button>
      </div>

      {isCoreSync && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-200">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <span>
            CoreSync is currently enabled on the G95NC. Disable CoreSync in the
            monitor&apos;s OSD to change manual effects and colours from Odyssey
            Deck.
          </span>
        </div>
      )}

      {/* Effect Selector */}
      {lighting.source === "MANUAL" && (
        <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Effect (VCP 0xF9)
          </div>
          <div className="grid grid-cols-3 gap-2">
            {LIGHTING_EFFECTS.map((eff) => {
              const active = lighting.effect === eff.id;
              return (
                <button
                  key={eff.id}
                  type="button"
                  disabled={busy}
                  onClick={() => onEffect(eff.id)}
                  className={`px-3 py-2.5 rounded-xl text-xs font-medium transition-all cursor-pointer disabled:opacity-50 border ${
                    active
                      ? "bg-sky-500/20 text-sky-200 border-sky-400/50 shadow-[0_0_20px_-6px_rgba(56,189,248,0.65)]"
                      : "bg-white/[0.03] text-slate-300 border-white/8 hover:bg-white/[0.07] hover:border-white/15"
                  }`}
                >
                  {eff.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 13x4 Colour Matrix */}
      {showPalette && (
        <div className="rounded-2xl border border-white/8 bg-white/[0.025] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              OSD Colour Palette (VCP 0xFA)
            </span>
            <span className="text-[11px] font-mono text-slate-500">
              {lighting.colour !== null
                ? `Index 0x${lighting.colour.toString(16).toUpperCase().padStart(2, "0")}`
                : "—"}
            </span>
          </div>
          <div className="grid gap-1.5">
            {Array.from({ length: PALETTE_ROWS }).map((_, row) => (
              <div
                key={row}
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${PALETTE_COLUMNS}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: PALETTE_COLUMNS }).map((_, col) => {
                  const idx = row * PALETTE_COLUMNS + col;
                  const selected = lighting.colour === idx;
                  const bg = paletteSwatchColor(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={busy}
                      onClick={() => onColour(idx)}
                      title={`Colour #${idx} (0x${idx.toString(16).toUpperCase().padStart(2, "0")})`}
                      className={`aspect-square rounded-lg transition-transform cursor-pointer disabled:opacity-50 ${
                        selected
                          ? "scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-950 z-10"
                          : "hover:scale-110 opacity-85 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: bg }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">
            Swatch hues approximate the G95NC&apos;s built-in 13 × 4 OSD grid.
          </p>
        </div>
      )}
    </div>
  );
}
