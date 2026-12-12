export type LayoutGroup = "OFF" | "TWO_WAY" | "THREE_WAY" | "PIP";

export type Layout =
  | "OFF"
  | "PBP2_50_50"
  | "PBP2_LARGE_LEFT"
  | "PBP2_LARGE_RIGHT"
  | "PBP3_EQUAL"
  | "PBP3_50_25_25"
  | "PBP3_25_50_25"
  | "PBP3_25_25_50"
  | "PIP";

export type SourceCode = "DP" | "HDMI1" | "HDMI2" | "HDMI3";
export type PaneChannel = "PANE1" | "PANE2" | "PANE3";

export type LightingEffect =
  | "AURORA"
  | "AURORA_ROTATION"
  | "COMET"
  | "STATIC"
  | "RAINBOW"
  | "BREATHING";

export type LightingSource = "OFF" | "MANUAL" | "CORE_SYNC" | "UNKNOWN";

export type TransportKind =
  | "DXVA2"
  | "NV_API"
  | "DDCUTIL"
  | "BETTER_DISPLAY_CLI"
  | "DISCONNECTED";

export interface MonitorStatus {
  layout: Layout;
  layoutStatusRaw: number;
  pipBits: number;
  paneSources: Partial<Record<PaneChannel, SourceCode>>;
  audioSource: number;
  mainInputSource: number;
  rememberedLayout: Layout | null;
}

export interface LightingStatus {
  source: LightingSource;
  effect: LightingEffect | null;
  colour: number | null;
}

export const PICTURE_MODES = [
  "Entertain",
  "Graphic",
  "Eco",
  "Game Standard",
  "RPG",
  "RTS",
  "FPS",
  "Sports",
  "Original",
  "Custom",
] as const;

export const COLOUR_TONES = [
  "Cool",
  "Standard",
  "Warm 1",
  "Warm 2",
  "Natural",
] as const;

export const AIM_POINTS = [
  "Off",
  "Blue",
  "Red",
  "Yellow",
  "Blue L",
  "Red L",
  "Yellow L",
] as const;
export const AIM_POINT_RESET_POSITION = 7;
export const AIM_X_RANGE = [852, 1664] as const;
export const AIM_Y_RANGE = [239, 443] as const;
export const RESPONSE_TIMES = ["Standard", "Faster", "Extreme"] as const;

export const SCREEN_SIZES = [
  "Auto",
  "Wide",
  '17" 4:3',
  '19" 4:3',
  '19" 16:10',
  '21.5" 16:9',
  '22" 16:10',
  '23" 16:9',
  '27" 16:9',
  '29" 21:9',
] as const;

export interface MonitorExtras {
  brightness: number | null;
  contrast: number | null;
  volume: number | null;
  muted: boolean | null;
  pictureMode: number | null;
  colourTone: number | null;
  aimPoint: number | null;
  aimPosition: { x: number; y: number } | null;
  screenSize: number | null;
  blackEqualizer: number | null;
  eyeSaver: number | null;
  adaptiveSync: boolean | null;
  sharpness: number | null;
  redGain: number | null;
  greenGain: number | null;
  blueGain: number | null;
  lighting: LightingStatus | null;
}

export interface TransportInfo {
  kind: TransportKind;
  detail: string;
  hardwareId: string | null;
  confirmsWrites: boolean;
}

export interface InputAlias {
  name: string;
  icon: string;
  color: string;
}

export interface PresetLighting {
  on: boolean;
  effect: LightingEffect | null;
  colour: number | null;
}

export interface Preset {
  id: string;
  name: string;
  layout: Layout;
  paneSources: Partial<Record<PaneChannel, SourceCode>>;
  audioSource: number | null;
  brightness: number | null;
  lighting: PresetLighting | null;
  hotkey: string | null;
  accent: string;
}

export interface AppConfig {
  presets: Preset[];
  inputAliases: Record<SourceCode, InputAlias>;
  enableSafetyCountdown: boolean;
  closeToTray: boolean;
  theme: "dark" | "light";
  ddcutilPath: string;
  betterdisplaycliPath: string;
  checkUpdates: boolean;
}

