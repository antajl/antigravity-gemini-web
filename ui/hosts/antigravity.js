const GWA_HOST = {
  id: "antigravity",
  name: "Antigravity",
  usageProvider: "antigravity",
  shortWindowMs: 5 * 60 * 60 * 1000,
  shortWindowTag: () => `5${gwaT("hourUnit")}`,
  shortWindowFull: () => gwaT("usage5hFull"),
  forwardLabel: () => gwaT("sendToAgy"),
  forwardTitle: () => gwaT("sendToAgyTitle"),
  sendBtnSelector: 'button[type="submit"], button[aria-label*="Send" i], [data-testid="input-send-button"], [data-testid="send-button"]',

  findComposer: () => document.querySelector(".surface-composer"),
  findInput: (comp) => comp && comp.querySelector('[contenteditable="true"], textarea'),
  findViewport: () => document.querySelector('[data-testid="autoscroll-viewport"]'),
  findAttachStripParent: (comp) => (comp ? comp.firstElementChild || comp : null),
  getStyleRefEl: (comp) => comp && comp.querySelector('[data-testid="model-selector-trigger"]'),

  detectTheme() {
    const b = document.body;
    const root = document.documentElement;
    const cls = `${b?.className || ""} ${root?.className || ""}`.toLowerCase();
    if (/\b(theme-light|light-theme|light)\b/.test(cls)) return "light";
    if (/\b(theme-dark|dark-theme|dark)\b/.test(cls)) return "dark";
    return "";
  },

  findLexicalCmd(ed, typeName) {
    if (!ed?._commands) return null;
    for (const k of ed._commands.keys()) if (k && k.type === typeName) return k;
    return null;
  },

  clearInput(inp) {
    if (!inp) return;
    if (inp.tagName === "TEXTAREA") { inp.value = ""; inp.dispatchEvent(new Event("input", { bubbles: true })); return; }
    inp.focus();
    const ed = inp.__lexicalEditor;
    if (ed && ed._commands && typeof ed.dispatchCommand === "function") {
      const selAll = this.findLexicalCmd(ed, "SELECT_ALL_COMMAND");
      const remTxt = this.findLexicalCmd(ed, "REMOVE_TEXT_COMMAND");
      if (selAll && remTxt) {
        ed.dispatchCommand(selAll, new KeyboardEvent("keydown", { key: "a", ctrlKey: true, cancelable: true }));
        ed.dispatchCommand(remTxt, new InputEvent("beforeinput", { inputType: "deleteContentBackward", cancelable: true }));
        return;
      }
    }
    const sel = window.getSelection();
    if (sel) { sel.removeAllRanges(); const rg = document.createRange(); rg.selectNodeContents(inp); sel.addRange(rg); }
    inp.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true }));
    if ((inp.innerText || "").trim()) {
      document.execCommand("selectAll", false, null);
      document.execCommand("delete", false, null);
      inp.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  },

  setInputText(inp, value, getText, moveCaret) {
    this.clearInput(inp);
    inp.focus();
    const ed = inp.__lexicalEditor;
    if (ed && typeof ed.dispatchCommand === "function") {
      const pasteCmd = this.findLexicalCmd(ed, "PASTE_COMMAND");
      if (pasteCmd) {
        try {
          const dt = new DataTransfer();
          dt.setData("text/plain", value);
          let ev;
          try { ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }); }
          catch { ev = { clipboardData: dt, preventDefault() {}, stopPropagation() {} }; }
          if (!ev.clipboardData || !ev.clipboardData.getData("text/plain")) ev = { clipboardData: dt, preventDefault() {}, stopPropagation() {} };
          ed.dispatchCommand(pasteCmd, ev);
        } catch {}
      }
      if (!getText(inp) && value.trim()) {
        const insertCmd = this.findLexicalCmd(ed, "CONTROLLED_TEXT_INSERTION_COMMAND");
        if (insertCmd) { try { ed.dispatchCommand(insertCmd, value); } catch {} }
      }
    }
    if (!getText(inp) && value.trim()) { try { inp.focus(); document.execCommand("insertText", false, value); } catch {} }
    if (getText(inp)) { moveCaret(inp); return true; }
    return false;
  },

  syncPlaceholder(comp, active) {
    if (!comp) return;
    const p = Array.from(comp.querySelectorAll("p, span, div")).find((e) => {
      if (e.children.length > 0) return false;
      return e.classList.contains("gwa-ph-swap") || /^Ask anything/i.test((e.textContent || "").trim());
    });
    if (!p) return;
    if (active) {
      if (!p.classList.contains("gwa-ph-swap")) p.classList.add("gwa-ph-swap");
      if (p.getAttribute("data-gwa-ph") !== PLACEHOLDER_TEXT) p.setAttribute("data-gwa-ph", PLACEHOLDER_TEXT);
    } else if (p.classList.contains("gwa-ph-swap")) {
      p.classList.remove("gwa-ph-swap");
      p.removeAttribute("data-gwa-ph");
    }
  },

  syncNativeControls(comp, active) {
    if (!comp) return;
    const modelBtn = comp.querySelector('[data-testid="model-selector-trigger"]');
    const addCtxBtn = comp.querySelector('[data-testid="add-context-button"]');
    const permBtn = comp.querySelector('[data-testid="permissions-selector-trigger"]');
    if (active) {
      if (!comp.classList.contains("gwa-composer-active")) comp.classList.add("gwa-composer-active");
      if (modelBtn && !modelBtn.classList.contains("gwa-hide-native")) modelBtn.classList.add("gwa-hide-native");
      if (addCtxBtn && !addCtxBtn.classList.contains("gwa-hide-native")) addCtxBtn.classList.add("gwa-hide-native");
      if (permBtn && !permBtn.classList.contains("gwa-dim-native")) {
        permBtn.classList.add("gwa-dim-native");
        permBtn.setAttribute("aria-disabled", "true");
      }
    } else {
      gwaRestoreNativeControls();
    }
    this.syncPlaceholder(comp, active);
  },

  mountControls(comp, { attachBtn, modelBtn, rightGroup, usageFn }) {
    const nativeAddCtx = comp.querySelector('[data-testid="add-context-button"]');
    if (nativeAddCtx) nativeAddCtx.parentElement.insertBefore(attachBtn, nativeAddCtx);

    const nativeModel = comp.querySelector('[data-testid="model-selector-trigger"]');
    if (nativeModel && !nativeModel.querySelector(".gwa-agy-icon")) {
      const holder = document.createElement("span");
      holder.className = "gwa-agy-badge";
      holder.innerHTML = AGY_SVG;
      nativeModel.insertBefore(holder, nativeModel.firstChild);
    }
    const modelRow = nativeModel?.parentElement || comp.querySelector("button")?.parentElement;
    if (!modelRow) return false;

    if (nativeModel && nativeModel.parentElement === modelRow) modelRow.insertBefore(modelBtn, nativeModel);
    else modelRow.appendChild(modelBtn);

    let child = nativeModel || modelBtn;
    let flexRow = child.parentElement;
    while (flexRow && flexRow !== comp) {
      const cs = getComputedStyle(flexRow);
      if (cs.display === "flex" && cs.flexDirection === "row" && flexRow.children.length >= 2) break;
      child = flexRow;
      flexRow = flexRow.parentElement;
    }
    if (flexRow && flexRow !== comp) flexRow.insertBefore(rightGroup, child.nextSibling);
    else modelRow.appendChild(rightGroup);
    if (usageFn) usageFn(comp, nativeModel, flexRow);
    return true;
  },

  mountUsagePill(comp, pill, nativeModel, flexRow) {
    const footer = flexRow?.parentElement;
    if (footer && footer !== comp && footer.children.length >= 2) footer.insertBefore(pill, footer.lastElementChild);
    else if (flexRow && flexRow !== comp) flexRow.appendChild(pill);
    else comp.appendChild(pill);
  },

  getConvId() {
    const m = location.pathname.match(/\/c\/([a-f0-9-]{8,64})/i);
    if (m) return m[1];
    const { projectId, projectName } = this.getProjectInfo();
    const scope = String(projectId || "").trim() || String(projectName || "").trim().toLowerCase() || "global";
    return `draft:${scope}`;
  },

  getProjectInfo() {
    let projectId = "";
    try { projectId = new URL(location.href).searchParams.get("project") || ""; } catch {}
    const known = Array.from(document.querySelectorAll('[data-testid="project-header-name"], [data-testid="project-header-label"]'))
      .map((el) => (el.textContent || "").trim())
      .filter(Boolean);
    const title = String(document.title || "").trim();
    let projectName = "";
    if (title) {
      const parts = title.split(" - ").map((s) => s.trim()).filter(Boolean);
      if (parts.length >= 2) {
        const withoutApp = parts[parts.length - 1].toLowerCase() === "antigravity" ? parts.slice(0, -1) : parts;
        if (withoutApp.length >= 1) {
          const matched = withoutApp.slice().reverse().find((seg) => known.some((k) => k.toLowerCase() === seg.toLowerCase()));
          projectName = matched || withoutApp[withoutApp.length - 1];
        }
      }
    }
    return { projectId, projectName };
  },

  findHostContainer(vp) {
    if (!vp) return null;
    const headings = Array.from(vp.querySelectorAll("h5, h6")).filter(
      (h) => !h.closest(".gwa-turn") && /^(you said|agent said)$/i.test((h.textContent || "").trim())
    );
    if (headings.length >= 2) {
      let a = headings[0];
      const b = headings[headings.length - 1];
      while (a && a !== vp && !a.contains(b)) a = a.parentElement;
      if (a && a !== vp) return a;
    }
    return vp.querySelector("div.relative.flex.flex-col.gap-y-3") || vp.firstElementChild || vp;
  },

  isUserHeading: (el) => !el.closest(".gwa-turn") && /^you said$/i.test((el.textContent || "").trim()),

  findAgentReplyContainers(vp) {
    if (!vp) return [];
    return Array.from(vp.querySelectorAll("h5, h6"))
      .filter((h) => !h.closest(".gwa-turn, #gwa-thread") && /^agent said$/i.test((h.textContent || "").trim()))
      .map((h) => h.parentElement)
      .filter(Boolean);
  },

  extractElementText(container, maxChars = 3500) {
    if (!container) return "";
    const clone = container.cloneNode(true);
    clone.querySelectorAll("button").forEach((btn) => {
      const isInlineLink =
        Boolean(btn.closest("p, li, td, th, h1, h2, h3, h4")) &&
        !btn.closest("[data-testid='worked-for-collapsible'], [data-testid='step-plan'], .gwa-check-row");
      if (isInlineLink) {
        const txt = (btn.textContent || "").trim();
        btn.replaceWith(txt ? `\`${txt}\`` : "");
      } else {
        btn.remove();
      }
    });
    clone
      .querySelectorAll("h5, h6, style, script, noscript, [data-testid='worked-for-collapsible'], [data-testid='step-plan'], .gwa-turn, .gwa-check-row, #gwa-thread, svg")
      .forEach((el) => el.remove());
    clone.querySelectorAll("span, time").forEach((el) => {
      if (el.children.length === 0 && /^(\d+[smhd]\s+ago|just now)$/i.test((el.textContent || "").trim())) el.remove();
    });
    let text = (clone.innerText || clone.textContent || "")
      .replace(/\s*\d+[smhd]\s+ago\s*$/i, "")
      .replace(/\s*just now\s*$/i, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (text.length > maxChars) text = text.slice(0, maxChars) + "...";
    return text;
  },

  extractRecentContext(maxTurns = 8, maxChars = 4200) {
    const vp = this.findViewport();
    if (!vp) return "";
    const entries = [];
    for (const h of vp.querySelectorAll("h5, h6")) {
      if (h.closest(".gwa-turn, #gwa-thread")) continue;
      const label = (h.textContent || "").trim().toLowerCase();
      const isUser = label === "you said";
      const isAgent = label === "agent said";
      if (!isUser && !isAgent) continue;
      const text = this.extractElementText(h.parentElement, 900);
      if (text) entries.push({ role: isUser ? "Пользователь" : "Ассистент (Antigravity)", text });
    }
    const recent = entries.slice(-maxTurns);
    const lines = [];
    let total = 0;
    for (let i = recent.length - 1; i >= 0; i -= 1) {
      const chunk = `[${recent[i].role}]: ${recent[i].text}`;
      if (total + chunk.length > maxChars && lines.length > 0) break;
      lines.unshift(chunk);
      total += chunk.length;
    }
    return lines.join("\n\n");
  },

  detectActiveFamily() {
    const el = document.querySelector('[data-testid="model-selector-trigger"]');
    return /claude|opus|sonnet|haiku|gpt|openai/i.test((el?.textContent || "").trim()) ? "claude" : "gemini";
  },

  poolShortName(group) {
    if (group?.family === "gemini") return "Gemini";
    if (group?.family === "claude") return "Claude / GPT";
    return String(group?.name || "Quotas");
  },
};
