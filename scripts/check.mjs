import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildBundle } from "../inject.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MAX_LINES = 300;
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const FORBIDDEN_RE = new RegExp("\\b(" + ["obsidian-prism", "tawa", "tailscale"].join("|") + ")\\b", "i");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "data" || entry.name === "node_modules" || entry.name === "icons" || entry.name === ".git") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(mjs|js|css|ps1)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

const files = walk(ROOT).sort();
const errors = [];
const rows = [];

for (const file of files) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/).length;
  rows.push({ file: rel, lines });

  if (lines >= MAX_LINES) {
    errors.push(`LINE BUDGET EXCEEDED (${lines} >= ${MAX_LINES}): ${rel}`);
  }
  if (EMOJI_RE.test(content)) {
    errors.push(`EMOJI DETECTED: ${rel}`);
  }
  if (rel !== path.join("scripts", "check.mjs") && FORBIDDEN_RE.test(content)) {
    errors.push(`FORBIDDEN LEGACY REF: ${rel}`);
  }
  if (/\.(mjs|js)$/i.test(file)) {
    try {
      execFileSync(process.execPath, ["--check", file], { stdio: "pipe" });
    } catch (err) {
      errors.push(`SYNTAX ERROR in ${rel}: ${err.stderr?.toString() || err.message}`);
    }
  }
}

for (const hostId of ["antigravity", "devin"]) {
  try {
    const bundle = buildBundle(hostId);
    new vm.Script(bundle, { filename: `gwa-bundle-${hostId}.js` });
    rows.push({ file: `[bundle:${hostId}]`, lines: bundle.split(/\r?\n/).length });
  } catch (err) {
    errors.push(`BUNDLE COMPILE ERROR (${hostId}): ${err.message}`);
  }
}

console.log("=== GeminiWebAddon Quality Gate ===");
for (const r of rows) {
  const pad = " ".repeat(Math.max(1, 32 - r.file.length));
  console.log(`  ${r.file}${pad}${r.lines} lines`);
}

if (errors.length) {
  console.error("\nFAILED:");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

console.log(`\nPASS: ${files.length} source files < ${MAX_LINES} lines, 0 syntax errors, 0 emojis, 0 legacy refs.`);
