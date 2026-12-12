import { useEffect, useState } from "react";
import { Check, Copy, FlaskConical, Loader2, Moon, Sun, X } from "lucide-react";
import { api } from "../api";
import {
  ALL_SOURCES,
  SOURCE_PORT_LABEL,
  type AppConfig,
  type InputAlias,
  type SourceCode,
  type TransportInfo,
  type VcpDebugEntry,
} from "../types";
import type { Updater } from "../updater";
import { PortGlyph } from "./PortGlyph";

type SheetTab = "general" | "inputs" | "lab";

interface SettingsSheetProps {
  config: AppConfig;
  transport: TransportInfo;
  busy: boolean;
  updater: Updater;
  onClose: () => void;
  onSaveSettings: (cfg: AppConfig) => void;
  onUpdateAliases: (aliases: Record<SourceCode, InputAlias>) => void;
}

export function SettingsSheet({
  config,
  transport,
  busy,
  updater,
  onClose,
  onSaveSettings,
  onUpdateAliases,
}: SettingsSheetProps) {
  const [tab, setTab] = useState<SheetTab>("general");
  const [aliases, setAliases] = useState(config.inputAliases);
  const [aliasesDirty, setAliasesDirty] = useState(false);
  const [autostart, setAutostart] = useState(false);
  const [debugEntries, setDebugEntries] = useState<VcpDebugEntry[] | null>(null);
  const [previousEntries, setPreviousEntries] = useState<VcpDebugEntry[] | null>(
    null
  );
  const previousHex = (code: string) =>
    previousEntries?.find((e) => e.code === code)?.hex ?? null;
  const changed = (row: VcpDebugEntry) =>
    previousEntries !== null && previousHex(row.code) !== row.hex;
  const [scanning, setScanning] = useState(false);
  const [copied, setCopied] = useState(false);

  const update = updater.state;
  const updateStatus =
    update.phase === "checking"
      ? "Checking…"
      : update.phase === "current"
      ? "You have the latest version"
      : update.phase === "available"
      ? `Version ${update.version} is available`
      : update.phase === "downloading"
      ? `Downloading version ${update.version}${
          update.percent !== null ? ` — ${update.percent}%` : "…"
        }`
      : update.phase === "error"
      ? `Couldn't check for updates: ${update.message}`
      : "Updates come from the project's GitHub releases";

  useEffect(() => {
    setAliases(config.inputAliases);
    setAliasesDirty(false);
  }, [config.inputAliases]);

  useEffect(() => {
    void api.getAutostart().then(setAutostart);
  }, []);

  const handleScan = async () => {
    setScanning(true);
    try {
      const entries = await api.probeDebugVcps();
      setPreviousEntries(debugEntries);
      setDebugEntries(entries);
    } finally {
      setScanning(false);
    }
  };

  const handleCopy = async () => {
    if (!debugEntries) return;
    const text = [
      `Odyssey Deck Diagnostics`,
      `Transport: ${transport.kind} (${transport.detail})`,
      `Hardware ID: ${transport.hardwareId ?? "N/A"}`,
      `---`,
      ...debugEntries.map(
        (e) =>
          `${e.code}  ${e.label.padEnd(28)}  ${e.hex ?? "----"}  max ${
            e.max != null ? e.max : "-"
          }  ${changed(e) ? `was ${previousHex(e.code) ?? "----"}  ` : ""}${
            e.note ?? ""
          }`
      ),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      style={{ background: "var(--surface-scrim)" }}
      className="fixed inset-0 z-50 flex items-center justify-center backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface-popover)",
          borderColor: "var(--border-strong)",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.55)",
        }}
        className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border overflow-hidden"
      >
        {/* Header + Segmented Tabs */}
        <div
          style={{ borderColor: "var(--border-subtle)" }}
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
        >
          <div
            style={{ background: "var(--surface-elevated)" }}
            className="inline-flex p-1 rounded-xl gap-1"
          >
            {(
              [
                ["general", "General"],
                ["inputs", "Inputs"],
                ["lab", "Protocol Lab"],
              ] as [SheetTab, string][]
            ).map(([id, label]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  style={{
                    background: active ? "var(--inv-bg)" : "transparent",
                    color: active ? "var(--inv-text)" : "var(--text-secondary)",
                  }}
                  className="px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                >
                  {label}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ color: "var(--text-muted)" }}
            className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === "general" && (
            <div className="space-y-4">
              {/* Theme Polarity */}
              <div
                style={{
                  background: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border px-4 py-3 flex items-center justify-between"
              >
                <div>
                  <div
                    style={{ color: "var(--text-primary)" }}
                    className="text-xs font-medium"
                  >
                    Appearance
                  </div>
                  <div
                    style={{ color: "var(--text-muted)" }}
                    className="text-[11px]"
                  >
                    Switch between smoked dark and studio light
                  </div>
                </div>
                <div
                  style={{ background: "var(--surface-control)" }}
                  className="inline-flex p-0.5 rounded-lg gap-0.5"
                >
                  {(
                    [
                      ["dark", "Dark", <Moon key="d" className="w-3 h-3" />],
                      ["light", "Light", <Sun key="l" className="w-3 h-3" />],
                    ] as const
                  ).map(([mode, label, icon]) => {
                    const active = config.theme === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          onSaveSettings({ ...config, theme: mode })
                        }
                        style={{
                          background: active ? "var(--inv-bg)" : "transparent",
                          color: active
                            ? "var(--inv-text)"
                            : "var(--text-secondary)",
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                      >
                        {icon}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div
                style={{
                  background: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border divide-y divide-[var(--border-subtle)]"
              >
                <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                  <div>
                    <div
                      style={{ color: "var(--text-primary)" }}
                      className="text-xs font-medium"
                    >
                      Safe Mode (15s auto-revert)
                    </div>
                    <div
                      style={{ color: "var(--text-muted)" }}
                      className="text-[11px]"
                    >
                      Reverts layout or input changes if unconfirmed
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.enableSafetyCountdown}
                    onChange={(e) =>
                      onSaveSettings({
                        ...config,
                        enableSafetyCountdown: e.target.checked,
                      })
                    }
                  />
                </label>

                <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                  <div>
                    <div
                      style={{ color: "var(--text-primary)" }}
                      className="text-xs font-medium"
                    >
                      Close to System Tray
                    </div>
                    <div
                      style={{ color: "var(--text-muted)" }}
                      className="text-[11px]"
                    >
                      Keep quick flyout and global hotkeys active
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.closeToTray}
                    onChange={(e) =>
                      onSaveSettings({
                        ...config,
                        closeToTray: e.target.checked,
                      })
                    }
                  />
                </label>

                <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                  <div>
                    <div
                      style={{ color: "var(--text-primary)" }}
                      className="text-xs font-medium"
                    >
                      Start at Login
                    </div>
                    <div
                      style={{ color: "var(--text-muted)" }}
                      className="text-[11px]"
                    >
                      Start quietly in the system tray / menu bar
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={autostart}
                    onChange={async (e) => {
                      const next = await api.setAutostart(e.target.checked);
                      setAutostart(next);
                    }}
                  />
                </label>
              </div>

              {/* Updates */}
              <div
                style={{
                  background: "var(--surface-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                className="rounded-xl border divide-y divide-[var(--border-subtle)]"
              >
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div
                      style={{ color: "var(--text-primary)" }}
                      className="text-xs font-medium"
                    >
                      Odyssey Deck {updater.currentVersion ?? ""}
                    </div>
                    <div
                      style={{
                        color:
                          update.phase === "error"
                            ? "var(--status-err)"
                            : "var(--text-muted)",
                      }}
                      className="text-[11px] select-text break-words"
                    >
                      {updateStatus}
                    </div>
                  </div>
                  {update.phase === "available" ? (
                    <button
                      type="button"
                      onClick={updater.install}
                      style={{
                        background: "var(--inv-bg)",
                        color: "var(--inv-text)",
                      }}
                      className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Install and restart
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={
                        update.phase === "checking" ||
                        update.phase === "downloading"
                      }
                      onClick={updater.checkNow}
                      style={{
                        background: "var(--surface-control)",
                        color: "var(--text-primary)",
                      }}
                      className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45"
                    >
                      Check for updates
                    </button>
                  )}
                </div>

                <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                  <div>
                    <div
                      style={{ color: "var(--text-primary)" }}
                      className="text-xs font-medium"
                    >
                      Check Automatically
                    </div>
                    <div
                      style={{ color: "var(--text-muted)" }}
                      className="text-[11px]"
                    >
                      Look for a new version when the app starts
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={config.checkUpdates}
                    onChange={(e) =>
                      onSaveSettings({
                        ...config,
                        checkUpdates: e.target.checked,
                      })
                    }
                  />
                </label>
              </div>

              <div
                style={{ color: "var(--text-muted)" }}
                className="text-[11px] flex items-center justify-between px-1"
              >
                <span>Connection: {transport.detail}</span>
                <span>FW 1009.2+</span>
              </div>
            </div>
          )}

          {tab === "inputs" && (
            <div className="space-y-3">
              <p
                style={{ color: "var(--text-secondary)" }}
                className="text-xs"
              >
                Name each physical port after the device plugged into it.
              </p>
              <div className="space-y-2">
                {ALL_SOURCES.map((src) => (
                  <div
                    key={src}
                    style={{
                      background: "var(--surface-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                    className="rounded-xl border px-3.5 py-2.5 flex items-center gap-3"
                  >
                    <div
                      style={{ color: "var(--text-secondary)" }}
                      className="flex items-center gap-2 w-24 shrink-0 text-xs font-medium"
                    >
                      <PortGlyph source={src} className="w-4 h-4" />
                      <span>{SOURCE_PORT_LABEL[src]}</span>
                    </div>
                    <input
                      type="text"
                      value={aliases[src].name}
                      onChange={(e) => {
                        setAliases({
                          ...aliases,
                          [src]: { ...aliases[src], name: e.target.value },
                        });
                        setAliasesDirty(true);
                      }}
                      style={{
                        background: "var(--surface-control)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                      className="flex-1 rounded-lg border px-3 py-1.5 text-xs focus:outline-none"
                    />
                  </div>
                ))}
              </div>
              {aliasesDirty && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => onUpdateAliases(aliases)}
                    style={{
                      background: "var(--inv-bg)",
                      color: "var(--inv-text)",
                    }}
                    className="px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    Save Device Names
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === "lab" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p
                  style={{ color: "var(--text-secondary)" }}
                  className="text-xs"
                >
                  Read-only scan of every code the monitor answers. Scan again after changing a setting in the monitor menu and the codes that moved are highlighted.
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  {debugEntries && (
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      style={{
                        background: "var(--surface-control)",
                        color: "var(--text-primary)",
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy || scanning}
                    onClick={() => void handleScan()}
                    style={{
                      background: "var(--inv-bg)",
                      color: "var(--inv-text)",
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    {scanning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FlaskConical className="w-3.5 h-3.5" />
                    )}
                    <span>{scanning ? "Scanning…" : "Scan VCPs"}</span>
                  </button>
                </div>
              </div>

              {debugEntries && (
                <div
                  style={{
                    background: "var(--surface-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                  className="rounded-xl border overflow-hidden"
                >
                  <table className="w-full text-left text-[11px] font-mono tabular-nums">
                    <thead>
                      <tr
                        style={{
                          color: "var(--text-muted)",
                          borderColor: "var(--border-subtle)",
                        }}
                        className="border-b"
                      >
                        <th className="px-3 py-2">VCP</th>
                        <th className="px-3 py-2 font-sans">Register</th>
                        <th className="px-3 py-2">Hex</th>
                        <th className="px-3 py-2">Max</th>
                        <th className="px-3 py-2">Decoded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] select-text">
                      {debugEntries.map((row) => (
                        <tr
                          key={row.code}
                          style={
                            changed(row)
                              ? { background: "var(--accent-warm-soft)" }
                              : undefined
                          }
                        >
                          <td
                            style={{ color: "var(--text-primary)" }}
                            className="px-3 py-1.5 font-semibold"
                          >
                            {row.code}
                          </td>
                          <td
                            style={{ color: "var(--text-secondary)" }}
                            className="px-3 py-1.5 font-sans"
                          >
                            {row.label}
                          </td>
                          <td
                            style={{ color: "var(--text-primary)" }}
                            className="px-3 py-1.5"
                          >
                            {row.hex ?? "—"}
                          </td>
                          <td
                            style={{ color: "var(--text-muted)" }}
                            className="px-3 py-1.5"
                          >
                            {row.max ?? ""}
                          </td>
                          <td
                            style={{ color: "var(--text-muted)" }}
                            className="px-3 py-1.5"
                          >
                            {changed(row)
                              ? `was ${previousHex(row.code) ?? "—"}${
                                  row.note ? " · " : ""
                                }`
                              : ""}
                            {row.note ?? ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
