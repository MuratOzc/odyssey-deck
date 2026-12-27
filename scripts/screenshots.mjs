import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const PORT = 9333;
const OUT = process.argv[2];
const ONLY = process.argv[3] ? process.argv[3].split(",") : null;
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  for (let i = 0; i < 240; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const main = list.find((t) => t.url.includes("mode=main"));
      const flyout = list.find((t) => t.url.includes("mode=flyout"));
      if (main && flyout) return { main, flyout };
    } catch {}
    await sleep(1000);
  }
  throw new Error("debug port never came up");
}

function connect(target) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    let id = 0;
    const pending = new Map();
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
      }
    };
    ws.onerror = (e) => reject(e);
    ws.onopen = () =>
      resolve({
        send(method, params = {}, timeout = 20000) {
          const myId = ++id;
          return new Promise((res, rej) => {
            pending.set(myId, { res, rej });
            ws.send(JSON.stringify({ id: myId, method, params }));
            setTimeout(() => {
              if (pending.has(myId)) {
                pending.delete(myId);
                rej(new Error(`timeout: ${method}`));
              }
            }, timeout);
          });
        },
        async eval(expression) {
          const r = await this.send("Runtime.evaluate", {
            expression,
            awaitPromise: true,
            returnByValue: true,
          });
          if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
          return r.result.value;
        },
        close: () => ws.close(),
      });
  });
}

const aliases = {
  DP: { name: "Gaming PC", icon: "monitor", color: "#38bdf8" },
  HDMI1: { name: "MacBook", icon: "laptop", color: "#a78bfa" },
  HDMI2: { name: "PS5", icon: "gamepad", color: "#34d399" },
  HDMI3: { name: "Work Laptop", icon: "tv", color: "#fb923c" },
};

const presets = [
  {
    id: "demo-1",
    name: "Work — PC + MacBook",
    layout: "PBP2_LARGE_LEFT",
    paneSources: { PANE1: "DP", PANE2: "HDMI1" },
    audioSource: 0,
    brightness: 30,
    lighting: null,
    hotkey: "Ctrl+Alt+1",
    settings: {},
    askToKeep: true,
    accent: "#e6a96c",
  },
  {
    id: "demo-2",
    name: "Gaming — Full Screen 240 Hz",
    layout: "OFF",
    paneSources: { PANE1: "DP" },
    audioSource: null,
    brightness: 50,
    lighting: { on: true, effect: "COMET", colour: 3 },
    hotkey: "Ctrl+Alt+2",
    settings: { pictureMode: 6, contrast: 42, sharpness: 12, adaptiveSync: true, blackEqualizer: 7, aimPoint: 2 },
    askToKeep: true,
    accent: "#e6a96c",
  },
  {
    id: "demo-3",
    name: "Three Up — Mac, PC, PS5",
    layout: "PBP3_25_50_25",
    paneSources: { PANE1: "HDMI1", PANE2: "DP", PANE3: "HDMI2" },
    audioSource: 1,
    brightness: null,
    lighting: null,
    hotkey: "Ctrl+Alt+3",
    settings: {},
    askToKeep: true,
    accent: "#e6a96c",
  },
  {
    id: "demo-4",
    name: "Console Night",
    layout: "PIP",
    paneSources: { PANE1: "HDMI2", PANE2: "DP" },
    audioSource: 0,
    brightness: 12,
    lighting: { on: false, effect: null, colour: null },
    hotkey: null,
    settings: {},
    askToKeep: true,
    accent: "#e6a96c",
  },
];

const STATES = {
  single: {
    layout: "OFF",
    layoutStatusRaw: 0x3902,
    pipBits: 0,
    paneSources: { PANE1: "DP" },
    audioSource: 0,
    mainInputSource: 0x0f,
    rememberedLayout: "PBP2_LARGE_LEFT",
  },
  twoWay: {
    layout: "PBP2_LARGE_LEFT",
    layoutStatusRaw: 0x3903,
    pipBits: 0,
    paneSources: { PANE1: "DP", PANE2: "HDMI1" },
    audioSource: 0,
    mainInputSource: 0x0f,
    rememberedLayout: "PBP2_LARGE_LEFT",
  },
  threeWay: {
    layout: "PBP3_25_50_25",
    layoutStatusRaw: 0x390b,
    pipBits: 0,
    paneSources: { PANE1: "HDMI1", PANE2: "DP", PANE3: "HDMI2" },
    audioSource: 1,
    mainInputSource: 0x0f,
    rememberedLayout: "PBP3_25_50_25",
  },
};

