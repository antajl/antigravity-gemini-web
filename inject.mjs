import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BRIDGE_PORT = Number(process.env.GWA_PORT) || 18788;
const BRIDGE_BASE = `http://127.0.0.1:${BRIDGE_PORT}`;
const PORT_FILE = path.join(
  process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
  "Antigravity",
  "DevToolsActivePort"
);
const PID_FILE = path.join(__dirname, "data", "inject.pid");

const UI_ORDER = [
  "i18n.js",
  "state.js",
  "markdown.js",
  "context.js",
  "attachments.js",
  "menu.js",
  "thread.js",
  "enhancer.js",
  "usage.js",
  "usage-popover.js",
  "second-opinion.js",
  "toolbar.js",
  "boot.js",
];

export function buildBundle() {
  const css = [
    fs.readFileSync(path.join(__dirname, "ui", "styles.css"), "utf8"),
    fs.readFileSync(path.join(__dirname, "ui", "usage.css"), "utf8"),
    fs.readFileSync(path.join(__dirname, "ui", "responsive.css"), "utf8"),
  ].join("\n\n");
  const gemSvg = fs.readFileSync(path.join(__dirname, "ui", "icons", "gemini-color.svg"));
  const agySvg = fs.readFileSync(path.join(__dirname, "ui", "icons", "antigravity-color.svg"));
  const gemUri = `data:image/svg+xml;base64,${gemSvg.toString("base64")}`;
  const agyUri = `data:image/svg+xml;base64,${agySvg.toString("base64")}`;

  const parts = UI_ORDER.map((f) => fs.readFileSync(path.join(__dirname, "ui", f), "utf8"));
  const body = parts
    .join("\n\n")
    .replaceAll("__GWA_API_BASE__", JSON.stringify(BRIDGE_BASE))
    .replaceAll("__GWA_STYLES__", JSON.stringify(css))
    .replaceAll("__GWA_GEMINI_ICON__", JSON.stringify(gemUri))
    .replaceAll("__GWA_AGY_ICON__", JSON.stringify(agyUri));

  return `(() => {\n"use strict";\n${body}\n})();\n`;
}

function readPort() {
  try {
    const p = Number(fs.readFileSync(PORT_FILE, "utf8").split(/\r?\n/)[0].trim());
    return Number.isInteger(p) && p > 0 && p < 65536 ? p : null;
  } catch {
    return null;
  }
}

function evalCdp(wsUrl, expression, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const ws = new WebSocket(wsUrl);
    const t = setTimeout(() => {
      if (done) return;
      done = true;
      try { ws.close(); } catch {}
      reject(new Error("CDP timeout"));
    }, timeoutMs);
    const finish = (err, val) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      try { ws.close(); } catch {}
      err ? reject(err) : resolve(val);
    };
    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
    });
    ws.addEventListener("message", (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.id !== 1) return;
        if (msg.error) return finish(new Error(msg.error.message || "CDP error"));
        if (msg.result?.exceptionDetails) {
          return finish(new Error(msg.result.exceptionDetails.exception?.description || msg.result.exceptionDetails.text || "JS error"));
        }
        finish(null, msg.result?.result?.value);
      } catch (e) { finish(e); }
    });
    ws.addEventListener("error", () => finish(new Error("WS error")));
    ws.addEventListener("close", () => finish(new Error("WS closed")));
  });
}

const PROBE = `(() => ({
  isAgy: Boolean(document.querySelector('.surface-composer, [data-testid="autoscroll-viewport"]')),
  active: typeof window.__GWA_REMOVE__ === 'function',
  btn: Boolean(document.querySelector('.gwa-toggle-btn')),
  title: document.title || ''
}))()`;

async function runOnce(bundle, flags) {
  const port = readPort();
  if (!port) return { port: null, targets: [] };
  let targets = [];
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) });
    targets = (await res.json()).filter(
      (t) => t.type === "page" && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//i.test(t.url || "")
    );
  } catch {
    return { port, targets: [] };
  }

  const out = [];
  for (const t of targets) {
    try {
      const p = await evalCdp(t.webSocketDebuggerUrl, PROBE, 3000);
      if (!p?.isAgy) continue;
      if (flags.status) {
        out.push({ id: t.id, ...p });
      } else if (flags.remove) {
        const r = await evalCdp(
          t.webSocketDebuggerUrl,
          `(() => { if (window.__GWA_REMOVE__) { window.__GWA_REMOVE__(); return true; } return false; })()`
        );
        out.push({ id: t.id, title: p.title, removed: r });
      } else if (p.active && !flags.force) {
        out.push({ id: t.id, title: p.title, action: "already-active", btn: p.btn });
      } else {
        await evalCdp(t.webSocketDebuggerUrl, bundle, 10000);
        const after = await evalCdp(t.webSocketDebuggerUrl, PROBE, 3000);
        out.push({ id: t.id, action: "injected", ...after });
      }
    } catch (e) {
      out.push({ id: t.id, error: e.message });
    }
  }
  return { port, targets: out };
}

function acquireLock() {
  fs.mkdirSync(path.dirname(PID_FILE), { recursive: true });
  try {
    if (fs.existsSync(PID_FILE)) {
      const old = Number(fs.readFileSync(PID_FILE, "utf8").trim());
      if (old > 0 && old !== process.pid) {
        try { process.kill(old, 0); return false; } catch {}
      }
    }
    fs.writeFileSync(PID_FILE, String(process.pid), "utf8");
    const drop = () => {
      try { if (Number(fs.readFileSync(PID_FILE, "utf8").trim()) === process.pid) fs.unlinkSync(PID_FILE); } catch {}
    };
    process.on("exit", drop);
    process.on("SIGINT", () => { drop(); process.exit(0); });
    process.on("SIGTERM", () => { drop(); process.exit(0); });
  } catch {}
  return true;
}

async function main() {
  const argv = new Set(process.argv.slice(2));
  const flags = {
    watch: argv.has("--watch"),
    remove: argv.has("--remove"),
    status: argv.has("--status"),
    force: argv.has("--force"),
  };

  if (flags.status) {
    let bridge = { ok: false };
    try {
      const r = await fetch(`${BRIDGE_BASE}/health`, { signal: AbortSignal.timeout(1500) });
      bridge = { ok: r.ok, status: r.status };
    } catch (e) { bridge = { ok: false, error: e.message }; }
    console.log(JSON.stringify({ bridge, ...(await runOnce("", flags)) }, null, 2));
    return;
  }

  const bundle = flags.remove ? "" : buildBundle();
  if (!flags.watch) {
    console.log(JSON.stringify(await runOnce(bundle, flags), null, 2));
    return;
  }
  if (!acquireLock()) return;
  await runOnce(bundle, flags);
  setInterval(() => { runOnce(bundle, flags).catch(() => {}); }, 2500);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
