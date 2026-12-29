import { GEMINI_URL, sleep } from "./config.mjs";
import { evalJs, pressKey, realClick, setFileInputFiles, setFocus, withCdpSocket } from "./cdp.mjs";
import { clearProjectChat, getProjectChat } from "./store.mjs";
import {
  CHAT_ACTIONS_BTN_RECT_EXPR,
  CLEAR_ATTACHMENTS_EXPR,
  INSPECT_EXPR,
  MODE_BTN_RECT_EXPR,
  READ_MODELS_EXPR,
  READ_REASONING_OPTIONS_EXPR,
  REASONING_TRIGGER_RECT_EXPR,
  RENAME_CONFIRM_BTN_RECT_EXPR,
  RENAME_DIALOG_INPUT_RECT_EXPR,
  RENAME_MENU_ITEM_RECT_EXPR,
} from "./gemini-dom.mjs";

const MEDIA_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|mp4|webm|mov)$/i;

export async function fetchModelsAndReasoning(page) {
  return withCdpSocket(
    page.webSocketDebuggerUrl,
    async (send) => {
      await setFocus(send, true);
      const trigger = await evalJs(send, MODE_BTN_RECT_EXPR);
      if (!trigger) return { models: [], reasoning: [] };
      await realClick(send, trigger.x, trigger.y);
      await sleep(350);
      const items = await evalJs(send, READ_MODELS_EXPR);
      let reasoning = [];
      const rTrig = await evalJs(send, REASONING_TRIGGER_RECT_EXPR);
      if (rTrig) {
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rTrig.x, y: rTrig.y }).catch(() => {});
        await sleep(350);
        const rItems = await evalJs(send, READ_REASONING_OPTIONS_EXPR);
        if (Array.isArray(rItems)) {
          reasoning = rItems.map(({ id, name, desc, checked }) => ({ id, name, desc, checked }));
        }
      }
      await pressKey(send, "Escape", "Escape", 27);
      await sleep(100);
      await pressKey(send, "Escape", "Escape", 27);
      const models = Array.isArray(items)
        ? items.map(({ id, name, desc, checked }) => ({ id, name, desc, checked }))
        : [];
      return { models, reasoning };
    },
    12000
  );
}

export async function applyModel(page, targetName) {
  const needle = String(targetName || "").trim().toLowerCase();
  if (!needle) throw new Error("Не указана модель");
  return withCdpSocket(
    page.webSocketDebuggerUrl,
    async (send) => {
      await setFocus(send, true);
      const trigger = await evalJs(send, MODE_BTN_RECT_EXPR);
      if (!trigger) throw new Error("Не найдена кнопка выбора модели на gemini.google.com");
      if (trigger.current.toLowerCase().includes(needle)) return trigger.current;
      await realClick(send, trigger.x, trigger.y);
      await sleep(350);
      const items = await evalJs(send, READ_MODELS_EXPR);
      const match = (items || []).find(
        (m) => m.name.toLowerCase() === needle || m.name.toLowerCase().includes(needle) || m.id === needle
      );
      if (!match) {
        await pressKey(send, "Escape", "Escape", 27);
        throw new Error(`Модель "${targetName}" не найдена`);
      }
      await realClick(send, match.x, match.y);
      await sleep(350);
      return match.name;
    },
    12000
  );
}

export async function applyReasoning(page, targetName, { silentIfMissing = false } = {}) {
  const needle = String(targetName || "").trim().toLowerCase();
  if (!needle) return null;
  return withCdpSocket(
    page.webSocketDebuggerUrl,
    async (send) => {
      await setFocus(send, true);
      const trigger = await evalJs(send, MODE_BTN_RECT_EXPR);
      if (!trigger) {
        if (silentIfMissing) return null;
        throw new Error("Не найдена кнопка выбора модели на gemini.google.com");
      }
      await realClick(send, trigger.x, trigger.y);
      await sleep(350);
      const rTrig = await evalJs(send, REASONING_TRIGGER_RECT_EXPR);
      if (!rTrig) {
        await pressKey(send, "Escape", "Escape", 27);
        if (silentIfMissing) return null;
        throw new Error("Меню уровня рассуждений не найдено");
      }
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: rTrig.x, y: rTrig.y });
      await sleep(350);
      const items = await evalJs(send, READ_REASONING_OPTIONS_EXPR);
      const match = (items || []).find((m) => m.name.toLowerCase() === needle || m.id === needle);
      if (!match) {
        await pressKey(send, "Escape", "Escape", 27);
        await sleep(80);
        await pressKey(send, "Escape", "Escape", 27);
        if (silentIfMissing) return null;
        throw new Error(`Уровень "${targetName}" не найден`);
      }
      await realClick(send, match.x, match.y);
      await sleep(250);
      return {
        chosen: match.name,
        options: (items || []).map(({ id, name, desc }) => ({
          id,
          name,
          desc,
          checked: name.toLowerCase() === match.name.toLowerCase(),
        })),
      };
    },
    12000
  );
}

export async function clearComposerAttachments(send) {
  const removed = await evalJs(send, CLEAR_ATTACHMENTS_EXPR).catch(() => 0);
  if (removed > 0) await sleep(200);
  return removed;
}

