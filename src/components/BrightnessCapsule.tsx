import { useEffect, useRef, useState } from "react";
import { Sun } from "lucide-react";

const MAX_BRIGHTNESS = 50;

interface BrightnessCapsuleProps {
  brightness: number | null;
  disabled?: boolean;
  compact?: boolean;
  onChange: (value: number) => Promise<void>;
}

/**
 * Apple Control Center style full-pill brightness capsule slider.
 * Drag or click anywhere across the track; writes are coalesced cleanly so DDC/CI is never flooded.
 */
export function BrightnessCapsule({
  brightness,
  disabled = false,
  compact = false,
  onChange,
}: BrightnessCapsuleProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const pendingRef = useRef<number | null>(null);
  const writingRef = useRef(false);

  useEffect(() => {
    if (!writingRef.current && !draggingRef.current) {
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
      if (!draggingRef.current) {
        setDraft(null);
      }
    }
  };

  const valueFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return brightness ?? 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * MAX_BRIGHTNESS);
  };

  const commitFromClientX = (clientX: number) => {
    const next = valueFromClientX(clientX);
    setDraft(next);
    void flushWrite(next);
  };

  const isAvailable = brightness !== null;
  const current = draft ?? brightness ?? 0;
  const pct = Math.round((current / MAX_BRIGHTNESS) * 100);
  const fillPct = isAvailable ? pct : 0;
  const label = (
    <>
      <Sun className={compact ? "w-4 h-4" : "w-[17px] h-[17px]"} />
      <span>{isAvailable ? `${pct}%` : "Unavailable"}</span>
    </>
  );
  const labelClass =
    "pointer-events-none absolute inset-0 flex items-center gap-2 px-3.5 font-medium text-[13px] tabular-nums";

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled || !isAvailable ? -1 : 0}
      aria-label="Brightness"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      onPointerDown={(e) => {
        if (disabled || !isAvailable) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        commitFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        commitFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
      }}
      onKeyDown={(e) => {
        if (disabled || !isAvailable) return;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") {
          e.preventDefault();
          const next = Math.min(MAX_BRIGHTNESS, current + 2);
          setDraft(next);
          void flushWrite(next);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          const next = Math.max(0, current - 2);
          setDraft(next);
          void flushWrite(next);
        }
      }}
      style={{
        background: "var(--capsule-track)",
        borderColor: "var(--border-subtle)",
        height: compact ? 38 : 44,
      }}
      className={`relative w-full rounded-full border overflow-hidden select-none touch-none ${
        disabled || !isAvailable
          ? "opacity-45 cursor-not-allowed"
          : "cursor-ew-resize"
      }`}
    >
      <div
        style={{ width: `${fillPct}%`, background: "var(--capsule-fill)" }}
        className="h-full transition-[width] duration-75 ease-out"
      />

      <div
        style={{
          color: isAvailable ? "var(--text-primary)" : "var(--text-muted)",
        }}
        className={labelClass}
      >
        {label}
      </div>
      <div
        aria-hidden
        style={{
          color: "var(--capsule-fill-text)",
          clipPath: `inset(0 ${100 - fillPct}% 0 0)`,
        }}
        className={`${labelClass} transition-[clip-path] duration-75 ease-out`}
      >
        {label}
      </div>
    </div>
  );
}
