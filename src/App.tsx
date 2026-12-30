import { useCallback, useEffect, useRef, useState } from "react";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { api } from "./api";
import type {
  AppConfig,
  AppSnapshot,
  InputAlias,
  Layout,
  LightingEffect,
  MonitorExtras,
  MonitorStatus,
  PaneChannel,
  Preset,
  SourceCode,
} from "./types";
import { FlyoutView } from "./views/FlyoutView";
import { MainView } from "./views/MainView";

const SAFETY_COUNTDOWN_SECS = 15;

const EMPTY_SNAPSHOT: AppSnapshot = {
  status: null,
  extras: null,
  transport: {
    kind: "DISCONNECTED",
    detail: "Initializing…",
    hardwareId: null,
    confirmsWrites: true,
  },
  config: {
    presets: [],
    inputAliases: {
      DP: { name: "DisplayPort", icon: "monitor", color: "#38bdf8" },
      HDMI1: { name: "HDMI 1", icon: "laptop", color: "#a78bfa" },
      HDMI2: { name: "HDMI 2", icon: "gamepad", color: "#34d399" },
      HDMI3: { name: "HDMI 3", icon: "tv", color: "#fb923c" },
    },
    enableSafetyCountdown: true,
    closeToTray: true,
    theme: "dark",
    ddcutilPath: "ddcutil",
    betterdisplaycliPath: "betterdisplaycli",
    checkUpdates: true,
  },
  lastError: null,
  busy: true,
  busyStep: "Connecting to G95NC…",
};

type ModeLevels = Pick<
  MonitorExtras,
  "brightness" | "contrast" | "sharpness" | "redGain" | "greenGain" | "blueGain" | "blackEqualizer"
>;

