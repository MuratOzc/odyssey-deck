import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  enable as enableAutostart,
  disable as disableAutostart,
  isEnabled as isAutostartEnabled,
} from "@tauri-apps/plugin-autostart";
import type {
  AppConfig,
  AppSnapshot,
  InputAlias,
  Layout,
  LightingEffect,
  MonitorStatus,
  OperationProgress,
  PaneChannel,
  Preset,
  SourceCode,
  VcpDebugEntry,
} from "./types";

export const api = {
  getSnapshot: () => invoke<AppSnapshot>("get_snapshot"),
  refreshMonitor: (rediscover = false) =>
    invoke<AppSnapshot>("refresh_monitor", { rediscover }),
  setLayout: (layout: Layout) => invoke<AppSnapshot>("set_layout_cmd", { layout }),
  setPaneSource: (channel: PaneChannel, source: SourceCode) =>
    invoke<AppSnapshot>("set_pane_source_cmd", { channel, source }),
  setPipInset: (change: { size?: number; position?: number }) =>
    invoke<AppSnapshot>("set_pip_inset_cmd", {
      size: change.size ?? null,
      position: change.position ?? null,
    }),
  swapPanes: () => invoke<AppSnapshot>("swap_panes_cmd"),
  setMainSource: (source: SourceCode) =>
    invoke<AppSnapshot>("set_main_source_cmd", { source }),
  setAudioSource: (audioPane: number) =>
    invoke<AppSnapshot>("set_audio_source_cmd", { audioPane }),
  applyPreset: (presetId: string) =>
    invoke<AppSnapshot>("apply_preset_cmd", { presetId }),
  revertStatus: (previous: MonitorStatus) =>
    invoke<AppSnapshot>("revert_status_cmd", { previous }),
  setBrightness: (value: number) =>
    invoke<AppSnapshot>("set_brightness_cmd", { value }),
  setContrast: (value: number) =>
    invoke<AppSnapshot>("set_contrast_cmd", { value }),
  setVolume: (value: number) =>
    invoke<AppSnapshot>("set_volume_cmd", { value }),
  setSharpness: (value: number) =>
    invoke<AppSnapshot>("set_sharpness_cmd", { value }),
  setColourGain: (channel: "red" | "green" | "blue", value: number) =>
    invoke<AppSnapshot>("set_colour_gain_cmd", { channel, value }),
  setPictureMode: (mode: number) =>
    invoke<AppSnapshot>("set_picture_mode_cmd", { mode }),
  setBlackEqualizer: (value: number) =>
    invoke<AppSnapshot>("set_black_equalizer_cmd", { value }),
  setColourTone: (tone: number) =>
    invoke<AppSnapshot>("set_colour_tone_cmd", { tone }),
  setResponseTime: (value: number) =>
    invoke<void>("set_response_time_cmd", { value }),
  setAimPoint: (value: number) =>
    invoke<AppSnapshot>("set_aim_point_cmd", { value }),
  setScreenSize: (value: number) =>
    invoke<AppSnapshot>("set_screen_size_cmd", { value }),
  setEyeSaver: (level: number) =>
    invoke<AppSnapshot>("set_eye_saver_cmd", { level }),
  setAdaptiveSync: (on: boolean) =>
    invoke<AppSnapshot>("set_adaptive_sync_cmd", { on }),
  setMuted: (muted: boolean) =>
    invoke<AppSnapshot>("set_muted_cmd", { muted }),
  setLightingOn: (on: boolean) =>
    invoke<AppSnapshot>("set_lighting_on_cmd", { on }),
  setLightingEffect: (effect: LightingEffect) =>
    invoke<AppSnapshot>("set_lighting_effect_cmd", { effect }),
  setLightingColour: (colour: number) =>
    invoke<AppSnapshot>("set_lighting_colour_cmd", { colour }),
  savePreset: (preset: Preset) =>
    invoke<AppSnapshot>("save_preset_cmd", { preset }),
  deletePreset: (presetId: string) =>
    invoke<AppSnapshot>("delete_preset_cmd", { presetId }),
  reorderPresets: (ids: string[]) =>
    invoke<AppSnapshot>("reorder_presets_cmd", { ids }),
  updateInputAliases: (aliases: Record<SourceCode, InputAlias>) =>
    invoke<AppSnapshot>("update_input_aliases_cmd", { aliases }),
  saveSettings: (config: AppConfig) =>
    invoke<AppSnapshot>("save_settings_cmd", { config }),
  probeDebugVcps: () => invoke<VcpDebugEntry[]>("probe_debug_vcps_cmd"),
  openMainWindow: () => invoke<void>("open_main_window_cmd"),
  hideFlyout: () => invoke<void>("hide_flyout_cmd"),
  clearError: () => invoke<void>("clear_error_cmd"),

  getAutostart: async (): Promise<boolean> => {
    try {
      return await isAutostartEnabled();
    } catch {
      return false;
    }
  },
  setAutostart: async (enabled: boolean): Promise<boolean> => {
    try {
      if (enabled) await enableAutostart();
      else await disableAutostart();
      return await isAutostartEnabled();
    } catch {
      return false;
    }
  },

  onStateUpdated: (cb: (snap: AppSnapshot) => void): Promise<UnlistenFn> =>
    listen<AppSnapshot>("state-updated", (e) => cb(e.payload)),
  onOperationProgress: (cb: (p: OperationProgress) => void): Promise<UnlistenFn> =>
    listen<OperationProgress>("operation-progress", (e) => cb(e.payload)),
  onPresetApplying: (cb: () => void): Promise<UnlistenFn> =>
    listen("preset-applying", () => cb()),
  onFlyoutOpened: (cb: () => void): Promise<UnlistenFn> =>
    listen("flyout-opened", () => cb()),
};
