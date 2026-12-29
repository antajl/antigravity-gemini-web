import fs from "node:fs";
import path from "node:path";
import { HISTORY_FILE, PROJECTS_FILE, STATE_FILE, ensureDataDirs } from "./config.mjs";

const MAX_TURNS_PER_CONV = 80;

function readJson(filePath, fallback) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDataDirs();
  const dir = path.dirname(filePath);
  const tmp = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

export function isDraftConvId(convId) {
  const s = String(convId || "").trim().toLowerCase();
  return !s || s === "default" || s.startsWith("draft:");
}

export function loadHistory() {
  const all = readJson(HISTORY_FILE, {});
  const clean = {};
  for (const [k, v] of Object.entries(all)) {
    if (!isDraftConvId(k) && Array.isArray(v)) clean[k] = v;
  }
  return clean;
}

export function saveHistory(map) {
  const safe = map && typeof map === "object" ? map : {};
  writeJsonAtomic(HISTORY_FILE, safe);
}

export function upsertTurn(convId, turn, replaceTurnId = null) {
  const key = String(convId || "default").trim() || "default";
  const all = loadHistory();
  if (!Array.isArray(all[key])) all[key] = [];

  if (replaceTurnId !== null && replaceTurnId !== undefined && replaceTurnId !== "") {
    const idx = all[key].findIndex((t) => String(t?.id) === String(replaceTurnId));
    if (idx >= 0) {
      const prev = all[key][idx];
      const merged = {
        ...turn,
        id: prev.id,
        afterHostCount:
          Number.isInteger(prev.afterHostCount) && prev.afterHostCount >= 0
            ? prev.afterHostCount
            : turn.afterHostCount,
        afterHostSnippet: prev.afterHostSnippet || turn.afterHostSnippet || "",
      };
      all[key][idx] = merged;
      saveHistory(all);
      return merged;
    }
  }

  all[key].push(turn);
  if (all[key].length > MAX_TURNS_PER_CONV) {
    all[key] = all[key].slice(-MAX_TURNS_PER_CONV);
  }
  saveHistory(all);
  return turn;
}

export function appendTurn(convId, turn) {
  return upsertTurn(convId, turn, null);
}

export function adoptDraftTurns(convId, turns) {
  const key = String(convId || "").trim();
  if (isDraftConvId(key) || !Array.isArray(turns) || !turns.length) return [];
  const all = loadHistory();
  const base = Array.isArray(all[key]) ? all[key].slice() : [];
  for (const t of turns) {
    if (!t || t.pending || !t.id) continue;
    if (base.some((x) => String(x?.id) === String(t.id))) continue;
    base.push({ ...t, afterHostCount: 0, afterHostSnippet: "" });
  }
  all[key] = base.slice(-MAX_TURNS_PER_CONV);
  saveHistory(all);
  return all[key];
}

export function deleteTurn(convId, turnId) {
  const key = String(convId || "default").trim() || "default";
  const all = loadHistory();
  const list = Array.isArray(all[key]) ? all[key] : [];
  const next = list.filter((t) => String(t?.id) !== String(turnId));
  if (next.length === list.length) {
    return { removed: false };
  }
  if (next.length) all[key] = next;
  else delete all[key];
  saveHistory(all);
  return { removed: true };
}

export function loadState() {
  const raw = readJson(STATE_FILE, {});
  return {
    selectedModel: typeof raw.selectedModel === "string" ? raw.selectedModel : "",
    selectedReasoning: typeof raw.selectedReasoning === "string" ? raw.selectedReasoning : "",
    includeContext: typeof raw.includeContext === "boolean" ? raw.includeContext : true,
  };
}

export function saveState(patch) {
  const next = { ...loadState(), ...(patch || {}) };
  writeJsonAtomic(STATE_FILE, next);
  return next;
}

export function makeProjectKey({ projectId = "", projectName = "", convId = "" } = {}) {
  const pid = String(projectId || "").trim();
  if (pid) return `proj:${pid}`;
  const pname = String(projectName || "").trim().toLowerCase();
  if (pname) return `name:${pname}`;
  const cid = String(convId || "default").trim() || "default";
  return `conv:${cid}`;
}

export function loadProjects() {
  return readJson(PROJECTS_FILE, {});
}

export function getProjectChat(key) {
  if (!key) return null;
  const all = loadProjects();
  return all[key] && typeof all[key] === "object" ? all[key] : null;
}

export function setProjectChat(key, patch) {
  if (!key) return null;
  const all = loadProjects();
  const prev = all[key] && typeof all[key] === "object" ? all[key] : {};
  const next = {
    ...prev,
    ...(patch || {}),
    updatedAt: new Date().toISOString(),
  };
  all[key] = next;
  writeJsonAtomic(PROJECTS_FILE, all);
  return next;
}

export function clearProjectChat(key) {
  if (!key) return;
  const all = loadProjects();
  if (key in all) {
    delete all[key];
    writeJsonAtomic(PROJECTS_FILE, all);
  }
}
