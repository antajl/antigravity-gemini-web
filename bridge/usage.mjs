import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { USAGE_HISTORY_FILE, ensureDataDirs, findAgyBinary } from "./config.mjs";

const DEFAULT_CACHE_TTL_MS = 30000;
const MAX_HISTORY_ENTRIES = 200;
const FIVE_H_MS = 5 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
let cache = { fetchedAt: 0, groups: [] };
let inFlight = null;

export function readUsageHistory(filePath = USAGE_HISTORY_FILE) {
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function writeUsageHistory(data, filePath = USAGE_HISTORY_FILE) {
  try {
    ensureDataDirs();
    const dir = path.dirname(filePath);
    const tmp = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmp, filePath);
  } catch {
    // non-fatal
  }
}

export function updateUsageHistory(history, groups, now = Date.now()) {
  const next = history && typeof history === "object" ? history : {};
  let changed = false;

  for (const g of Array.isArray(groups) ? groups : []) {
    for (const winKey of ["fiveHour", "weekly"]) {
      const bucket = g?.[winKey];
      if (!bucket || !Number.isFinite(bucket.pct)) continue;
      const key = `${g.name}:${winKey}`;
      const list = Array.isArray(next[key]) ? next[key] : (next[key] = []);
      const last = list.length ? list[list.length - 1] : null;
      const resetAt = String(bucket.resetAt || "");

      if (!last) {
        list.push({ ts: now, pct: bucket.pct, resetAt });
        changed = true;
      } else {
        const prevResetMs = Date.parse(String(last.resetAt || ""));
        const curResetMs = Date.parse(resetAt);
        const resetShifted = Number.isFinite(prevResetMs) && Number.isFinite(curResetMs)
          ? Math.abs(curResetMs - prevResetMs) > 120000
          : Boolean(resetAt && last.resetAt && resetAt !== last.resetAt);
        if (resetShifted) {
          next[key] = [{ ts: now, pct: bucket.pct, resetAt }];
          changed = true;
        } else if (bucket.pct < last.pct - 0.05) {
          list.push({ ts: now, pct: bucket.pct, resetAt });
          if (list.length > MAX_HISTORY_ENTRIES) next[key] = list.slice(-MAX_HISTORY_ENTRIES);
          changed = true;
        }
      }
    }
  }
  return { history: next, changed };
}

export function computeRunway(entries, currentPct) {
  if (!Array.isArray(entries) || entries.length < 2 || !Number.isFinite(currentPct) || currentPct <= 0) {
    return null;
  }
  const first = entries[0];
  const last = entries[entries.length - 1];
  const hours = (Number(last.ts) - Number(first.ts)) / 3600000;
  const spent = Number(first.pct) - currentPct;
  if (!Number.isFinite(hours) || hours < 0.05 || spent <= 0.5) return null;
  const ratePerHour = spent / hours;
  const remHours = currentPct / ratePerHour;
  if (!Number.isFinite(remHours) || remHours <= 0) return null;
  return { hours: +remHours.toFixed(2), ratePerHour: +ratePerHour.toFixed(2) };
}

export function computeBurnBuckets(entries, resetAt, spanMs, slotCount, now = Date.now()) {
  const endMs = Date.parse(String(resetAt || ""));
  if (!Number.isFinite(endMs) || endMs <= now || !Number.isFinite(spanMs) || spanMs <= 0 || slotCount <= 0) {
    return [];
  }
  const startMs = endMs - spanMs;
  const slotMs = spanMs / slotCount;
  const slots = Array.from({ length: slotCount }, (_, i) => ({
    i,
    spent: 0,
    isFuture: startMs + i * slotMs > now,
  }));

  if (Array.isArray(entries) && entries.length >= 2) {
    for (let j = 1; j < entries.length; j += 1) {
      const prev = entries[j - 1];
      const cur = entries[j];
      const drop = Number(prev?.pct) - Number(cur?.pct);
      const ts = Number(cur?.ts);
      if (!Number.isFinite(drop) || drop <= 0 || !Number.isFinite(ts)) continue;
      if (ts < startMs || ts > endMs) continue;
      const idx = Math.max(0, Math.min(slotCount - 1, Math.floor((ts - startMs) / slotMs)));
      slots[idx].spent = +(slots[idx].spent + drop).toFixed(1);
    }
  }
  return slots;
}

