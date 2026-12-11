import { RotateCcw, Check } from "lucide-react";

interface SafetyBannerProps {
  secondsLeft: number;
  onKeep: () => void;
  onRevert: () => void;
}

export function SafetyBanner({
  secondsLeft,
  onKeep,
  onRevert,
}: SafetyBannerProps) {
  return (
    <div
      style={{
        background: "var(--accent-warm-soft)",
        borderColor: "var(--accent-warm-border)",
      }}
      className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <div
          style={{ color: "var(--text-primary)" }}
          className="text-xs font-semibold"
        >
          Keep these display settings?
        </div>
        <div
          style={{ color: "var(--text-secondary)" }}
          className="text-[11px] tabular-nums"
        >
          Reverting automatically in {secondsLeft}s
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onRevert}
          style={{
            background: "var(--surface-control)",
            color: "var(--text-primary)",
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium hover:opacity-90 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Revert
        </button>
        <button
          type="button"
          onClick={onKeep}
          style={{
            background: "var(--inv-bg)",
            color: "var(--inv-text)",
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:opacity-90 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          Keep
        </button>
      </div>
    </div>
  );
}
