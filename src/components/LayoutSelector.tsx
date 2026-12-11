import { useEffect, useState } from "react";
import {
  LAYOUT_META,
  type Layout,
  type LayoutGroup,
} from "../types";
import { LayoutThumbnail } from "./LayoutThumbnail";

const PRIMARY_MODES: { group: LayoutGroup; label: string; directLayout?: Layout }[] = [
  { group: "OFF", label: "Single", directLayout: "OFF" },
  { group: "TWO_WAY", label: "2-Way" },
  { group: "THREE_WAY", label: "3-Way" },
  { group: "PIP", label: "PiP", directLayout: "PIP" },
];

const GROUP_VARIANTS: Record<"TWO_WAY" | "THREE_WAY", { id: Layout; label: string }[]> = {
  TWO_WAY: [
    { id: "PBP2_50_50", label: "50 / 50" },
    { id: "PBP2_LARGE_LEFT", label: "21:9 + 11:9" },
    { id: "PBP2_LARGE_RIGHT", label: "11:9 + 21:9" },
  ],
  THREE_WAY: [
    { id: "PBP3_EQUAL", label: "Equal" },
    { id: "PBP3_50_25_25", label: "Large Left" },
    { id: "PBP3_25_50_25", label: "Large Center" },
    { id: "PBP3_25_25_50", label: "Large Right" },
  ],
};

interface LayoutSelectorProps {
  currentLayout: Layout | null;
  rememberedLayout: Layout | null;
  busy: boolean;
  onSelectLayout: (layout: Layout) => void;
}

/**
 * Clean 2-level segmented layout selector covering all 9 G95NC layouts:
 * Top row: Single | 2-Way | 3-Way | PiP.
 * Selecting 2-Way or 3-Way reveals its exact proportions right underneath so you
 * pick the exact split in one DDC mode switch instead of guessing or double-switching.
 */
export function LayoutSelector({
  currentLayout,
  rememberedLayout,
  busy,
  onSelectLayout,
}: LayoutSelectorProps) {
  const activeGroup: LayoutGroup = currentLayout
    ? LAYOUT_META[currentLayout].group
    : "OFF";

  const [browsingGroup, setBrowsingGroup] = useState<LayoutGroup>(activeGroup);

  useEffect(() => {
    setBrowsingGroup(activeGroup);
  }, [activeGroup]);

  const expandedGroup =
    browsingGroup === "TWO_WAY" || browsingGroup === "THREE_WAY"
      ? browsingGroup
      : null;

  return (
    <div className="space-y-2">
      {/* Primary 4-Mode Segmented Control */}
      <div
        style={{
          background: "var(--surface-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        className="grid grid-cols-4 gap-1 p-1 rounded-xl border"
      >
        {PRIMARY_MODES.map((mode) => {
          const isCurrentHardware = activeGroup === mode.group;
          const isHighlighted = browsingGroup === mode.group;
          return (
            <button
              key={mode.group}
              type="button"
              disabled={busy}
              onClick={() => {
                setBrowsingGroup(mode.group);
                if (mode.directLayout) {
                  if (currentLayout !== mode.directLayout) {
                    onSelectLayout(mode.directLayout);
                  }
                }
              }}
              style={{
                background: isCurrentHardware
                  ? "var(--inv-bg)"
                  : isHighlighted
                  ? "var(--surface-control-hover)"
                  : "transparent",
                color: isCurrentHardware
                  ? "var(--inv-text)"
                  : isHighlighted
                  ? "var(--text-primary)"
                  : "var(--text-secondary)",
              }}
              className="py-2 px-3 rounded-[9px] text-[13px] font-medium transition-all duration-150 cursor-pointer disabled:opacity-45"
            >
              {mode.label}
            </button>
          );
        })}
      </div>

      {/* Sub-variant Proportion Strip for 2-Way (3 splits) & 3-Way (4 splits) */}
      {expandedGroup && (
        <div
          className={`grid gap-1.5 ${
            expandedGroup === "TWO_WAY" ? "grid-cols-3" : "grid-cols-4"
          }`}
        >
          {GROUP_VARIANTS[expandedGroup].map((variant) => {
            const isActive = currentLayout === variant.id;
            const isRemembered =
              currentLayout === "OFF" && rememberedLayout === variant.id;
            return (
              <button
                key={variant.id}
                type="button"
                disabled={busy}
                onClick={() => onSelectLayout(variant.id)}
                title={LAYOUT_META[variant.id].resolutionText}
                style={{
                  background: isActive
                    ? "var(--surface-control-hover)"
                    : "var(--surface-elevated)",
                  borderColor: isActive
                    ? "var(--border-strong)"
                    : "var(--border-subtle)",
                  color: isActive
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                }}
                className="flex flex-col items-center gap-1.5 py-2 px-2 rounded-xl border transition-all duration-150 hover:opacity-95 cursor-pointer disabled:opacity-45"
              >
                <LayoutThumbnail
                  layout={variant.id}
                  active={isActive}
                  className="w-11 h-4"
                />
                <span className="text-[11px] font-medium leading-none truncate max-w-full">
                  {variant.label}
                  {isRemembered ? " ·" : ""}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
