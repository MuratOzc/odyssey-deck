import { LAYOUT_META, type Layout } from "../types";

interface LayoutThumbnailProps {
  layout: Layout;
  active?: boolean;
  accent?: string;
  className?: string;
}

/** True 32:9 proportion miniature diagram of a G95NC layout. */
export function LayoutThumbnail({
  layout,
  active = false,
  accent = "#38bdf8",
  className = "w-full h-7",
}: LayoutThumbnailProps) {
  const meta = LAYOUT_META[layout];
  const totalW = 128;
  const totalH = 36;
  const pad = 2;
  const innerW = totalW - pad * 2;
  const innerH = totalH - pad * 2;
  const gap = 2.5;

  const paneFill = active ? `${accent}33` : "rgba(148, 163, 184, 0.14)";
  const paneStroke = active ? accent : "rgba(148, 163, 184, 0.35)";

  if (layout === "PIP") {
    return (
      <svg viewBox={`0 0 ${totalW} ${totalH}`} className={className}>
        <rect
          x={pad}
          y={pad}
          width={innerW}
          height={innerH}
          rx={4}
          fill={paneFill}
          stroke={paneStroke}
          strokeWidth={1.2}
        />
        <rect
          x={totalW - pad - 34}
          y={pad + 4}
          width={30}
          height={17}
          rx={2.5}
          fill={active ? `${accent}66` : "rgba(148, 163, 184, 0.35)"}
          stroke={active ? "#f8fafc" : "rgba(226, 232, 240, 0.6)"}
          strokeWidth={1.1}
        />
      </svg>
    );
  }

  const widths = meta.paneWidths.length > 0 ? meta.paneWidths : [7680];
  const sum = widths.reduce((a, b) => a + b, 0);
  const availW = innerW - gap * (widths.length - 1);
  let cursorX = pad;

  return (
    <svg viewBox={`0 0 ${totalW} ${totalH}`} className={className}>
      {widths.map((w, idx) => {
        const rectW = (w / sum) * availW;
        const x = cursorX;
        cursorX += rectW + gap;
        return (
          <rect
            key={idx}
            x={x}
            y={pad}
            width={rectW}
            height={innerH}
            rx={3.5}
            fill={paneFill}
            stroke={paneStroke}
            strokeWidth={1.2}
          />
        );
      })}
    </svg>
  );
}
