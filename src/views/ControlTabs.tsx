import {
  Activity,
  Contrast,
  Crosshair,
  Eye,
  Focus,
  Gauge,
  Image as ImageIcon,
  Moon,
  Scaling,
  Sun,
  Thermometer,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  AIM_POINTS,
  AIM_POINT_RESET_POSITION,
  COLOUR_TONES,
  PICTURE_MODES,
  RESPONSE_TIMES,
  SCREEN_SIZES,
  type LightingEffect,
  type MonitorExtras,
  type MonitorStatus,
} from "../types";
import { Chips, Group, Row, Switch } from "../components/controls";
import { LevelCapsule } from "../components/LevelCapsule";
import { LightingCapsule, LightingDrawer } from "../components/LightingCapsule";

export interface ControlHandlers {
  onBrightness: (value: number) => Promise<void>;
  onContrast: (value: number) => Promise<void>;
  onVolume: (value: number) => Promise<void>;
  onSharpness: (value: number) => Promise<void>;
  onColourGain: (
    channel: "red" | "green" | "blue"
  ) => (value: number) => Promise<void>;
  onMute: (muted: boolean) => void;
  onBlackEqualizer: (value: number) => Promise<void>;
  onEyeSaver: (level: number) => void;
  onAimPoint: (value: number) => void;
  responseTime: number | null;
  onResponseTime: (value: number) => void;
  onScreenSize: (value: number) => void;
  onColourTone: (tone: number) => void;
  onAdaptiveSync: (on: boolean) => void;
  onPictureMode: (mode: number) => void;
  levelsPending: boolean;
  onToggleLighting: (on: boolean) => void;
  onLightingEffect: (effect: LightingEffect) => void;
  onLightingColour: (colour: number) => void;
}

interface TabProps extends ControlHandlers {
  extras: MonitorExtras | null;
  status: MonitorStatus | null;
  busy: boolean;
}

const ICON = "w-[17px] h-[17px]";
const EYE_SAVER_LEVELS = ["Off", "Low", "High"] as const;

function Unavailable() {
  return (
    <div
      style={{ color: "var(--text-muted)" }}
      className="py-8 text-center text-xs"
    >
      The monitor isn't reporting these settings right now.
    </div>
  );
}

export function PictureTab({
  extras,
  status,
  busy,
  levelsPending,
  onBrightness,
  onContrast,
  onSharpness,
  onColourGain,
  onEyeSaver,
  onColourTone,
  onPictureMode,
  onScreenSize,
}: TabProps) {
  if (!extras) return <Unavailable />;
  const split = status != null && status.layout !== "OFF";
  const eyeSaverOn = (extras.eyeSaver ?? 0) > 0;

  return (
    <div className="space-y-3">
      <Group>
        <Row
          icon={<ImageIcon className={ICON} />}
          label="Picture Mode"
          hint={
            extras.pictureMode == null
              ? split
                ? "Locked by the monitor in split and PiP layouts"
                : "Unavailable"
              : null
          }
          stacked={extras.pictureMode != null}
        >
          {extras.pictureMode != null && (
            <Chips
              options={PICTURE_MODES}
              value={extras.pictureMode}
              disabled={busy}
              onSelect={onPictureMode}
            />
          )}
        </Row>
      </Group>

      <div className="grid grid-cols-3 gap-2.5">
        <LevelCapsule
          label="Brightness"
          name="Brightness"
          pending={levelsPending}
          icon={<Sun className={ICON} />}
          value={extras.brightness}
          max={50}
          disabled={busy}
          onChange={onBrightness}
        />
        <LevelCapsule
          label="Contrast"
          name="Contrast"
          pending={levelsPending}
          icon={<Contrast className={ICON} />}
          value={extras.contrast}
          max={50}
          disabled={busy}
          onChange={onContrast}
        />
        <LevelCapsule
          label="Sharpness"
          name="Sharpness"
          pending={levelsPending}
          icon={<Focus className={ICON} />}
          value={extras.sharpness}
          max={20}
          disabled={busy}
          onChange={onSharpness}
        />
      </div>

      <Group>
        <Row
          icon={<Thermometer className={ICON} />}
          label="Colour Tone"
          hint={
            extras.colourTone == null && eyeSaverOn
              ? "Off while Eye Saver is on"
              : null
          }
        >
          {(extras.colourTone != null || !eyeSaverOn) && (
            <Chips
              options={COLOUR_TONES}
              value={extras.colourTone}
              disabled={busy || extras.colourTone == null}
              onSelect={onColourTone}
            />
          )}
        </Row>
        <Row icon={<Eye className={ICON} />} label="Eye Saver">
          <Chips
            options={EYE_SAVER_LEVELS}
            value={extras.eyeSaver}
            disabled={busy || extras.eyeSaver == null}
            onSelect={onEyeSaver}
          />
        </Row>
        <div className="px-4 py-3 grid grid-cols-3 gap-2.5">
          {(
            [
              ["red", "Red", "R", extras.redGain],
              ["green", "Green", "G", extras.greenGain],
              ["blue", "Blue", "B", extras.blueGain],
            ] as const
          ).map(([channel, name, letter, value]) => (
            <LevelCapsule
              key={channel}
              label={`${name} gain`}
              name={name}
              compact
              pending={levelsPending}
              icon={
                <span className="w-[17px] text-center text-[13px] font-bold">
                  {letter}
                </span>
              }
              value={value}
              max={100}
              disabled={busy}
              onChange={onColourGain(channel)}
            />
          ))}
        </div>
      </Group>

      <Group>
        <Row icon={<Scaling className={ICON} />} label="Screen Size" stacked>
          <Chips
            options={SCREEN_SIZES}
            value={extras.screenSize}
            disabled={busy || extras.screenSize == null}
            onSelect={onScreenSize}
          />
        </Row>
      </Group>
    </div>
  );
}

