import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { BRIDGE_BASE, BRIDGE_HOST, BRIDGE_PORT, MEDIA_DIR, UPLOADS_DIR, ensureDataDirs } from "./config.mjs";
import { GeminiSession } from "./gemini.mjs";
import { enhancePrompt } from "./enhancer.mjs";
import { fetchAgyUsage } from "./usage.mjs";
import { fetchDevinUsage } from "./usage-devin.mjs";
import { runCleanup, startAutoCleanup } from "./cleanup.mjs";
import { adoptDraftTurns, deleteTurn, isDraftConvId, loadHistory, loadProjects, loadState, saveHistory, saveState, upsertTurn } from "./store.mjs";

ensureDataDirs();
startAutoCleanup();
const session = new GeminiSession();

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const UPLOAD_NAME_RE = /^up_[a-zA-Z0-9._\u0400-\u04FF-]+$/;
const MEDIA_NAME_RE = /^gwa_[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|gif)$/i;

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...CORS });
  res.end(JSON.stringify(obj));
}

function readBody(req, limitBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (c) => {
      total += c.length;
      if (total > limitBytes) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}

function resolveUploadedAttachments(rawList) {
  if (!Array.isArray(rawList)) return [];
  const resolved = [];
  for (const item of rawList) {
    const fn = path.basename(String(item?.fileName || ""));
    if (!fn || !UPLOAD_NAME_RE.test(fn)) continue;
    const full = path.join(UPLOADS_DIR, fn);
    if (!fs.existsSync(full)) continue;
    const mime = String(item?.mime || "application/octet-stream");
    const name = String(item?.name || fn);
    const isImage = /^image\//i.test(mime) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name);
    resolved.push({
      fileName: fn,
      path: full,
      name,
      mime,
      size: Number(item?.size) || fs.statSync(full).size,
      isImage,
      previewUrl: isImage ? `${BRIDGE_BASE}/upload/${encodeURIComponent(fn)}` : "",
    });
  }
  return resolved;
}

function publicAttachments(list) {
  return list.map(({ fileName, name, mime, size, isImage, previewUrl }) => ({
    fileName, name, mime, size, isImage, previewUrl,
  }));
}

async function handleChatCommon(body, onProgress) {
  const text = String(body.text || "").trim();
  const attachments = resolveUploadedAttachments(body.attachments);
  if (!text && !attachments.length) {
    throw Object.assign(new Error("Пустое сообщение"), { statusCode: 400 });
  }
  const savedState = loadState();
  const convId = String(body.convId || "default").trim();
  const context = String(body.context || "").trim();
  const model = String(body.model || savedState.selectedModel || "").trim();
  const reasoning = String(body.reasoning || savedState.selectedReasoning || "").trim();
  const projectId = String(body.projectId || "").trim();
  const projectName = String(body.projectName || "").trim();
  const startedAt = Date.now();

  const result = await session.chat({
    text, context, model, reasoning, attachments, projectId, projectName, convId, onProgress,
  });

  const turn = {
    id: body.replaceTurnId ? Number(body.replaceTurnId) || startedAt : startedAt,
    user: text,
    ...(body.displayUser ? { displayUser: String(body.displayUser).trim() } : {}),
    reply: result.reply || "",
    images: Array.isArray(result.images) ? result.images : [],
    attachments: publicAttachments(attachments),
    model: result.model || model || session.cachedModels.find((m) => m.checked)?.name || "",
    reasoning: result.reasoning || reasoning || "",
    elapsedSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
    usedContext: Boolean(context),
    stopped: Boolean(result.stopped),
    projectName,
    afterHostCount: Number.isInteger(body.afterHostCount) ? body.afterHostCount : -1,
    afterHostSnippet: String(body.afterHostSnippet || "").slice(0, 120),
  };
  if (isDraftConvId(convId)) return turn;
  return upsertTurn(convId, turn, body.replaceTurnId || null);
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); res.end(); return; }
  const url = new URL(req.url || "/", `http://${BRIDGE_HOST}:${BRIDGE_PORT}`);
  const route = url.pathname;

  try {
    if (req.method === "GET" && route === "/health") {
      return sendJson(res, 200, { ok: true, service: "gemini-web-addon", port: BRIDGE_PORT });
    }
    if (req.method === "GET" && route === "/status") {
      const gemini = await session.getStatus();
      return sendJson(res, 200, { ok: true, gemini, state: loadState(), projects: loadProjects() });
    }
    if (req.method === "GET" && route === "/usage") {
      const force = url.searchParams.get("refresh") === "1";
      const provider = String(url.searchParams.get("provider") || "antigravity").toLowerCase();
      const data = provider === "devin" ? await fetchDevinUsage({ force }) : await fetchAgyUsage({ force });
      return sendJson(res, 200, { ok: true, provider, ...data });
    }
    if (req.method === "POST" && route === "/cleanup") {
      return sendJson(res, 200, { ok: true, ...runCleanup() });
    }
    if (req.method === "POST" && route === "/enhance") {
      const body = await readBody(req);
      const result = await enhancePrompt(session, {
        text: body.text || "",
        context: body.context || "",
        projectName: body.projectName || "",
        model: String(body.model || "").trim(),
        reasoning: String(body.reasoning || "").trim(),
      });
      return sendJson(res, 200, { ok: true, ...result });
    }
    if (req.method === "GET" && route === "/models") {
      const models = await session.listModels();
      return sendJson(res, 200, { ok: true, models, reasoning: session.cachedReasoning });
    }
    if (req.method === "POST" && route === "/model") {
      const body = await readBody(req);
      const chosen = await session.selectModel(body.name || "");
      return sendJson(res, 200, { ok: true, model: chosen, state: saveState({ selectedModel: chosen }) });
    }
    if (req.method === "POST" && route === "/reasoning") {
      const body = await readBody(req);
      const chosen = await session.selectReasoning(body.name || "");
      return sendJson(res, 200, { ok: true, reasoning: chosen, state: saveState({ selectedReasoning: chosen }) });
    }
    if (req.method === "POST" && route === "/state") {
      const body = await readBody(req);
      const patch = {};
      if (typeof body.includeContext === "boolean") patch.includeContext = body.includeContext;
      if (typeof body.selectedModel === "string") patch.selectedModel = body.selectedModel;
      if (typeof body.selectedReasoning === "string") patch.selectedReasoning = body.selectedReasoning;
      return sendJson(res, 200, { ok: true, state: saveState(patch) });
    }
    if (req.method === "POST" && route === "/chrome") {
      const body = await readBody(req);
      const nextVis = typeof body.visible === "boolean" ? body.visible : !session.visible;
      return sendJson(res, 200, await session.setVisible(nextVis));
    }
    if (req.method === "POST" && route === "/stop") {
      return sendJson(res, 200, await session.stop());
    }
    if (req.method === "POST" && route === "/upload") {
      const body = await readBody(req, 35 * 1024 * 1024);
      const rawName = String(body.name || "file").trim();
      const safe = rawName.replace(/[^a-zA-Z0-9._\u0400-\u04FF-]/g, "_").slice(-80) || "file";
      const b64 = String(body.b64 || "").replace(/^data:[^,]+,/, "");
      if (!b64) return sendJson(res, 400, { ok: false, error: "Пустой файл" });
      const buf = Buffer.from(b64, "base64");
      const rand = crypto.randomBytes(3).toString("hex");
      const storedName = `up_${Date.now()}_${rand}_${safe}`;
      ensureDataDirs();
      fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buf);
      const mime = String(body.mime || "application/octet-stream");
      const isImage = /^image\//i.test(mime) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(rawName);
      return sendJson(res, 200, {
        ok: true,
        attachment: {
          fileName: storedName, name: rawName, mime, size: buf.length, isImage,
          previewUrl: isImage ? `${BRIDGE_BASE}/upload/${encodeURIComponent(storedName)}` : "",
        },
      });
    }
    if (req.method === "GET" && route.startsWith("/upload/")) {
      const fname = path.basename(decodeURIComponent(route.slice("/upload/".length)));
      if (!UPLOAD_NAME_RE.test(fname)) return sendJson(res, 400, { ok: false, error: "Invalid filename" });
      const fpath = path.join(UPLOADS_DIR, fname);
      if (!fs.existsSync(fpath)) return sendJson(res, 404, { ok: false, error: "Not found" });
      const ext = path.extname(fname).toLowerCase();
      const ct = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : (ext === ".jpg" || ext === ".jpeg") ? "image/jpeg" : "application/octet-stream";
      res.writeHead(200, { "Content-Type": ct, "Cache-Control": "public, max-age=86400", ...CORS });
      fs.createReadStream(fpath).pipe(res);
      return;
    }
    if (req.method === "GET" && route === "/history") {
      const convId = url.searchParams.get("convId");
      const all = loadHistory();
      if (convId) return sendJson(res, 200, { ok: true, turns: Array.isArray(all[convId]) ? all[convId] : [] });
      return sendJson(res, 200, { ok: true, turnsByConv: all });
    }
    if (req.method === "POST" && route === "/history/adopt") {
      const body = await readBody(req);
      const turns = adoptDraftTurns(body.convId || "", body.turns);
      return sendJson(res, 200, { ok: true, turns });
    }
    if (req.method === "DELETE" && route === "/history/turn") {
      const convId = url.searchParams.get("convId") || "default";
      const turnId = url.searchParams.get("turnId") || "";
      if (!turnId) return sendJson(res, 400, { ok: false, error: "Missing turnId" });
      if (isDraftConvId(convId)) return sendJson(res, 200, { ok: true, removed: true });
      return sendJson(res, 200, { ok: true, ...deleteTurn(convId, turnId) });
    }
    if (req.method === "DELETE" && route === "/history") {
      const convId = url.searchParams.get("convId");
      if (convId) { const all = loadHistory(); delete all[convId]; saveHistory(all); }
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && route === "/chat/stream") {
      const body = await readBody(req);
      res.writeHead(200, { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", ...CORS });
      const emit = (ev) => { if (!res.writableEnded) res.write(JSON.stringify(ev) + "\n"); };
      try {
        const turn = await handleChatCommon(body, emit);
        emit({ type: "done", ok: true, turn });
      } catch (err) {
        emit({ type: "error", ok: false, error: err?.message || String(err) });
      } finally {
        if (!res.writableEnded) res.end();
      }
      return;
    }
    if (req.method === "POST" && route === "/chat") {
      const body = await readBody(req);
      const turn = await handleChatCommon(body, () => {});
      return sendJson(res, 200, { ok: true, turn });
    }
    if (req.method === "GET" && route.startsWith("/media/")) {
      const fname = path.basename(route.slice("/media/".length));
      if (!MEDIA_NAME_RE.test(fname)) return sendJson(res, 400, { ok: false, error: "Invalid filename" });
      const fpath = path.join(MEDIA_DIR, fname);
      if (!fs.existsSync(fpath)) return sendJson(res, 404, { ok: false, error: "Not found" });
      res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400", ...CORS });
      fs.createReadStream(fpath).pipe(res);
      return;
    }
    sendJson(res, 404, { ok: false, error: "Not found" });
  } catch (err) {
    sendJson(res, err?.statusCode || 500, { ok: false, error: err?.message || String(err) });
  }
});

server.on("error", (err) => {
  if (err?.code === "EADDRINUSE") process.exit(0);
  console.error("[gemini-web-bridge]", err);
  process.exit(1);
});

server.listen(BRIDGE_PORT, BRIDGE_HOST, () => {
  console.log(`[gemini-web-bridge] listening on http://${BRIDGE_HOST}:${BRIDGE_PORT}`);
});
