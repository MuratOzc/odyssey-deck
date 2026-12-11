import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

const AUTO_CHECK_DELAY_MS = 8000;

export type UpdateState =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "current" }
  | { phase: "available"; version: string }
  | { phase: "downloading"; version: string; percent: number | null }
  | { phase: "error"; message: string };

export interface Updater {
  currentVersion: string | null;
  state: UpdateState;
  checkNow: () => void;
  install: () => void;
}

export function useUpdater(autoCheck: boolean): Updater {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [state, setState] = useState<UpdateState>({ phase: "idle" });
  const pending = useRef<Update | null>(null);
  const autoChecked = useRef(false);

  useEffect(() => {
    void getVersion().then(setCurrentVersion).catch(() => {});
  }, []);

  const runCheck = useCallback(async (silent: boolean) => {
    if (!silent) setState({ phase: "checking" });
    try {
      const update = await check();
      if (update) {
        pending.current = update;
        setState({ phase: "available", version: update.version });
      } else if (!silent) {
        setState({ phase: "current" });
      }
    } catch (e) {
      if (!silent) setState({ phase: "error", message: String(e) });
    }
  }, []);

  useEffect(() => {
    if (!autoCheck || autoChecked.current) return;
    const timer = setTimeout(() => {
      autoChecked.current = true;
      void runCheck(true);
    }, AUTO_CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoCheck, runCheck]);

  const install = useCallback(() => {
    const update = pending.current;
    if (!update) return;
    const version = update.version;
    let total: number | null = null;
    let received = 0;
    setState({ phase: "downloading", version, percent: null });
    update
      .downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? null;
        } else if (event.event === "Progress") {
          received += event.data.chunkLength;
          setState({
            phase: "downloading",
            version,
            percent: total ? Math.min(100, Math.round((received / total) * 100)) : null,
          });
        }
      })
      .then(() => relaunch())
      .catch((e) => setState({ phase: "error", message: String(e) }));
  }, []);

  return {
    currentVersion,
    state,
    checkNow: () => void runCheck(false),
    install,
  };
}