function demo(real, { theme, state, lighting, brightness }) {
  return {
    ...real,
    status: STATES[state],
    extras: { brightness, contrast: 38, volume: 24, muted: false, pictureMode: state === "single" ? 8 : null, colourTone: 1, aimPoint: 0, screenSize: 1, blackEqualizer: 5, eyeSaver: 0, adaptiveSync: true, sharpness: 10, redGain: 50, greenGain: 50, blueGain: 50, lighting },
    transport: { kind: "DXVA2", detail: "Demo", hardwareId: "SAM73CF", confirmsWrites: true },
    config: {
      presets,
      inputAliases: aliases,
      enableSafetyCountdown: true,
      closeToTray: true,
      theme,
      ddcutilPath: "ddcutil",
      betterdisplaycliPath: "betterdisplaycli",
      checkUpdates: false,
    },
    lastError: null,
    busy: false,
    busyStep: null,
  };
}

const { main, flyout } = await targets();
const m = await connect(main);

let real;
for (let i = 0; i < 90; i++) {
  real = await m.eval(`window.__TAURI_INTERNALS__.invoke('get_snapshot')`);
  if (!real.busy) break;
  await sleep(1000);
}

const emit = (c, snap) =>
  c.eval(
    `window.__TAURI_INTERNALS__.invoke('plugin:event|emit', { event: 'state-updated', payload: ${JSON.stringify(snap)} })`
  );

const showsDemo = (c) => c.eval(`document.body.innerText.includes("Gaming PC")`);

async function shot(c, name, width, height) {
  await c.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  await c.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: false });
  await sleep(700);
  if (!(await showsDemo(c))) throw new Error(`${name}: live data on screen, not the demo state`);
  const { data } = await c.send("Page.captureScreenshot", { format: "png" }, 30000);
  writeFileSync(join(OUT, name), Buffer.from(data, "base64"));
  console.log("wrote", name, width, height);
}

const want = (n) => !ONLY || ONLY.includes(n);
const click = (c, js) => c.eval(`(() => { const el = ${js}; if (!el) return false; el.click(); return true; })()`);
const fitHeight = async (c) => {
  await c.send("Emulation.setDeviceMetricsOverride", { width: 680, height: 400, deviceScaleFactor: 2, mobile: false });
  await sleep(300);
  return fitHeightRaw(c);
};
const fitHeightRaw = (c) =>
  c.eval(`(() => { const el = document.querySelector('main'); return Math.ceil(el.scrollHeight + 64); })()`);

const amber = { source: "MANUAL", effect: "STATIC", colour: 3 };
const dark = demo(real, { theme: "dark", state: "twoWay", lighting: amber, brightness: 18 });
const single = demo(real, { theme: "dark", state: "single", lighting: amber, brightness: 32 });
const light = demo(real, { theme: "light", state: "threeWay", lighting: { source: "MANUAL", effect: "AURORA", colour: null }, brightness: 30 });

const TAB_KEY = "odyssey-deck.tab";
const savedTab = await m.eval(`localStorage.getItem(${JSON.stringify(TAB_KEY)})`);
const tab = async (label) => {
  await click(m, `[...document.querySelectorAll('[role=tab]')].find(b => b.textContent === ${JSON.stringify(label)})`);
  await sleep(300);
};
const mainShot = async (name, snap, label) => {
  if (!want(name)) return;
  await emit(m, snap);
  await sleep(400);
  await tab(label);
  await shot(m, `${name}.png`, 680, Math.max(740, await fitHeight(m)));
};

try {
  await mainShot("main-dark", dark, "Presets");
  await mainShot("picture-dark", single, "Picture");
  await mainShot("game-dark", single, "Game");
  await mainShot("lighting-dark", single, "Sound & Lighting");
  await mainShot("main-light", light, "Picture");
  if (want("preset")) {
    await emit(m, single);
    await sleep(300);
    await tab("Presets");
    console.log("edit preset:", await click(m, `document.querySelectorAll('button[title="Edit preset"]')[1]`));
    await sleep(500);
    await shot(m, "preset-editor-dark.png", 680, 1200);
    await m.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  }
  if (want("settings")) {
    await m.send("Page.reload");
    await sleep(2500);
    await emit(m, dark);
    await sleep(400);
    console.log("open settings:", await click(m, `document.querySelector('button[title^="Settings"]')`));
    await sleep(400);
    console.log("inputs tab:", await click(m, `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Inputs')`));
    await sleep(400);
    await shot(m, "inputs-dark.png", 680, 740);
  }
  if (want("flyout")) {
    const f = await connect(flyout);
    await emit(f, dark);
    await sleep(500);
    await shot(f, "flyout-dark.png", 356, 540);
    await emit(f, light);
    await sleep(500);
    await shot(f, "flyout-light.png", 356, 540);
    await f.send("Emulation.clearDeviceMetricsOverride");
    f.close();
  }
} finally {
  await m.send("Emulation.clearDeviceMetricsOverride").catch(() => {});
  await m
    .eval(
      savedTab === null
        ? `localStorage.removeItem(${JSON.stringify(TAB_KEY)})`
        : `localStorage.setItem(${JSON.stringify(TAB_KEY)}, ${JSON.stringify(savedTab)})`
    )
    .catch(() => {});
  await m.send("Page.reload").catch(() => {});
  m.close();
}
