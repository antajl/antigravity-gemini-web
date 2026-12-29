import fs from "node:fs";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import {
  BRIDGE_BASE,
  CHROME_CDP_PORT,
  GEMINI_URL,
  MEDIA_DIR,
  PROFILE_DIR,
  WIN_CTL_SCRIPT,
  ensureDataDirs,
  findChromeBinary,
  sleep,
} from "./config.mjs";
import { evalJs, listCdpTargets, pressKey, realClick, setFocus, withCdpSocket } from "./cdp.mjs";
import { getProjectChat, makeProjectKey, setProjectChat } from "./store.mjs";
import { EXTRACT_IMAGES_EXPR, FOCUS_INPUT_EXPR, INSPECT_EXPR, SEND_BTN_RECT_EXPR, STOP_BTN_RECT_EXPR } from "./gemini-dom.mjs";
import { applyModel, applyReasoning, clearComposerAttachments, ensureProjectThread, fetchModelsAndReasoning, renameChatToProject, uploadAttachments } from "./gemini-actions.mjs";

function runWinCtl(action) {
  if (process.platform !== "win32") return Promise.resolve("UNSUPPORTED");
  return new Promise((resolve) => {
    execFile("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", WIN_CTL_SCRIPT, "-Action", action, "-ProfileDir", PROFILE_DIR], { timeout: 10000, windowsHide: true }, (_e, out) => resolve(String(out || "").trim()));
  });
}

export class GeminiSession {
  constructor() {
    this.busy = false;
    this.stopRequested = false;
    this.visible = false;
    this.cachedModels = [];
    this.cachedReasoning = [];
    this.appliedReasoning = "";
  }

  async getPageTarget() {
    const targets = await listCdpTargets(CHROME_CDP_PORT, 1500);
    return targets.find((t) => t.type === "page" && /gemini\.google\.com/i.test(t.url || "")) ||
      targets.find((t) => t.type === "page" && /accounts\.google\.com/i.test(t.url || "")) ||
      targets.find((t) => t.type === "page") || null;
  }

  async isRunning() {
    try {
      await listCdpTargets(CHROME_CDP_PORT, 1000);
      return true;
    } catch {
      return false;
    }
  }

