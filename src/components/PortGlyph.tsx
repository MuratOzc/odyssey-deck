import type { SourceCode } from "../types";

/** Crisp connector glyphs for DisplayPort and HDMI. */
export function PortGlyph({
  source,
  className = "w-3.5 h-3.5",
}: {
  source: SourceCode;
  className?: string;
}) {
  if (source === "DP") {
    return (
      <svg
        viewBox="0 0 20 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
      >
        <path d="M2.5 2.5h15a1 1 0 0 1 1 1v5.2a1 1 0 0 1-.3.7L16.3 11.2a1 1 0 0 1-.7.3H2.5a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z" />
        <line x1="5" y1="6.5" x2="14" y2="6.5" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 20 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M2.5 3h15a1 1 0 0 1 1 1v3.8a1 1 0 0 1-.3.7l-1.7 1.7a1 1 0 0 1-.7.3H4.2a1 1 0 0 1-.7-.3L1.8 8.5a1 1 0 0 1-.3-.7V4a1 1 0 0 1 1-1Z" />
      <line x1="5.5" y1="6.5" x2="14.5" y2="6.5" />
    </svg>
  );
}
