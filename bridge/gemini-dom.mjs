export const INSPECT_EXPR = `(() => {
  const isVis = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden";
  };
  const url = location.href || "";
  const isLogin = /accounts\\.google\\.com/i.test(url) ||
    Boolean(document.querySelector('a[href*="accounts.google.com/ServiceLogin"]')) ||
    Array.from(document.querySelectorAll("a, button")).some((el) =>
      isVis(el) && /^(sign in|войти)$/i.test((el.textContent || "").trim())
    );
  const boxSels = [
    '[contenteditable="true"][role="textbox"]',
    'rich-textarea .ql-editor[contenteditable="true"]',
    'div.ql-editor[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    'textarea[aria-label]'
  ];
  let box = null;
  for (const s of boxSels) {
    const el = document.querySelector(s);
    if (el && isVis(el)) { box = el; break; }
  }
  const inputLen = box ? ((box.innerText || box.value || "").trim().length) : 0;
  const stopSels = [
    'button[data-test-id="stop-button"]',
    'button[data-testid="stop-button"]',
    'button[aria-label*="Stop" i]',
    'button[aria-label*="Остановить" i]',
    'button[aria-label*="Стоп" i]',
    'button.stop-button'
  ];
  const stopBtn = Array.from(document.querySelectorAll(stopSels.join(", "))).find((b) => isVis(b) && !/диктовк|запис|голос|dictat|record|voice|mic/i.test(b.getAttribute("aria-label") || "")) || null;
  const extractCleanText = (el) => {
    const content = el.querySelector("message-content .markdown") || el.querySelector("message-content") || el.querySelector(".model-response-text") || el;
    const skip = (n) => n.nodeType === 1 && n.matches('button, [role="toolbar"], [role="menu"], svg, style, script, .code-block-decoration, .copy-button');
    const inlineMd = (n) => {
      if (n.nodeType === 3) return n.nodeValue || "";
      if (n.nodeType !== 1 || skip(n)) return "";
      const tag = n.tagName.toLowerCase();
      if (tag === "br") return "\\n";
      if (tag === "code" && !n.closest("pre")) return "\\\`" + (n.textContent || "") + "\\\`";
      const inner = Array.from(n.childNodes).map(inlineMd).join("");
      if (tag === "strong" || tag === "b") return inner.trim() ? "**" + inner.trim() + "**" : "";
      if (tag === "em" || tag === "i") return inner.trim() ? "*" + inner.trim() + "*" : "";
      if (tag === "a" && /^https?:\\/\\//i.test(n.getAttribute("href") || "")) return "[" + (inner.trim() || n.getAttribute("href")) + "](" + n.getAttribute("href") + ")";
      return inner;
    };
    const blockMd = (n, depth = 0) => {
      if (n.nodeType === 3) return (n.nodeValue || "").trim() ? (n.nodeValue || "") : "";
      if (n.nodeType !== 1 || skip(n)) return "";
      const tag = n.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) { const t = inlineMd(n).replace(/\\s+/g, " ").trim(); return t ? "#".repeat(Math.min(4, Number(tag[1]))) + " " + t + "\\n\\n" : ""; }
      if (tag === "pre") {
        const codeEl = n.querySelector("code") || n;
        const m = String(codeEl.className || "").match(/language-([\\w-]+)/i);
        return "\\\`\\\`\\\`" + (m ? m[1] : "") + "\\n" + (codeEl.textContent || "").replace(/\\n$/, "") + "\\n\\\`\\\`\\\`\\n\\n";
      }
      if (tag === "hr") return "\\n---\\n\\n";
      if (tag === "table") {
        const rows = Array.from(n.querySelectorAll("tr")).map((tr) => Array.from(tr.querySelectorAll("th, td")).map((c) => inlineMd(c).replace(/\\s+/g, " ").trim().replace(/\\|/g, "\\\\|"))).filter((r) => r.length);
        if (!rows.length) return "";
        return ["| " + rows[0].join(" | ") + " |", "| " + rows[0].map(() => "---").join(" | ") + " |", ...rows.slice(1).map((r) => "| " + r.join(" | ") + " |")].join("\\n") + "\\n\\n";
      }
      if (tag === "ul" || tag === "ol") {
        const items = Array.from(n.children).filter((c) => c.tagName && c.tagName.toLowerCase() === "li");
        const indent = "  ".repeat(depth);
        return items.map((li, idx) => {
          const sub = []; let headTxt = "";
          for (const ch of li.childNodes) {
            if (ch.nodeType === 1 && /^(ul|ol)$/i.test(ch.tagName)) sub.push(blockMd(ch, depth + 1));
            else if (ch.nodeType === 1 && /^(p|div)$/i.test(ch.tagName)) headTxt += (headTxt ? " " : "") + inlineMd(ch).trim();
            else headTxt += inlineMd(ch);
          }
          return indent + (tag === "ol" ? (idx + 1) + ". " : "- ") + headTxt.replace(/[ \\t]+/g, " ").trim() + (sub.length ? "\\n" + sub.join("").replace(/\\n+$/, "") : "");
        }).join("\\n") + "\\n\\n";
      }
      if (tag === "blockquote") { const t = Array.from(n.childNodes).map((c) => blockMd(c, depth)).join("").trim(); return t ? t.split("\\n").map((l) => "> " + l).join("\\n") + "\\n\\n" : ""; }
      if (tag === "p") { const t = inlineMd(n).replace(/[ \\t]+\\n/g, "\\n").trim(); return t ? t + "\\n\\n" : ""; }
      if (/^(div|section|article|message-content|code-block)$/.test(tag)) {
        const hasBlock = Array.from(n.children).some((c) => /^(p|div|h[1-6]|ul|ol|pre|table|blockquote|section|article|code-block|hr)$/i.test(c.tagName));
        if (hasBlock) return Array.from(n.childNodes).map((c) => blockMd(c, depth)).join("");
        const t = inlineMd(n).trim(); return t ? t + "\\n\\n" : "";
      }
      return inlineMd(n);
    };
    const md = blockMd(content, 0).replace(/\\n{3,}/g, "\\n\\n").replace(/^(Ответ\\s+Gemini|Gemini\\s+said)\\s*/i, "").trim();
    return md || (content.innerText || "").replace(/\\n{3,}/g, "\\n\\n").trim();
  };
  let respEls = Array.from(document.querySelectorAll('section[data-test-id="model-response"], [data-testid="model-response"], model-response'));
  if (!respEls.length) respEls = Array.from(document.querySelectorAll('response-container .markdown, message-content .markdown'));
  const lastResp = respEls.length ? respEls[respEls.length - 1] : null;
  const lastText = lastResp ? extractCleanText(lastResp) : "";
  const lastImgCount = lastResp
    ? Array.from(lastResp.querySelectorAll("img")).filter((i) => i.naturalWidth >= 150 && i.naturalHeight >= 150).length
    : 0;
  const pendingEls = Array.from(document.querySelectorAll("pending-response")).filter((el) => isVis(el) && !el.querySelector("message-content") && !(lastResp && (lastResp.compareDocumentPosition(el) & 2)));
  const errorText = Array.from(document.querySelectorAll('[role="alert"], .error-message, snack-bar-container, simple-snack-bar'))
    .map((e) => (isVis(e) ? (e.innerText || "").trim() : ""))
    .find((t) => /something went wrong|unable to process|rate limit|что-то пошло не так|произошла ошибка|не удалось создать ответ|слишком много запросов|повторите попытку/i.test(t)) || "";
  const modeBtn = document.querySelector('button[data-test-id="bard-mode-menu-button"]');
  const currentModel = modeBtn ? (modeBtn.innerText || "").trim().replace(/\\s+/g, " ") : "";
  const attachmentCount = document.querySelectorAll("gem-attachment, uploader-file-preview").length;
  const attachmentLoading = document.querySelectorAll(".gem-attachment-content.loading, uploader-file-preview mat-progress-spinner").length > 0;
  return { url, ready: Boolean(box) && !isLogin, isLogin, inputLen, generating: Boolean(stopBtn) || pendingEls.length > 0, responseCount: respEls.length, lastText, lastImgCount, errorText, currentModel, attachmentCount, attachmentLoading };
})()`;