export async function uploadAttachments(page, attachments) {
  if (!Array.isArray(attachments) || !attachments.length) return;
  const mediaPaths = [];
  const docPaths = [];
  for (const att of attachments) {
    const isMedia = /^(image|video)\//i.test(att.mime || "") || MEDIA_EXT_RE.test(att.name || att.path || "");
    if (isMedia) mediaPaths.push(att.path);
    else docPaths.push(att.path);
  }

  await withCdpSocket(
    page.webSocketDebuggerUrl,
    async (send) => {
      await send("DOM.enable").catch(() => {});
      await setFocus(send, true);
      if (mediaPaths.length) {
        const ok =
          (await setFileInputFiles(send, 'input.hidden-file-input[accept*="image/*"]', mediaPaths)) ||
          (await setFileInputFiles(send, 'input[type="file"][accept*="image"]', mediaPaths)) ||
          (await setFileInputFiles(send, 'input[type="file"]', mediaPaths));
        if (!ok) throw new Error("Не найден input для загрузки изображений на gemini.google.com");
        await sleep(250);
      }
      if (docPaths.length) {
        const ok =
          (await setFileInputFiles(send, 'input.hidden-file-input[accept*=".txt"]', docPaths)) ||
          (await setFileInputFiles(send, 'input[type="file"]', docPaths));
        if (!ok) throw new Error("Не найден input для загрузки файлов на gemini.google.com");
        await sleep(250);
      }
    },
    15000
  );

  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    await sleep(450);
    const st = await withCdpSocket(page.webSocketDebuggerUrl, (send) => evalJs(send, INSPECT_EXPR), 6000).catch(
      () => null
    );
    if (st && st.attachmentCount >= attachments.length && !st.attachmentLoading) {
      await sleep(200);
      return;
    }
  }
}

async function navigateAndWaitReady(session, targetUrl) {
  const page = await session.getPageTarget();
  if (!page) return;
  await withCdpSocket(page.webSocketDebuggerUrl, (send) => send("Page.navigate", { url: targetUrl }), 10000);
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    await sleep(350);
    const st = await session.getStatus();
    if (st.ready) return st;
  }
  return session.getStatus();
}

export async function ensureProjectThread(session, { projectKey }) {
  if (!projectKey) return;
  const entry = getProjectChat(projectKey);
  const cur = await session.getStatus();
  const curUrl = String(cur.url || "");

  if (entry?.geminiUrl && /\/app\/[a-z0-9]+/i.test(entry.geminiUrl)) {
    const targetId = entry.geminiUrl.match(/\/app\/([a-z0-9]+)/i)?.[1] || "";
    if (!curUrl.includes(`/app/${targetId}`)) {
      const after = await navigateAndWaitReady(session, entry.geminiUrl);
      if (after && !/\/app\/[a-z0-9]+/i.test(String(after.url || ""))) {
        clearProjectChat(projectKey);
      }
    }
    return;
  }

  // New project without a saved chat: move off an unrelated existing conversation
  if (/\/app\/[a-z0-9]+/i.test(curUrl) || (cur.responseCount || 0) > 0) {
    await navigateAndWaitReady(session, GEMINI_URL);
  }
}

export async function renameChatToProject(page, projectName) {
  const title = String(projectName || "").trim().slice(0, 80);
  if (!title) return false;
  try {
    return await withCdpSocket(
      page.webSocketDebuggerUrl,
      async (send) => {
        await setFocus(send, true);
        const actionsBtn = await evalJs(send, CHAT_ACTIONS_BTN_RECT_EXPR);
        if (!actionsBtn) return false;
        await realClick(send, actionsBtn.x, actionsBtn.y);
        await sleep(350);

        const renameItem = await evalJs(send, RENAME_MENU_ITEM_RECT_EXPR);
        if (!renameItem) {
          await pressKey(send, "Escape", "Escape", 27);
          return false;
        }
        await realClick(send, renameItem.x, renameItem.y);
        await sleep(400);

        const inp = await evalJs(send, RENAME_DIALOG_INPUT_RECT_EXPR);
        if (!inp) {
          await pressKey(send, "Escape", "Escape", 27);
          return false;
        }
        await realClick(send, inp.x, inp.y);
        await sleep(40);
        await pressKey(send, "a", "KeyA", 65, 2);
        await sleep(25);
        await pressKey(send, "Backspace", "Backspace", 8);
        await sleep(30);
        await send("Input.insertText", { text: title });
        await sleep(250);

        const confirmBtn = await evalJs(send, RENAME_CONFIRM_BTN_RECT_EXPR);
        if (confirmBtn) await realClick(send, confirmBtn.x, confirmBtn.y);
        else await pressKey(send, "Enter", "Enter", 13);
        await sleep(300);

        const stillOpen = await evalJs(send, `Boolean(document.querySelector('[role="dialog"], mat-dialog-container'))`);
        if (stillOpen) await pressKey(send, "Escape", "Escape", 27);
        return true;
      },
      12000
    );
  } catch {
    return false;
  }
}
