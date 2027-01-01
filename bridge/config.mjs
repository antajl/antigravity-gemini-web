import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "..");
export const DATA_DIR = process.env.GWA_DATA_DIR
  ? path.resolve(process.env.GWA_DATA_DIR)
  : path.join(ROOT_DIR, "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
export const PROFILE_DIR = path.join(DATA_DIR, "chrome-profile");
export const HISTORY_FILE = path.join(DATA_DIR, "history.json");
export const STATE_FILE = path.join(DATA_DIR, "state.json");
export const PROJECTS_FILE = path.join(DATA_DIR, "projects.json");
export const SYNC_STATE_FILE = path.join(DATA_DIR, "sync_state.json");
export const USAGE_HISTORY_FILE = path.join(DATA_DIR, "usage-history.json");
export const USAGE_HISTORY_DEVIN_FILE = path.join(DATA_DIR, "usage-history-devin.json");
export const WIN_CTL_SCRIPT = path.join(__dirname, "win_ctl.ps1");

export const MEDIA_MAX_AGE_DAYS = Math.max(1, Number(process.env.GWA_MEDIA_MAX_AGE_DAYS) || 14);
export const MEDIA_MAX_MB = Math.max(10, Number(process.env.GWA_MEDIA_MAX_MB) || 200);

export const BRIDGE_HOST = "127.0.0.1";
export const BRIDGE_PORT = Number(process.env.GWA_PORT) || 18788;
export const BRIDGE_BASE = `http://${BRIDGE_HOST}:${BRIDGE_PORT}`;
export const CHROME_CDP_PORT = Number(process.env.GWA_CHROME_PORT) || 19333;
export const GEMINI_URL = "https://gemini.google.com/app";

export const AGY_PORT_FILE = path.join(
  process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
  "Antigravity",
  "DevToolsActivePort"
);
export const DEVIN_PORT_FILE = path.join(
  process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
  "devin",
  "DevToolsActivePort"
);
export const DEVIN_STATE_DB = path.join(
  process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"),
  "devin",
  "User",
  "globalStorage",
  "state.vscdb"
);

export function ensureDataDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });
}

export function findChromeBinary() {
  const local = process.env.LOCALAPPDATA || "";
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const pfx86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const candidates = [
    process.env.GWA_CHROME_PATH,
    path.join(pf, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(pfx86, "Google", "Chrome", "Application", "chrome.exe"),
    local && path.join(local, "Google", "Chrome", "Application", "chrome.exe"),
    path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(pf, "BraveSoftware", "Brave-Browser", "Application", "brave.exe"),
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch {
      // skip
    }
  }
  return null;
}

export function findAgyBinary() {
  const candidates = [
    process.env.GWA_AGY_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "agy", "bin", "agy.exe"),
    path.join(os.homedir(), "AppData", "Local", "agy", "bin", "agy.exe"),
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      if (fs.statSync(p).isFile()) return p;
    } catch {
      // skip
    }
  }
  return "agy";
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