  async ensureLaunched() {
    ensureDataDirs();
    if (await this.isRunning()) {
      const p = await this.getPageTarget();
      if (p) return p;
    }
    const bin = findChromeBinary();
    if (!bin) throw new Error("Не найден Google Chrome (или Edge/Brave).");
    this.appliedReasoning = "";
    const args = [
      `--user-data-dir=${PROFILE_DIR}`, `--remote-debugging-port=${CHROME_CDP_PORT}`,
      "--remote-debugging-address=127.0.0.1", "--no-first-run", "--no-default-browser-check",
      "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding", "--disable-component-update", "--disable-sync",
      "--window-position=-30000,-30000", "--window-size=1140,820", "--new-window", GEMINI_URL,
    ];
    spawn(bin, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
    for (let i = 0; i < 30; i += 1) {
      await sleep(350);
      try {
        const page = await this.getPageTarget();
        if (page) {
          if (!this.visible) await runWinCtl("hide");
          return page;
        }
      } catch {}
    }
    throw new Error("Chrome не запустился на порту " + CHROME_CDP_PORT);
  }

  async setVisible(show) {
    await this.ensureLaunched();
    this.visible = Boolean(show);
    const out = await runWinCtl(this.visible ? "show" : "hide");
    return { ok: true, visible: this.visible, detail: out };
  }

  async getStatus() {
    if (!(await this.isRunning())) {
      return { running: false, ready: false, isLogin: false, visible: false, currentModel: "", models: this.cachedModels };
    }
    try {
      const page = await this.getPageTarget();
      if (!page) return { running: true, ready: false, isLogin: false, visible: this.visible, currentModel: "", models: this.cachedModels };
      const info = await withCdpSocket(page.webSocketDebuggerUrl, (send) => evalJs(send, INSPECT_EXPR), 6000);
      return { running: true, visible: this.visible, busy: this.busy, models: this.cachedModels, ...info };
    } catch (err) {
      return { running: true, ready: false, isLogin: false, visible: this.visible, error: err.message, models: this.cachedModels };
    }
  }

  async listModels() {
    const page = await this.ensureLaunched();
    let result = { models: [], reasoning: [] };
    for (let attempt = 0; attempt < 10; attempt += 1) {
      result = await fetchModelsAndReasoning(page).catch(() => ({ models: [], reasoning: [] }));
      if (result.models.length) break;
      await sleep(500);
    }
    if (result.models.length) this.cachedModels = result.models;
    if (result.reasoning.length) this.cachedReasoning = result.reasoning;
    return this.cachedModels;
  }

  async selectModel(targetName) {
    const page = await this.ensureLaunched();
    return applyModel(page, targetName);
  }

  async selectReasoning(targetName) {
    const page = await this.ensureLaunched();
    const res = await applyReasoning(page, targetName, { silentIfMissing: false });
    if (res?.options?.length) this.cachedReasoning = res.options;
    this.appliedReasoning = res?.chosen || "";
    return this.appliedReasoning;
  }

  async stop() {
    this.stopRequested = true;
    if (!(await this.isRunning())) return { ok: true };
    const page = await this.getPageTarget();
    if (!page) return { ok: true };
    await withCdpSocket(page.webSocketDebuggerUrl, async (send) => {
      const rect = await evalJs(send, STOP_BTN_RECT_EXPR);
      if (rect) await realClick(send, rect.x, rect.y);
    }, 5000).catch(() => {});
    return { ok: true };
  }

  saveImages(items) {
    if (!Array.isArray(items) || !items.length) return [];
    ensureDataDirs();
    const ts = Date.now();
    return items.filter((it) => it?.b64).map((it, i) => {
      const fname = `gwa_${ts}_${i}.jpg`;
      fs.writeFileSync(path.join(MEDIA_DIR, fname), Buffer.from(it.b64, "base64"));
      return { alt: it.alt || "Gemini Image", url: `${BRIDGE_BASE}/media/${fname}`, file: path.join(MEDIA_DIR, fname) };
    });
  }

  async chat({ text = "", context = "", model = "", reasoning = "", attachments = [], projectId = "", projectName = "", convId = "default", rawPrompt = "", projectKeyOverride = "", skipRename = false, timeoutMs = 180000, onProgress = () => {} }) {
    if (this.busy) throw new Error("Предыдущий запрос к Gemini Web ещё выполняется.");
    const promptBody = String(text || "").trim() || "(см. прикреплённые файлы)";
    const prompt = rawPrompt || (context ? `Контекст недавней переписки из рабочего чата (используй только если релевантно):\n${context}\n\n---\nСообщение пользователя:\n${promptBody}` : promptBody);
    const projectKey = projectKeyOverride || makeProjectKey({ projectId, projectName, convId });
    this.busy = true;
    this.stopRequested = false;
    try {
      onProgress({ type: "status", stage: "preparing", elapsedSec: 0 });
      await this.ensureLaunched();
      await ensureProjectThread(this, { projectKey });
      let page = await this.getPageTarget();
      if (!page) throw new Error("Вкладка Gemini Web не найдена.");

      let appliedModel = model;
      if (model) appliedModel = await applyModel(page, model).catch(() => model);
      if (reasoning && this.appliedReasoning.toLowerCase() !== reasoning.toLowerCase()) {
        const rr = await applyReasoning(page, reasoning, { silentIfMissing: true }).catch(() => null);
        if (rr?.chosen) {
          this.appliedReasoning = rr.chosen;
          if (rr.options?.length) this.cachedReasoning = rr.options;
        }
      }

      await withCdpSocket(page.webSocketDebuggerUrl, (send) => clearComposerAttachments(send), 6000).catch(() => {});
      if (attachments.length) {
        onProgress({ type: "status", stage: "uploading", elapsedSec: 0 });
        await uploadAttachments(page, attachments);
      }

      const pre = await withCdpSocket(page.webSocketDebuggerUrl, async (send) => {
        await setFocus(send, true);
        const st = await evalJs(send, INSPECT_EXPR);
        if (st.isLogin) {
          await this.setVisible(true);
          throw new Error("Нужно войти в Google на открывшемся окне Chrome, затем снова нажать отправку.");
        }
        if (!st.ready) throw new Error("Страница Gemini Web ещё не загрузилась. Нажмите Alt+G, чтобы проверить.");
        if (!(await evalJs(send, FOCUS_INPUT_EXPR))) throw new Error("Не найдено поле ввода на gemini.google.com");
        await pressKey(send, "a", "KeyA", 65, 2);
        await sleep(25);
        await pressKey(send, "Backspace", "Backspace", 8);
        await sleep(30);
        await send("Input.insertText", { text: prompt });
        await sleep(250);
        const rect = await evalJs(send, SEND_BTN_RECT_EXPR);
        if (rect) await realClick(send, rect.x, rect.y);
        else await pressKey(send, "Enter", "Enter", 13);
        return st;
      }, 20000);

      const started = Date.now();
      let sawActivity = false, retriedSend = false, stableTicks = 0, lastReply = "", lastImgCount = 0, lastEmitted = "", lastStatusSec = -1, lastChangeAt = started;

      while (Date.now() - started < timeoutMs) {
        const elapsedSec = Math.max(1, Math.round((Date.now() - started) / 1000));
        if (this.stopRequested) return { ok: true, reply: lastReply || "(Остановлено)", images: [], stopped: true, model: appliedModel, reasoning };
        await sleep(650);
        let cur, imgs = [];
        try {
          const freshPage = await this.getPageTarget();
          if (!freshPage) continue;
          page = freshPage;
          const res = await withCdpSocket(freshPage.webSocketDebuggerUrl, async (send) => {
            const st = await evalJs(send, INSPECT_EXPR);
            if (!st.generating && (st.responseCount > pre.responseCount || st.lastText !== pre.lastText) && st.lastImgCount > 0) {
              return { st, extracted: await evalJs(send, EXTRACT_IMAGES_EXPR, { timeoutMs: 20000 }) };
            }
            return { st, extracted: null };
          }, 25000);
          cur = res.st;
          if (Array.isArray(res.extracted)) imgs = res.extracted;
        } catch { continue; }

        const changed = cur.responseCount > pre.responseCount || (cur.lastText && cur.lastText !== pre.lastText);
        if (cur.generating || changed) sawActivity = true;
        if (changed && cur.lastText && cur.lastText !== lastEmitted) {
          lastEmitted = cur.lastText;
          lastChangeAt = Date.now();
          onProgress({ type: "delta", reply: cur.lastText, generating: cur.generating, elapsedSec });
        } else if (elapsedSec !== lastStatusSec) {
          lastStatusSec = elapsedSec;
          onProgress({ type: "status", stage: cur.generating ? "thinking" : "waiting", elapsedSec });
        }

        if (!sawActivity && !retriedSend && Date.now() - started > 9000 && cur.inputLen >= 2) {
          retriedSend = true;
          await withCdpSocket(page.webSocketDebuggerUrl, async (send) => {
            await setFocus(send, true);
            const rect = await evalJs(send, SEND_BTN_RECT_EXPR);
            if (rect) await realClick(send, rect.x, rect.y);
            await sleep(150);
            await pressKey(send, "Enter", "Enter", 13);
          }, 8000).catch(() => {});
          continue;
        }
        if (!sawActivity && Date.now() - started > 28000) throw new Error("Gemini Web не начал отвечать за 28с. Нажмите Alt+G, чтобы проверить окно Chrome.");
        if (cur.errorText && !cur.generating) throw new Error(`Gemini Web: ${cur.errorText}`);

        const isImgProgress = /создание изображения|создаю изображение|генерирую изображение|генерация изображения|nano banana|imagen|creating image|generating image|making image/i.test(cur.lastText || "");
        const looksImg = isImgProgress || /изображение готово|вот изображение|image is ready|here(?:'s| is) (?:the|your) image/i.test(cur.lastText || "");
        const idleMs = Date.now() - lastChangeAt;
        const stalledDone = !isImgProgress && changed && Boolean(cur.lastText) && cur.lastText === lastReply && idleMs >= (looksImg ? 45000 : 25000);
        if (changed && (!cur.generating || stalledDone)) {
          if (cur.lastText === lastReply && cur.lastImgCount === lastImgCount) {
            stableTicks += 1;
            if (stalledDone || stableTicks >= (lastImgCount > 0 ? 2 : isImgProgress ? 14 : looksImg ? 8 : 3)) {
              const savedImgs = this.saveImages(imgs);
              if (/\/app\/[a-z0-9]+/i.test(cur.url || "")) {
                const existing = getProjectChat(projectKey);
                setProjectChat(projectKey, { projectId, projectName, geminiUrl: cur.url });
                if (!skipRename && projectName && existing?.renamedTo !== projectName) {
                  onProgress({ type: "status", stage: "renaming", elapsedSec });
                  if (await renameChatToProject(page, projectName)) {
                    setProjectChat(projectKey, { renamedTo: projectName });
                  }
                }
              }
              return { ok: true, reply: lastReply, images: savedImgs, url: cur.url, model: appliedModel, reasoning };
            }
          } else { lastReply = cur.lastText || ""; lastImgCount = cur.lastImgCount || 0; stableTicks = 0; lastChangeAt = Date.now(); }
        } else {
          if (cur.lastText && cur.lastText !== lastReply) lastChangeAt = Date.now();
          if ((cur.lastImgCount || 0) !== lastImgCount) lastChangeAt = Date.now();
          lastReply = cur.lastText || lastReply;
          lastImgCount = cur.lastImgCount || lastImgCount;
          stableTicks = 0;
        }
      }
      if (lastReply) return { ok: true, reply: lastReply, images: [], partial: true, model: appliedModel, reasoning };
      throw new Error("Таймаут ожидания ответа от Gemini Web.");
    } finally { this.busy = false; }
  }
}