export function App() {
  const mode =
    new URLSearchParams(window.location.search).get("mode") === "flyout"
      ? "flyout"
      : "main";

  const [snapshot, setSnapshot] = useState<AppSnapshot>(EMPTY_SNAPSHOT);
  const [progressStep, setProgressStep] = useState<string | null>(null);
  const [safetySeconds, setSafetySeconds] = useState<number | null>(null);
  const revertTargetRef = useRef<MonitorStatus | null>(null);
  const keepSafety = useCallback(() => {
    revertTargetRef.current = null;
    setSafetySeconds(null);
  }, []);
  const [levelsPending, setLevelsPending] = useState(false);
  // A layout, input or preset change can take several seconds. Show it as busy at once and
  // ignore further clicks until it finishes, instead of queueing a second run.
  const opRunning = useRef(false);
  const startOp = (step: string) => {
    if (opRunning.current) return false;
    opRunning.current = true;
    setSnapshot((prev) => ({ ...prev, busy: true, busyStep: step }));
    return true;
  };
  const endOp = () => {
    opRunning.current = false;
  };
  const modeLevelsRef = useRef<Record<number, ModeLevels>>({});

  useEffect(() => {
    const ex = snapshot.extras;
    if (!ex || ex.pictureMode == null || levelsPending) return;
    modeLevelsRef.current[ex.pictureMode] = {
      brightness: ex.brightness,
      contrast: ex.contrast,
      sharpness: ex.sharpness,
      redGain: ex.redGain,
      greenGain: ex.greenGain,
      blueGain: ex.blueGain,
      blackEqualizer: ex.blackEqualizer,
    };
  }, [snapshot.extras, levelsPending]);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-theme",
      snapshot.config.theme === "light" ? "light" : "dark"
    );
  }, [snapshot.config.theme]);

  useEffect(() => {
    void api.getSnapshot().then(setSnapshot).catch(() => {});

    const unsubs: (() => void)[] = [];
    void api.onStateUpdated((snap) => setSnapshot(snap)).then((u) => unsubs.push(u));
    void api
      .onOperationProgress((p) => {
        setProgressStep(p.busy ? p.step : null);
      })
      .then((u) => unsubs.push(u));
    void api.onPresetApplying(keepSafety).then((u) => unsubs.push(u));
    void api
      .onFlyoutOpened(() => {
        if (mode === "flyout") {
          void api.getSnapshot().then(setSnapshot);
        }
      })
      .then((u) => unsubs.push(u));

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [mode, keepSafety]);

  const handleRevertSafety = useCallback(() => {
    const prev = revertTargetRef.current;
    revertTargetRef.current = null;
    setSafetySeconds(null);
    if (prev) {
      void api.revertStatus(prev).then(setSnapshot).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (safetySeconds === null) return;
    if (safetySeconds <= 0) {
      handleRevertSafety();
      return;
    }
    const timer = setTimeout(() => {
      setSafetySeconds((s) => (s === null ? null : s - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [safetySeconds, handleRevertSafety]);

  const armSafety = (prevStatus: MonitorStatus | null) => {
    if (snapshot.config.enableSafetyCountdown && prevStatus) {
      revertTargetRef.current = prevStatus;
      setSafetySeconds(SAFETY_COUNTDOWN_SECS);
      // The change may have finished long after the click, so bring the countdown into view.
      const win = getCurrentWindow();
      void win
        .unminimize()
        .then(() => win.show())
        .then(() => win.setFocus())
        .catch(() => {});
      void win.requestUserAttention(UserAttentionType.Informational).catch(() => {});
    }
  };

  const handleRefresh = (rediscover = false) => {
    void api.refreshMonitor(rediscover).then(setSnapshot).catch(() => {});
  };

  const handleSelectLayout = (layout: Layout) => {
    const prev = snapshot.status;
    if (!startOp("Switching layout…")) return;
    void api
      .setLayout(layout)
      .then((snap) => {
        setSnapshot(snap);
        armSafety(prev);
      })
      .catch(() => {})
      .finally(endOp);
  };

  const handleSelectPaneSource = (channel: PaneChannel, source: SourceCode) => {
    const prev = snapshot.status;
    if (!startOp("Switching input…")) return;
    void api
      .setPaneSource(channel, source)
      .then((snap) => {
        setSnapshot(snap);
        armSafety(prev);
      })
      .catch(() => {})
      .finally(endOp);
  };

  const handleSelectMainSource = (source: SourceCode) => {
    const prev = snapshot.status;
    if (!startOp("Switching input…")) return;
    void api
      .setMainSource(source)
      .then((snap) => {
        setSnapshot(snap);
        armSafety(prev);
      })
      .catch(() => {})
      .finally(endOp);
  };

  const handlePipInset = (change: { size?: number; position?: number }) => {
    void api.setPipInset(change).then(setSnapshot).catch(() => {});
  };

  const handleSwapPanes = () => {
    void api.swapPanes().then(setSnapshot).catch(() => {});
  };

  const handleSelectAudio = (audioIndex: number) => {
    void api.setAudioSource(audioIndex).then(setSnapshot).catch(() => {});
  };

  const handleApplyPreset = (presetId: string) => {
    const prev = snapshot.status;
    const name = snapshot.config.presets.find((p) => p.id === presetId)?.name ?? "preset";
    if (!startOp(`Applying '${name}'…`)) return;
    void api
      .applyPreset(presetId)
      .then((snap) => {
        setSnapshot(snap);
        const applied = snap.config.presets.find((p) => p.id === presetId);
        const rt = applied?.settings?.responseTime;
        if (rt != null && applied?.settings.adaptiveSync !== true) {
          setResponseTime(rt);
        }
        if (applied?.askToKeep !== false) armSafety(prev);
      })
      .catch(() => {})
      .finally(endOp);
  };

  const levelHandler =
    (write: (value: number) => Promise<AppSnapshot>) => async (value: number) => {
      try {
        setSnapshot(await write(value));
      } catch {
        // surfaced through the snapshot's error
      }
    };
  const handleBrightness = levelHandler(api.setBrightness);
  const handleContrast = levelHandler(api.setContrast);
  const handleVolume = levelHandler(api.setVolume);
  const handleSharpness = levelHandler(api.setSharpness);
  const handleColourGain = (channel: "red" | "green" | "blue") =>
    levelHandler((value) => api.setColourGain(channel, value));
  const handlePictureMode = (mode: number) => {
    setLevelsPending(true);
    setSnapshot((prev) =>
      prev.extras
        ? {
            ...prev,
            extras: {
              ...prev.extras,
              ...modeLevelsRef.current[mode],
              pictureMode: mode,
            },
          }
        : prev
    );
    void api
      .setPictureMode(mode)
      .then(setSnapshot)
      .catch(() => {})
      .finally(() => setLevelsPending(false));
  };
  const handleBlackEqualizer = levelHandler(api.setBlackEqualizer);
  const handleColourTone = (tone: number) => {
    void api.setColourTone(tone).then(setSnapshot).catch(() => {});
  };
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const handleResponseTime = (value: number) => {
    void api
      .setResponseTime(value)
      .then(() => setResponseTime(value))
      .catch(() => {});
  };
  const handleAimPoint = (value: number) => {
    void api.setAimPoint(value).then(setSnapshot).catch(() => {});
  };
  const handleScreenSize = (value: number) => {
    void api.setScreenSize(value).then(setSnapshot).catch(() => {});
  };
  const handleEyeSaver = (level: number) => {
    void api.setEyeSaver(level).then(setSnapshot).catch(() => {});
  };
  const handleAdaptiveSync = (on: boolean) => {
    void api.setAdaptiveSync(on).then(setSnapshot).catch(() => {});
  };
  const handleMute = (muted: boolean) => {
    void api.setMuted(muted).then(setSnapshot).catch(() => {});
  };

  const handleToggleLighting = (on: boolean) => {
    void api.setLightingOn(on).then(setSnapshot).catch(() => {});
  };

  const handleLightingEffect = (effect: LightingEffect) => {
    void api.setLightingEffect(effect).then(setSnapshot).catch(() => {});
  };

  const handleLightingColour = (colour: number) => {
    void api.setLightingColour(colour).then(setSnapshot).catch(() => {});
  };

  const handleSavePreset = (preset: Preset) => {
    void api.savePreset(preset).then(setSnapshot).catch(() => {});
  };

  const handleDeletePreset = (id: string) => {
    void api.deletePreset(id).then(setSnapshot).catch(() => {});
  };

  const handleUpdateAliases = (aliases: Record<SourceCode, InputAlias>) => {
    void api.updateInputAliases(aliases).then(setSnapshot).catch(() => {});
  };

  const handleSaveSettings = (cfg: AppConfig) => {
    void api.saveSettings(cfg).then(setSnapshot).catch(() => {});
  };

  const handleClearError = () => {
    void api.clearError();
  };

  if (mode === "flyout") {
    return (
      <FlyoutView
        snapshot={snapshot}
        progressStep={progressStep}
        safetySeconds={safetySeconds}
        onRefresh={() => handleRefresh(true)}
        onOpenMain={() => void api.openMainWindow()}
        onSelectLayout={handleSelectLayout}
        onSelectPaneSource={handleSelectPaneSource}
        onSelectMainSource={handleSelectMainSource}
        onSelectAudio={handleSelectAudio}
        onApplyPreset={handleApplyPreset}
        onBrightness={handleBrightness}
        onContrast={handleContrast}
        onToggleLighting={handleToggleLighting}
        onKeepSafety={keepSafety}
        onRevertSafety={handleRevertSafety}
        onClearError={handleClearError}
      />
    );
  }

  return (
    <MainView
      snapshot={snapshot}
      progressStep={progressStep}
      safetySeconds={safetySeconds}
      onRefresh={handleRefresh}
      onSelectLayout={handleSelectLayout}
      onSelectPaneSource={handleSelectPaneSource}
      onSelectMainSource={handleSelectMainSource}
      onSelectAudio={handleSelectAudio}
      onApplyPreset={handleApplyPreset}
      onSavePreset={handleSavePreset}
      onDeletePreset={handleDeletePreset}
      onBrightness={handleBrightness}
      onContrast={handleContrast}
      onSwapPanes={handleSwapPanes}
      onPipInset={handlePipInset}
      onVolume={handleVolume}
      onSharpness={handleSharpness}
      onColourGain={handleColourGain}
      onMute={handleMute}
      onBlackEqualizer={handleBlackEqualizer}
      onEyeSaver={handleEyeSaver}
      onAimPoint={handleAimPoint}
      responseTime={responseTime}
      onResponseTime={handleResponseTime}
      onScreenSize={handleScreenSize}
      onColourTone={handleColourTone}
      onAdaptiveSync={handleAdaptiveSync}
      onPictureMode={handlePictureMode}
      levelsPending={levelsPending}
      onToggleLighting={handleToggleLighting}
      onLightingEffect={handleLightingEffect}
      onLightingColour={handleLightingColour}
      onUpdateAliases={handleUpdateAliases}
      onSaveSettings={handleSaveSettings}
      onKeepSafety={keepSafety}
      onRevertSafety={handleRevertSafety}
      onClearError={handleClearError}
    />
  );
}