function detectFamily(name) {
  const s = String(name || "");
  if (/claude|anthropic|gpt|openai/i.test(s)) return "claude";
  if (/gemini|google/i.test(s)) return "gemini";
  return "other";
}

export function parseAgyUsage(raw) {
  const groups = [];
  const byName = new Map();

  for (const line of String(raw || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const cols = trimmed.split("\t");
    if (cols.length < 3) continue;

    const name = cols[0].trim();
    const kind = cols[1].trim().toLowerCase();
    const pctNum = Number(cols[2].trim().replace(/%$/, "").trim());
    if (!name || !Number.isFinite(pctNum)) continue;

    const pct = Math.max(0, Math.min(100, pctNum));
    const resetAt = cols[3] ? cols[3].trim() : "";

    let group = byName.get(name);
    if (!group) {
      group = {
        name,
        family: detectFamily(name),
        fiveHour: null,
        weekly: null,
      };
      byName.set(name, group);
      groups.push(group);
    }

    if (kind.includes("five") || kind.includes("5")) {
      group.fiveHour = { pct, resetAt };
    } else if (kind.includes("week")) {
      group.weekly = { pct, resetAt };
    }
  }

  return groups;
}

function runAgyUsageCmd() {
  const bin = findAgyBinary();
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let settleTimer = null;

    const child = spawn(bin, ["usage"], {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      if (settleTimer) clearTimeout(settleTimer);
      clearTimeout(hardTimer);
      try { child.kill(); } catch {}
      if (err) reject(err);
      else resolve(val);
    };

    const hardTimer = setTimeout(() => {
      if (parseAgyUsage(stdout).length > 0) finish(null, stdout);
      else finish(new Error(stderr.trim() ? `agy usage timeout: ${stderr.trim()}` : "agy usage timeout"));
    }, 12000);

    const scheduleSettle = () => {
      if (settleTimer) clearTimeout(settleTimer);
      const parsed = parseAgyUsage(stdout);
      if (parsed.length > 0) {
        settleTimer = setTimeout(() => finish(null, stdout), 250);
      }
    };

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      scheduleSettle();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (err) => finish(new Error(`agy usage failed: ${err.message}`)));
    child.on("close", (code) => {
      if (parseAgyUsage(stdout).length > 0) finish(null, stdout);
      else if (code !== 0) finish(new Error(stderr.trim() ? `agy usage failed: ${stderr.trim()}` : `agy usage exited with ${code}`));
      else finish(null, stdout);
    });
  });
}

export async function fetchAgyUsage({ force = false, cacheTtlMs = DEFAULT_CACHE_TTL_MS } = {}) {
  const now = Date.now();
  if (!force && cache.groups.length > 0 && now - cache.fetchedAt < cacheTtlMs) {
    return { groups: cache.groups, fetchedAt: cache.fetchedAt, cached: true };
  }

  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const stdout = await runAgyUsageCmd();
      const groups = parseAgyUsage(stdout);
      if (!groups.length) {
        throw new Error("agy usage returned no quota data");
      }
      const fetchedAt = Date.now();
      const { history, changed } = updateUsageHistory(readUsageHistory(), groups, fetchedAt);
      if (changed) writeUsageHistory(history);
      for (const g of groups) {
        if (g.fiveHour) {
          const e5 = history[`${g.name}:fiveHour`];
          g.fiveHour.runway = computeRunway(e5, g.fiveHour.pct);
          g.fiveHour.buckets = computeBurnBuckets(e5, g.fiveHour.resetAt, FIVE_H_MS, 10, fetchedAt);
        }
        if (g.weekly) {
          const ew = history[`${g.name}:weekly`];
          g.weekly.runway = computeRunway(ew, g.weekly.pct);
          g.weekly.buckets = computeBurnBuckets(ew, g.weekly.resetAt, WEEK_MS, 7, fetchedAt);
        }
      }
      cache = { fetchedAt, groups };
      return { groups, fetchedAt, cached: false };
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}
