import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HISTORY_FILE = path.join(__dirname, "data", "history.json");
const SYNC_FILE = path.join(__dirname, "data", "sync_state.json");

function readJson(p, fb) {
  try {
    const v = JSON.parse(fs.readFileSync(p, "utf8"));
    return v && typeof v === "object" ? v : fb;
  } catch {
    return fb;
  }
}

function writeJson(p, obj) {
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(obj, null, 2), "utf8");
  } catch {}
}

function main() {
  let raw = "";
  try { raw = fs.readFileSync(0, "utf8"); } catch {}
  let input = {};
  try { input = raw.trim() ? JSON.parse(raw) : {}; } catch {}

  if (Number(input.invocationNum || 0) !== 0) {
    process.stdout.write("{}\n");
    return;
  }
  const convId = String(input.conversationId || "").trim();
  if (!convId || !/^[a-f0-9-]{8,64}$/i.test(convId)) {
    process.stdout.write("{}\n");
    return;
  }

  const history = readJson(HISTORY_FILE, {});
  const turns = Array.isArray(history[convId]) ? history[convId] : [];
  if (!turns.length) {
    process.stdout.write("{}\n");
    return;
  }

  const sync = readJson(SYNC_FILE, { byConv: {} });
  if (!sync.byConv || typeof sync.byConv !== "object") sync.byConv = {};
  const lastId = Number(sync.byConv[convId] || 0);
  const fresh = turns.filter((t) => t && Number(t.id || 0) > lastId && (t.reply || (t.images && t.images.length)));
  if (!fresh.length) {
    process.stdout.write("{}\n");
    return;
  }

  const lines = [
    `[История Gemini Web в этом же чате (${convId.slice(0, 8)})]`,
    "Учитывай эти недавние сообщения пользователя и ответы Gemini Web при ответе:",
  ];
  for (const t of fresh.slice(-6)) {
    lines.push(`\n[Пользователь]: ${String(t.displayUser || t.user || "").slice(0, 600)}`);
    const reply = String(t.reply || "").slice(0, 1200);
    const imgNote = Array.isArray(t.images) && t.images.length ? ` [изображений: ${t.images.length}]` : "";
    lines.push(`[Gemini Web]: ${reply}${imgNote}`);
  }
  sync.byConv[convId] = Math.max(...fresh.map((t) => Number(t.id || 0)));
  writeJson(SYNC_FILE, sync);

  process.stdout.write(
    JSON.stringify({
      injectSteps: [{ systemMessage: { systemMessage: lines.join("\n") } }],
      terminationBehavior: "",
    }) + "\n"
  );
}

main();
