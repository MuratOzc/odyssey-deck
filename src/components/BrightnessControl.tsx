import { useEffect, useRef, useState } from "react";
import { Sun } from "lucide-react";

const MAX_BRIGHTNESS = 50;

interface BrightnessControlProps {
  brightness: number | null;
  disabled?: boolean;
  compact?: boolean;
  onChange: (value: number) => Promise<void>;
}

/** Smooth optimistic brightness slider with coalesced DDC/CI writes so dragging never floods the bus. */
export function BrightnessControl({
  brightness,
  disabled = false,
  compact = false,
  onChange,
}: BrightnessControlProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const pendingRef = useRef<number | null>(null);
  const writingRef = useRef(false);

  useEffect(() => {
    if (!writingRef.current) {
      setDraft(null);
    }
  }, [brightness]);

  const flushWrite = async (target: number) => {
    pendingRef.current = target;
    if (writingRef.current) return;
    writingRef.current = true;
    try {
      while (pendingRef.current !== null) {
        const next = pendingRef.current;
        pendingRef.current = null;
        await onChange(next);
      }
    } finally {
      writingRef.current = false;
      setDraft(null);
    }
  };

  const value = draft ?? brightness ?? 0;
  const pct = Math.round((value / MAX_BRIGHTNESS) * 100);
  const isAvailable = brightness !== null;

  return (
    <div
      className={`rounded-xl border border-white/8 bg-white/[0.03] ${
        compact ? "px-3 py-2.5" : "px-4 py-3.5"
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <Sun className="w-3.5 h-3.5 text-amber-400" />
          <span>Brightness</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs">
          {isAvailable ? (
            <>
              <span className="text-slate-100 font-semibold">{pct}%</span>
              <span className="text-[10px] text-slate-500">
                ({value}/{MAX_BRIGHTNESS})
              </span>
            </>
          ) : (
            <span className="text-slate-500">Unavailable</span>
          )}
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={MAX_BRIGHTNESS}
        step={1}
        value={value}
        disabled={disabled || !isAvailable}
        onChange={(e) => {
          const next = Number(e.target.value);
          setDraft(next);
          void flushWrite(next);
        }}
        className="deck-slider w-full disabled:opacity-40"
        style={{
          background: `linear-gradient(to right, #38bdf8 0%, #38bdf8 ${pct}%, rgba(148,163,184,0.22) ${pct}%, rgba(148,163,184,0.22) 100%)`,
          borderRadius: 9999,
          height: 6,
        }}
      />
    </div>
  );
}