export const FOCUS_INPUT_EXPR = `(() => {
  const sels = [
    '[contenteditable="true"][role="textbox"]',
    'rich-textarea .ql-editor[contenteditable="true"]',
    'div.ql-editor[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    'textarea[aria-label]'
  ];
  for (const s of sels) {
    const el = document.querySelector(s);
    if (el && el.getBoundingClientRect().width > 0) { el.focus(); el.click(); return true; }
  }
  return false;
})()`;

export const SEND_BTN_RECT_EXPR = `(() => {
  const isVis = (el) => el && el.getBoundingClientRect().width > 0 && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden";
  const isEnabled = (el) => el && !el.disabled && el.getAttribute("aria-disabled") !== "true";
  const sels = [
    'button[data-test-id="send-button"]',
    'button[data-testid="send-button"]',
    'gem-icon-button.send-button button',
    'button.send-button',
    'button[aria-label*="Отправить" i]',
    'button[aria-label*="Send message" i]',
    'button[aria-label*="Send" i]'
  ];
  for (const sel of sels) {
    const btn = Array.from(document.querySelectorAll(sel)).find((el) => isVis(el) && isEnabled(el));
    if (btn) { const r = btn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  }
  return null;
})()`;

export const STOP_BTN_RECT_EXPR = `(() => {
  const sels = [
    'button[data-test-id="stop-button"]',
    'button[data-testid="stop-button"]',
    'button[aria-label*="Остановить" i]',
    'button[aria-label*="Стоп" i]',
    'button[aria-label*="Stop" i]',
    'button.stop-button'
  ];
  const btn = Array.from(document.querySelectorAll(sels.join(", "))).find((el) => el.getBoundingClientRect().width > 0);
  if (!btn) return null;
  const r = btn.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

export const MODE_BTN_RECT_EXPR = `(() => {
  const b = document.querySelector('button[data-test-id="bard-mode-menu-button"]');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, current: (b.innerText || "").trim() };
})()`;

export const READ_MODELS_EXPR = `(() => {
  const nodes = Array.from(document.querySelectorAll('[role="menuitemradio"], [role="menuitem"], .mat-mdc-menu-item')).filter((el) => {
    if (!el || el.getBoundingClientRect().width === 0) return false;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
    if (el.closest('button[data-test-id="bard-mode-menu-button"]')) return false;
    return true;
  });
  const out = [];
  const seen = new Set();
  for (const el of nodes) {
    const raw = (el.innerText || "").trim().replace(/\\s+/g, " ");
    if (!raw || raw.length > 100) continue;
    if (/уровень рассуждений|reasoning|thinking level|загрузить|добавить с google|upload|drive/i.test(raw)) continue;
    const lines = (el.innerText || "").split("\\n").map((s) => s.trim()).filter(Boolean);
    let label = lines[0] || "";
    let desc = "";
    if (lines.length >= 2) {
      if (lines[0].length <= lines[1].length) { label = lines[0]; desc = lines[1]; }
      else { label = lines[1]; desc = lines[0]; }
    }
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    const r = el.getBoundingClientRect();
    out.push({ id: key, name: label, desc, checked: el.getAttribute("aria-checked") === "true" || el.classList.contains("selected"), x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }
  return out;
})()`;

export const REASONING_TRIGGER_RECT_EXPR = `(() => {
  const els = Array.from(document.querySelectorAll('[role="menuitem"], [role="menuitemradio"], .mat-mdc-menu-item')).filter((e) => e.getBoundingClientRect().width > 0);
  const found = els.find((e) => /уровень рассуждений|reasoning|thinking level/i.test(e.innerText || ""));
  if (!found) return null;
  const r = found.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

export const READ_REASONING_OPTIONS_EXPR = `(() => {
  const knownRe = /^(низкий|средний|высокий|low|medium|high)$/i;
  const nodes = Array.from(document.querySelectorAll('[role="menuitemradio"], [role="menuitem"], .mat-mdc-menu-item')).filter((e) => e.getBoundingClientRect().width > 0);
  const out = [];
  const seen = new Set();
  for (const el of nodes) {
    const lines = (el.innerText || "").split("\\n").map((s) => s.trim()).filter(Boolean);
    if (!lines.length || !knownRe.test(lines[0])) continue;
    const key = lines[0].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const r = el.getBoundingClientRect();
    out.push({ id: key, name: lines[0], desc: lines.slice(1).join(" "), checked: el.getAttribute("aria-checked") === "true" || el.classList.contains("selected"), x: r.left + r.width / 2, y: r.top + r.height / 2 });
  }
  return out;
})()`;

export const CLEAR_ATTACHMENTS_EXPR = `(() => {
  const sels = [
    'gem-icon-button.gem-attachment-close-button button',
    'uploader-file-preview button[aria-label^="close " i]',
    'uploader-file-preview button[aria-label*="удалить" i]',
    'uploader-file-preview button[aria-label*="remove" i]',
    'gem-attachment button[aria-label^="close " i]'
  ];
  const btns = Array.from(document.querySelectorAll(sels.join(", "))).filter((b) => b.getBoundingClientRect().width > 0);
  btns.forEach((b) => b.click());
  return btns.length;
})()`;

export const CHAT_ACTIONS_BTN_RECT_EXPR = `(() => {
  const topBtn = Array.from(document.querySelectorAll('button')).find((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.top < 100 && /меню действий с чатом|conversation actions|chat actions/i.test(el.getAttribute('aria-label') || '');
  });
  if (topBtn) { const r = topBtn.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  const idMatch = location.pathname.match(/\\/app\\/([a-z0-9]+)/i);
  if (idMatch) {
    const link = document.querySelector('a[href*="' + idMatch[1] + '"]');
    const row = link?.closest('gem-nav-list-item, [data-test-id="conversation"], li') || link?.parentElement;
    const more = row && Array.from(row.querySelectorAll('button')).find((b) => /дополнительные параметры|more options/i.test(b.getAttribute('aria-label') || ''));
    if (more && more.getBoundingClientRect().width > 0) { const r = more.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  }
  return null;
})()`;

export const RENAME_MENU_ITEM_RECT_EXPR = `(() => {
  const el = document.querySelector('[data-test-id="rename-button"]') ||
    Array.from(document.querySelectorAll('[role="menuitem"], .mat-mdc-menu-item')).find((e) => e.getBoundingClientRect().width > 0 && /переименовать|rename/i.test(e.innerText || ''));
  if (!el || el.getBoundingClientRect().width === 0) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

export const RENAME_DIALOG_INPUT_RECT_EXPR = `(() => {
  const d = document.querySelector('[role="dialog"], mat-dialog-container');
  const inp = d && d.querySelector('input[type="text"], input:not([type="hidden"])');
  if (!inp || inp.getBoundingClientRect().width === 0) return null;
  inp.focus();
  const r = inp.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, value: inp.value || "" };
})()`;

export const RENAME_CONFIRM_BTN_RECT_EXPR = `(() => {
  const d = document.querySelector('[role="dialog"], mat-dialog-container');
  if (!d) return null;
  const btn = Array.from(d.querySelectorAll('button')).find((b) => !b.disabled && b.getBoundingClientRect().width > 0 && /^(изменить|переименовать|сохранить|rename|save)$/i.test((b.innerText || '').trim()));
  if (!btn) return null;
  const r = btn.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`;

export const EXTRACT_IMAGES_EXPR = `(() => {
  const containers = document.querySelectorAll('section[data-test-id="model-response"], [data-testid="model-response"], model-response, response-container');
  const last = containers.length ? containers[containers.length - 1] : null;
  if (!last) return [];
  const imgs = Array.from(last.querySelectorAll("img")).filter((img) => img.complete && img.naturalWidth >= 150 && img.naturalHeight >= 150).slice(0, 4);
  const out = [];
  for (const img of imgs) {
    try {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      const dataUrl = c.toDataURL("image/jpeg", 0.92);
      const comma = dataUrl.indexOf(",");
      if (comma < 0) continue;
      out.push({ alt: (img.alt || "Gemini Image").replace(/[\\[\\]()\\r\\n]+/g, " ").trim().slice(0, 80) || "Gemini Image", b64: dataUrl.slice(comma + 1), w: img.naturalWidth, h: img.naturalHeight });
    } catch {}
  }
  return out;
})()`;
