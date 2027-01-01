import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { DEVIN_STATE_DB, USAGE_HISTORY_DEVIN_FILE } from "./config.mjs";
import {
  computeBurnBuckets,
  computeRunway,
  readUsageHistory,
  updateUsageHistory,
  writeUsageHistory,
} from "./usage.mjs";

const DEFAULT_CACHE_TTL_MS = 30000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const ORG_RE = /org-[0-9a-f]{32}/gi;

let cache = { fetchedAt: 0, groups: [] };
let inFlight = null;

export function extractOrgs(raw) {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw || "");
  const text = buf.toString("latin1");
  const matches = text.match(ORG_RE) || [];
  const seen = new Set();
  const out = [];
  for (const m of matches) {
    if (!seen.has(m)) {
      seen.add(m);
      out.push(m);
    }
  }
  return out;
}

export function readDevinCredentials(dbPath = DEVIN_STATE_DB) {
  if (!fs.existsSync(dbPath)) {
    throw new Error("Devin DB not found");
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const row = db.prepare("SELECT value FROM ItemTable WHERE key='windsurfAuthStatus'").get();
    if (!row || !row.value) {
      throw new Error("Devin: not signed in");
    }
    const parsed = JSON.parse(String(row.value));
    const apiKey = parsed && typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "";
    if (!apiKey) {
      throw new Error("Devin: not signed in");
    }
    const b64 = parsed && typeof parsed.userStatusProtoBinaryBase64 === "string"
      ? parsed.userStatusProtoBinaryBase64
      : "";
    const orgs = extractOrgs(Buffer.from(b64, "base64"));
    if (!orgs.length) {
      throw new Error("Devin: org not found");
    }
    return { apiKey, orgs };
  } finally {
    try { db.close(); } catch {}
  }
}

export function parseDevinQuota(payload) {
  const data = typeof payload === "string" ? JSON.parse(payload) : payload;
  if (!data || typeof data !== "object") {
    throw new Error("Devin: invalid quota response");
  }
  const toRemaining = (val) => {
    const n = Number(val);
    if (val === null || val === undefined || val === "" || !Number.isFinite(n)) return null;
    return Math.max(0, Math.min(100, +(100 - n).toFixed(1)));
  };
  const dailyPct = toRemaining(data.daily_percentage);
  const weeklyPct = toRemaining(data.weekly_percentage);
  if (dailyPct === null && weeklyPct === null) {
    throw new Error("Devin: empty quota data");
  }
  return {
    name: "Devin",
    family: "devin",
    fiveHour: dailyPct !== null
      ? { pct: dailyPct, resetAt: String(data.daily_reset_at || ""), spanMs: DAY_MS, slots: 8 }
      : null,
    weekly: weeklyPct !== null
      ? { pct: weeklyPct, resetAt: String(data.weekly_reset_at || ""), spanMs: WEEK_MS, slots: 7 }
      : null,
  };
}

async function fetchDevinQuotaForOrg(apiKey, org) {
  const res = await fetch(`https://app.devin.ai/api/${org}/billing/quota/usage`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Devin HTTP ${res.status}`);
  }
  return parseDevinQuota(await res.json());
}

export async function fetchDevinUsage({
  force = false,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
  dbPath = DEVIN_STATE_DB,
  historyFile = USAGE_HISTORY_DEVIN_FILE,
} = {}) {
  const now = Date.now();
  if (!force && cache.groups.length > 0 && now - cache.fetchedAt < cacheTtlMs) {
    return { groups: cache.groups, fetchedAt: cache.fetchedAt, cached: true };
  }
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const { apiKey, orgs } = readDevinCredentials(dbPath);
      let group = null;
      let lastErr = null;
      for (const org of orgs) {
        try {
          group = await fetchDevinQuotaForOrg(apiKey, org);
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!group) {
        throw lastErr || new Error("Devin: quota unavailable");
      }
      const groups = [group];
      const fetchedAt = Date.now();
      const { history, changed } = updateUsageHistory(readUsageHistory(historyFile), groups, fetchedAt);
      if (changed) writeUsageHistory(history, historyFile);
      if (group.fiveHour) {
        const eShort = history[`${group.name}:fiveHour`];
        group.fiveHour.runway = computeRunway(eShort, group.fiveHour.pct);
        group.fiveHour.buckets = computeBurnBuckets(eShort, group.fiveHour.resetAt, DAY_MS, 8, fetchedAt);
      }
      if (group.weekly) {
        const eWeek = history[`${group.name}:weekly`];
        group.weekly.runway = computeRunway(eWeek, group.weekly.pct);
        group.weekly.buckets = computeBurnBuckets(eWeek, group.weekly.resetAt, WEEK_MS, 7, fetchedAt);
      }
      cache = { fetchedAt, groups };
      return { groups, fetchedAt, cached: false };
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}
