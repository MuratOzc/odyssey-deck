import { useEffect, useRef, useState, type ReactNode } from "react";

interface LevelCapsuleProps {
  label: string;
  icon: ReactNode;
  value: number | null;
  max: number;
  disabled?: boolean;
  compact?: boolean;
  pending?: boolean;
  name?: string;
  onChange: (value: number) => Promise<void>;
}

export function LevelCapsule({
  label: ariaLabel,
  icon,
  value,
  max,
  disabled = false,
  compact = false,
  pending = false,
  name,
  onChange,
}: LevelCapsuleProps) {
  const [draft, setDraft] = useState<number | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const pendingRef = useRef<number | null>(null);
  const writingRef = useRef(false);

  useEffect(() => {
    if (!writingRef.current && !draggingRef.current) {
      setDraft(null);
    }
  }, [value]);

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
    if (!el) return value ?? 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * max);
  };

  const commitFromClientX = (clientX: number) => {
    const next = valueFromClientX(clientX);
    setDraft(next);
    void flushWrite(next);
  };

  const isAvailable = value !== null;
  const current = draft ?? value ?? 0;
  const pct = Math.round((current / max) * 100);
  const step = Math.max(1, Math.round(max / 25));
  const fillPct = isAvailable ? pct : 0;
  const label = name ? (
    <>
      {icon}
      <span className="truncate">{name}</span>
      <span className="ml-auto pl-1">{isAvailable ? current : "–"}</span>
    </>
  ) : (
    <>
      {icon}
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
      aria-label={ariaLabel}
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
          const next = Math.min(max, current + step);
          setDraft(next);
          void flushWrite(next);
        } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
          e.preventDefault();
          const next = Math.max(0, current - step);
          setDraft(next);
          void flushWrite(next);
        }
      }}
      style={{
        background: "var(--capsule-track)",
        borderColor: "var(--border-subtle)",
        height: compact ? 38 : 44,
      }}
      aria-busy={pending}
      className={`relative w-full rounded-full border overflow-hidden select-none touch-none ${
        pending ? "animate-pulse " : ""
      }${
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