export interface AppSnapshot {
  status: MonitorStatus | null;
  extras: MonitorExtras | null;
  transport: TransportInfo;
  config: AppConfig;
  lastError: string | null;
  busy: boolean;
  busyStep: string | null;
}

export interface OperationProgress {
  busy: boolean;
  step: string;
}

export interface VcpDebugEntry {
  code: string;
  label: string;
  raw: number | null;
  max: number | null;
  hex: string | null;
  note: string | null;
}

export interface LayoutMeta {
  id: Layout;
  label: string;
  shortLabel: string;
  group: LayoutGroup;
  paneWidths: number[];
  resolutionText: string;
  aspectText: string;
  panes: { channel: PaneChannel; label: string; audioIndex: number }[];
}

export const LAYOUT_META: Record<Layout, LayoutMeta> = {
  OFF: {
    id: "OFF",
    label: "Single Display",
    shortLabel: "Single",
    group: "OFF",
    paneWidths: [7680],
    resolutionText: "7680 × 2160",
    aspectText: "32:9",
    panes: [{ channel: "PANE1", label: "Main", audioIndex: 0 }],
  },
  PBP2_50_50: {
    id: "PBP2_50_50",
    label: "50 / 50 Split",
    shortLabel: "50 / 50",
    group: "TWO_WAY",
    paneWidths: [3840, 3840],
    resolutionText: "3840 + 3840",
    aspectText: "16:9 + 16:9",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Right", audioIndex: 1 },
    ],
  },
  PBP2_LARGE_LEFT: {
    id: "PBP2_LARGE_LEFT",
    label: "Large Left",
    shortLabel: "21:9 + 11:9",
    group: "TWO_WAY",
    paneWidths: [5120, 2560],
    resolutionText: "5120 + 2560",
    aspectText: "21:9 + 11:9",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Right", audioIndex: 1 },
    ],
  },
  PBP2_LARGE_RIGHT: {
    id: "PBP2_LARGE_RIGHT",
    label: "Large Right",
    shortLabel: "11:9 + 21:9",
    group: "TWO_WAY",
    paneWidths: [2560, 5120],
    resolutionText: "2560 + 5120",
    aspectText: "11:9 + 21:9",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Right", audioIndex: 1 },
    ],
  },
  PBP3_EQUAL: {
    id: "PBP3_EQUAL",
    label: "Equal 3-Way",
    shortLabel: "3-Way Equal",
    group: "THREE_WAY",
    paneWidths: [2560, 2560, 2560],
    resolutionText: "2560 × 3",
    aspectText: "11:9 × 3",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Center", audioIndex: 1 },
      { channel: "PANE3", label: "Right", audioIndex: 2 },
    ],
  },
  PBP3_50_25_25: {
    id: "PBP3_50_25_25",
    label: "Large Left (3-Way)",
    shortLabel: "50 / 25 / 25",
    group: "THREE_WAY",
    paneWidths: [3840, 1920, 1920],
    resolutionText: "3840 + 1920 + 1920",
    aspectText: "16:9 + 8:9 + 8:9",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Center", audioIndex: 1 },
      { channel: "PANE3", label: "Right", audioIndex: 2 },
    ],
  },
  PBP3_25_50_25: {
    id: "PBP3_25_50_25",
    label: "Large Center (3-Way)",
    shortLabel: "25 / 50 / 25",
    group: "THREE_WAY",
    paneWidths: [1920, 3840, 1920],
    resolutionText: "1920 + 3840 + 1920",
    aspectText: "8:9 + 16:9 + 8:9",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Center", audioIndex: 1 },
      { channel: "PANE3", label: "Right", audioIndex: 2 },
    ],
  },
  PBP3_25_25_50: {
    id: "PBP3_25_25_50",
    label: "Large Right (3-Way)",
    shortLabel: "25 / 25 / 50",
    group: "THREE_WAY",
    paneWidths: [1920, 1920, 3840],
    resolutionText: "1920 + 1920 + 3840",
    aspectText: "8:9 + 8:9 + 16:9",
    panes: [
      { channel: "PANE1", label: "Left", audioIndex: 0 },
      { channel: "PANE2", label: "Center", audioIndex: 1 },
      { channel: "PANE3", label: "Right", audioIndex: 2 },
    ],
  },
  PIP: {
    id: "PIP",
    label: "Picture-in-Picture",
    shortLabel: "PiP",
    group: "PIP",
    paneWidths: [],
    resolutionText: "7680 + Inset",
    aspectText: "32:9 + PiP",
    panes: [
      { channel: "PANE1", label: "Main", audioIndex: 0 },
      { channel: "PANE2", label: "Sub", audioIndex: 1 },
    ],
  },
};