export function GameTab({
  extras,
  busy,
  levelsPending,
  responseTime,
  onAdaptiveSync,
  onResponseTime,
  onBlackEqualizer,
  onAimPoint,
}: TabProps) {
  if (!extras) return <Unavailable />;
  const syncOn = extras.adaptiveSync === true;
  const eyeSaverOn = (extras.eyeSaver ?? 0) > 0;

  return (
    <div className="space-y-3">
      <Group>
        <Row icon={<Activity className={ICON} />} label="Adaptive-Sync">
          <Switch
            label="Adaptive-Sync"
            checked={syncOn}
            disabled={busy || extras.adaptiveSync == null}
            onChange={onAdaptiveSync}
          />
        </Row>
        <Row
          icon={<Gauge className={ICON} />}
          label="Response Time"
          hint={syncOn ? "Needs Adaptive-Sync off" : null}
        >
          <Chips
            options={RESPONSE_TIMES}
            value={responseTime}
            disabled={busy || syncOn}
            onSelect={onResponseTime}
          />
        </Row>
      </Group>

      <LevelCapsule
        label="Black Equalizer"
        name={
          extras.blackEqualizer == null && eyeSaverOn
            ? "Black Equalizer · off while Eye Saver is on"
            : "Black Equalizer"
        }
        pending={levelsPending}
        icon={<Moon className={ICON} />}
        value={extras.blackEqualizer}
        max={10}
        disabled={busy}
        onChange={onBlackEqualizer}
      />

      <Group>
        <Row
          icon={<Crosshair className={ICON} />}
          label="Virtual Aim Point"
          stacked
          action={
            <button
              type="button"
              disabled={busy || !extras.aimPoint}
              onClick={() => onAimPoint(AIM_POINT_RESET_POSITION)}
              style={{
                background: "var(--surface-control)",
                color: "var(--text-secondary)",
              }}
              className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer disabled:opacity-45"
            >
              Reset Position
            </button>
          }
        >
          <Chips
            options={AIM_POINTS}
            value={extras.aimPoint}
            disabled={busy || extras.aimPoint == null}
            onSelect={onAimPoint}
          />
        </Row>
      </Group>
    </div>
  );
}

export function SoundLightingTab({
  extras,
  busy,
  onVolume,
  onMute,
  onToggleLighting,
  onLightingEffect,
  onLightingColour,
}: TabProps) {
  if (!extras) return <Unavailable />;
  const muted = extras.muted === true;

  return (
    <div className="space-y-3">
      <div className="flex gap-2.5">
        <LevelCapsule
          label="Volume"
          name="Volume"
          icon={<Volume2 className={ICON} />}
          value={extras.volume}
          max={100}
          disabled={busy}
          onChange={onVolume}
        />
        <button
          type="button"
          disabled={busy || extras.muted == null}
          aria-pressed={muted}
          onClick={() => onMute(!muted)}
          style={{
            background: muted ? "var(--accent-warm)" : "var(--surface-elevated)",
            borderColor: "var(--border-subtle)",
            color: muted ? "#1a1612" : "var(--text-primary)",
          }}
          className="h-11 w-32 shrink-0 rounded-full border flex items-center justify-center gap-2 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
        >
          {muted ? <VolumeX className={ICON} /> : <Volume2 className={ICON} />}
          <span>{muted ? "Muted" : "Mute"}</span>
        </button>
      </div>

      <LightingCapsule
        lighting={extras.lighting}
        busy={busy}
        onToggle={onToggleLighting}
      />
      {extras.lighting && (
        <LightingDrawer
          lighting={extras.lighting}
          busy={busy}
          onEffect={onLightingEffect}
          onColour={onLightingColour}
        />
      )}
    </div>
  );
}
