import { RotateCcw, ShieldCheck } from "lucide-react";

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
    <div className="rounded-xl border border-amber-400/35 bg-amber-500/12 backdrop-blur-md px-3.5 py-2.5 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-amber-200">
          Keep these display settings?
        </div>
        <div className="text-[11px] text-amber-300/80">
          Reverting automatically in <span className="font-mono font-bold">{secondsLeft}s</span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onRevert}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/8 hover:bg-white/14 text-slate-200 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Revert
        </button>
        <button
          type="button"
          onClick={onKeep}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Keep
        </button>
      </div>
    </div>
  );
}