export const ALL_LAYOUTS: Layout[] = [
  "OFF",
  "PBP2_50_50",
  "PBP2_LARGE_LEFT",
  "PBP2_LARGE_RIGHT",
  "PBP3_EQUAL",
  "PBP3_50_25_25",
  "PBP3_25_50_25",
  "PBP3_25_25_50",
  "PIP",
];

export const ALL_SOURCES: SourceCode[] = ["DP", "HDMI1", "HDMI2", "HDMI3"];

export const SOURCE_PORT_LABEL: Record<SourceCode, string> = {
  DP: "DP 2.1",
  HDMI1: "HDMI 1",
  HDMI2: "HDMI 2",
  HDMI3: "HDMI 3",
};

export const LIGHTING_EFFECTS: {
  id: LightingEffect;
  label: string;
  hasColour: boolean;
}[] = [
  { id: "STATIC", label: "Static", hasColour: true },
  { id: "BREATHING", label: "Breathing", hasColour: true },
  { id: "COMET", label: "Comet", hasColour: true },
  { id: "AURORA", label: "Aurora", hasColour: false },
  { id: "AURORA_ROTATION", label: "Aurora Spin", hasColour: false },
  { id: "RAINBOW", label: "Rainbow", hasColour: false },
];

export const PALETTE_COLUMNS = 13;
export const PALETTE_ROWS = 4;

const PALETTE_HUES = [0, 18, 35, 55, 90, 130, 165, 195, 225, 260, 285, 320];
const PALETTE_LIGHTNESS = [58, 48, 38, 28];

export function paletteSwatchColor(index: number): string {
  const row = Math.floor(index / PALETTE_COLUMNS);
  const col = index % PALETTE_COLUMNS;
  const clampedRow = Math.max(0, Math.min(PALETTE_ROWS - 1, row));
  if (col >= PALETTE_HUES.length) {
    const gray = [94, 76, 56, 36][clampedRow];
    return `hsl(0, 0%, ${gray}%)`;
  }
  const hue = PALETTE_HUES[col];
  const lightness = PALETTE_LIGHTNESS[clampedRow];
  return `hsl(${hue}, 95%, ${lightness}%)`;
}

export function isThreeWayLayout(layout: Layout): boolean {
  return LAYOUT_META[layout].group === "THREE_WAY";
}

export function presetMatchesStatus(
  preset: Preset,
  status: MonitorStatus | null
): boolean {
  if (!status || preset.layout !== status.layout) return false;
  const meta = LAYOUT_META[preset.layout];
  for (const pane of meta.panes) {
    const desired = preset.paneSources[pane.channel];
    if (!desired) continue;
    const actual = status.paneSources[pane.channel];
    if (actual !== desired) return false;
  }
  if (preset.audioSource !== null && preset.audioSource !== status.audioSource) {
    return false;
  }
  return true;
}

export const PRESET_ACCENTS = [
  "#38bdf8",
  "#818cf8",
  "#a78bfa",
  "#34d399",
  "#fb923c",
  "#f472b6",
  "#facc15",
  "#2dd4bf",
];
