import type { ReactNode } from "react";

export function Group({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        background: "var(--surface-elevated)",
        borderColor: "var(--border-subtle)",
      }}
      className="rounded-2xl border divide-y divide-[var(--border-subtle)]"
    >
      {children}
    </div>
  );
}

interface RowProps {
  icon: ReactNode;
  label: string;
  hint?: string | null;
  stacked?: boolean;
  action?: ReactNode;
  children?: ReactNode;
}

export function Row({
  icon,
  label,
  hint,
  stacked = false,
  action,
  children,
}: RowProps) {
  return (
    <div className="px-4 py-2.5">
      <div
        style={{ color: "var(--text-primary)" }}
        className="min-h-6 flex items-center gap-2.5 text-[13px] font-semibold"
      >
        <span style={{ color: "var(--text-secondary)" }} className="shrink-0">
          {icon}
        </span>
        <span className="shrink-0">{label}</span>
        {hint && (
          <span
            style={{ color: "var(--text-muted)" }}
            className="text-xs font-medium truncate"
          >
            {hint}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {action}
          {!stacked && children}
        </div>
      </div>
      {stacked && children && <div className="pt-2.5 pb-0.5">{children}</div>}
    </div>
  );
}

interface ChipsProps {
  options: readonly string[];
  value: number | null;
  disabled?: boolean;
  title?: string;
  onSelect: (index: number) => void;
}

export function Chips({
  options,
  value,
  disabled = false,
  title,
  onSelect,
}: ChipsProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((name, index) => {
        const active = value === index;
        return (
          <button
            key={name}
            type="button"
            title={title}
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onSelect(index)}
            style={{
              background: active ? "var(--inv-bg)" : "var(--surface-control)",
              color: active ? "var(--inv-text)" : "var(--text-secondary)",
            }}
            className="px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}

export function Switch({ checked, disabled = false, label, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        background: checked ? "var(--accent-warm)" : "var(--surface-control-hover)",
      }}
      className="relative w-10 h-6 rounded-full transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-45"
    >
      <span
        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-150 ${
          checked ? "left-[18px]" : "left-0.5"
        }`}
      />
    </button>
  );
}
