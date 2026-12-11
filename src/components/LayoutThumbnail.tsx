import { LAYOUT_META, type Layout } from "../types";

interface LayoutThumbnailProps {
  layout: Layout;
  active?: boolean;
  withStand?: boolean;
  className?: string;
}

/** Clean miniature 32:9 Odyssey monitor icon with optional stand silhouette. */
export function LayoutThumbnail({
  layout,
  active = false,
  withStand = false,
  className = "w-9 h-5",
}: LayoutThumbnailProps) {
  const meta = LAYOUT_META[layout];
  const w = 64;
  const h = withStand ? 34 : 22;
  const screenH = 20;
  const pad = 2;
  const innerW = w - pad * 2;
  const innerH = screenH - pad * 2;
  const gap = 2;

  const stroke = active ? "currentColor" : "rgba(160, 155, 148, 0.55)";
  const fill = active ? "rgba(255, 255, 255, 0.16)" : "rgba(160, 155, 148, 0.08)";

  const renderScreen = () => {
    if (layout === "PIP") {
      return (
        <>
          <rect
            x={pad}
            y={pad}
            width={innerW}
            height={innerH}
            rx={2.5}
            fill={fill}
            stroke={stroke}
            strokeWidth={1.3}
          />
          <rect
            x={w - pad - 18}
            y={pad + 2.5}
            width={15.5}
            height={9}
            rx={1.5}
            fill={active ? "currentColor" : "rgba(200, 195, 188, 0.45)"}
            fillOpacity={active ? 0.45 : 0.7}
            stroke={stroke}
            strokeWidth={1}
          />
        </>
      );
    }

    const widths = meta.paneWidths.length > 0 ? meta.paneWidths : [7680];
    const sum = widths.reduce((a, b) => a + b, 0);
    const availW = innerW - gap * (widths.length - 1);
    let x = pad;

    return widths.map((pw, idx) => {
      const rw = (pw / sum) * availW;
      const rx = x;
      x += rw + gap;
      return (
        <rect
          key={idx}
          x={rx}
          y={pad}
          width={rw}
          height={innerH}
          rx={2}
          fill={fill}
          stroke={stroke}
          strokeWidth={1.3}
        />
      );
    });
  };

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} fill="none">
      {renderScreen()}
      {withStand && (
        <g stroke={stroke} strokeWidth={1.3} strokeLinecap="round">
          <line x1={w / 2} y1={screenH + 1} x2={w / 2} y2={screenH + 7} />
          <path d={`M ${w / 2 - 14} ${h - 2} L ${w / 2} ${screenH + 6.5} L ${w / 2 + 14} ${h - 2}`} />
        </g>
      )}
    </svg>
  );
}
