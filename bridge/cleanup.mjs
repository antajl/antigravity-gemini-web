import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR, MEDIA_MAX_AGE_DAYS, MEDIA_MAX_MB, UPLOADS_DIR } from "./config.mjs";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function pruneDirectories(dirs, { maxAgeMs, maxBytes, now = Date.now() } = {}) {
  const ageLimit = Number.isFinite(maxAgeMs) && maxAgeMs > 0 ? maxAgeMs : MEDIA_MAX_AGE_DAYS * DAY_MS;
  const byteLimit = Number.isFinite(maxBytes) && maxBytes > 0 ? maxBytes : MEDIA_MAX_MB * 1024 * 1024;
  const files = [];

  for (const dir of Array.isArray(dirs) ? dirs : []) {
    if (!dir) continue;
    let entries;
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of entries) {
      if (!name || name.startsWith(".")) continue;
      const full = path.join(dir, name);
      try {
        const st = fs.statSync(full);
        if (!st.isFile()) continue;
        files.push({ path: full, size: st.size, mtimeMs: st.mtimeMs });
      } catch {
        // skip vanished files
      }
    }
  }

  let removed = 0;
  let freedBytes = 0;
  const kept = [];

  for (const f of files) {
    if (now - f.mtimeMs > ageLimit) {
      try {
        fs.unlinkSync(f.path);
        removed += 1;
        freedBytes += f.size;
      } catch {
        kept.push(f);
      }
    } else {
      kept.push(f);
    }
  }

  let remainingBytes = kept.reduce((sum, f) => sum + f.size, 0);
  if (remainingBytes > byteLimit) {
    kept.sort((a, b) => a.mtimeMs - b.mtimeMs);
    const survivors = [];
    for (const f of kept) {
      if (remainingBytes > byteLimit) {
        try {
          fs.unlinkSync(f.path);
          removed += 1;
          freedBytes += f.size;
          remainingBytes -= f.size;
        } catch {
          survivors.push(f);
        }
      } else {
        survivors.push(f);
      }
    }
    return { removed, freedBytes, remainingFiles: survivors.length, remainingBytes };
  }

  return { removed, freedBytes, remainingFiles: kept.length, remainingBytes };
}

export function runCleanup(overrides = {}) {
  return pruneDirectories([MEDIA_DIR, UPLOADS_DIR], {
    maxAgeMs: MEDIA_MAX_AGE_DAYS * DAY_MS,
    maxBytes: MEDIA_MAX_MB * 1024 * 1024,
    ...overrides,
  });
}

export function startAutoCleanup() {
  const bootTimer = setTimeout(() => {
    try { runCleanup(); } catch {}
  }, 5000);
  bootTimer.unref?.();

  const timer = setInterval(() => {
    try { runCleanup(); } catch {}
  }, SIX_HOURS_MS);
  timer.unref?.();
}
