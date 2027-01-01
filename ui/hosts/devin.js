const GWA_HOST = {
  id: "devin",
  name: "Devin",
  usageProvider: "devin",
  shortWindowMs: 24 * 60 * 60 * 1000,
  shortWindowTag: () => `1${gwaT("dayUnit")}`,
  shortWindowFull: () => gwaT("usageDayFull"),
  forwardLabel: () => gwaT("sendToDevin"),
  forwardTitle: () => gwaT("sendToDevinTitle"),
  sendBtnSelector: 'button[aria-label="Send"], button[aria-label*="Send" i]',

  findComposer() {
    const box = document.querySelector('div[role="textbox"][data-slate-editor]');
    if (!box) return null;
    return box.closest('div[class*="border-border-primary"]') || box.closest('div.flex.flex-col') || box.parentElement;
  },

  findInput(comp) {
    return comp && (comp.querySelector('div[role="textbox"][data-slate-editor]') || comp.querySelector('[contenteditable="true"], textarea'));
  },

  findFooter(comp) {
    if (!comp) return null;
    const scope = comp.parentElement || comp;
    const send = scope.querySelector('button[aria-label="Send"]');
    return send?.closest('div.justify-between') || comp.querySelector('div.justify-between') || scope.querySelector('div.justify-between');
  },

  findViewport() {
    const comp = this.findComposer();
    if (!comp) return null;
    const pane = comp.closest('[class*="_devin-pane"], [role="tabpanel"]') || comp.parentElement?.parentElement?.parentElement;
    if (!pane) return null;
    return pane.querySelector('[data-testid*="message" i], [data-testid*="conversation" i], [class*="overflow-y-auto"]') || null;
  },

  findAttachStripParent: (comp) => comp || null,
  getStyleRefEl(comp) {
    const footer = this.findFooter(comp);
    return footer?.querySelector("button") || comp?.querySelector("button") || null;
  },

  detectTheme() {
    const wb = document.querySelector(".monaco-workbench");
    const cls = `${wb?.className || ""} ${document.body?.className || ""} ${document.documentElement?.className || ""}`.toLowerCase();
    if (/\bvs-dark\b|\bhc-black\b|\btheme-dark\b|\bdark\b/.test(cls)) return "dark";
    if (/\bvs\b|\bhc-light\b|\btheme-light\b|\blight\b/.test(cls)) return "light";
    return "";
  },

  selectAllContents(inp) {
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    const rg = document.createRange();
    rg.selectNodeContents(inp);
    sel.addRange(rg);
  },

  clearInput(inp) {
    if (!inp) return;
    if (inp.tagName === "TEXTAREA") {
      inp.value = "";
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    inp.focus();
    this.selectAllContents(inp);
    try {
      inp.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true }));
    } catch {}
    if ((inp.innerText || "").trim()) {
      try {
        document.execCommand("selectAll", false, null);
        document.execCommand("delete", false, null);
      } catch {}
      inp.dispatchEvent(new InputEvent("input", { bubbles: true }));
    }
  },

  setInputText(inp, value, getText, moveCaret) {
    this.clearInput(inp);
    inp.focus();
    this.selectAllContents(inp);
    // Slate listens to beforeinput insertFromPaste (or ClipboardEvent paste) to update internal state
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", value);
      const bi = new InputEvent("beforeinput", {
        inputType: "insertFromPaste",
        dataTransfer: dt,
        bubbles: true,
        cancelable: true,
      });
      inp.dispatchEvent(bi);
    } catch {}
    if (!getText(inp) && value.trim()) {
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", value);
        inp.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      } catch {}
    }
    if (!getText(inp) && value.trim()) {
      try {
        inp.focus();
        document.execCommand("insertText", false, value);
      } catch {}
    }
    if (getText(inp)) {
      moveCaret(inp);
      return true;
    }
    return false;
  },

  syncPlaceholder(comp, active) {
    if (!comp) return;
    const ph = comp.querySelector("[data-slate-placeholder]");
    if (!ph) return;
    if (active) {
      if (!ph.classList.contains("gwa-ph-swap")) ph.classList.add("gwa-ph-swap");
      if (ph.getAttribute("data-gwa-ph") !== PLACEHOLDER_TEXT) ph.setAttribute("data-gwa-ph", PLACEHOLDER_TEXT);
    } else if (ph.classList.contains("gwa-ph-swap")) {
      ph.classList.remove("gwa-ph-swap");
      ph.removeAttribute("data-gwa-ph");
    }
  },

  syncNativeControls(comp, active) {
    if (!comp) return;
    if (active) {
      if (!comp.classList.contains("gwa-composer-active")) comp.classList.add("gwa-composer-active");
    } else {
      gwaRestoreNativeControls();
    }
    this.syncPlaceholder(comp, active);
  },

  mountControls(comp, { attachBtn, modelBtn, rightGroup, usageFn }) {
    const footer = this.findFooter(comp);
    if (!footer) return false;
    const leftSlot = footer.firstElementChild;
    const rightSlot = footer.lastElementChild;

    if (leftSlot && leftSlot !== rightSlot) {
      leftSlot.append(attachBtn, modelBtn);
      leftSlot.insertBefore(rightGroup, null);
    } else {
      footer.append(attachBtn, modelBtn, rightGroup);
    }
    const refEl = footer.querySelector("button");
    if (usageFn) usageFn(comp, refEl, footer);
    return true;
  },

  mountUsagePill(comp, pill, _refEl, footer) {
    if (footer && footer.lastElementChild && footer.children.length >= 2) {
      footer.insertBefore(pill, footer.lastElementChild);
    } else if (footer) {
      footer.appendChild(pill);
    } else {
      comp.appendChild(pill);
    }
  },

  getProjectInfo() {
    const title = String(document.title || "").trim();
    let projectName = "";
    if (title) {
      const parts = title.split(" - ").map((s) => s.trim()).filter(Boolean);
      const filtered = parts.filter((p) => p.toLowerCase() !== "devin");
      if (filtered.length >= 1) projectName = filtered[filtered.length - 1];
    }
    const slug = projectName.toLowerCase().replace(/[^a-z0-9._-]+/g, "_") || "global";
    return { projectId: `devin:${slug}`, projectName };
  },

  getConvId() {
    const { projectId } = this.getProjectInfo();
    return `draft:${projectId || "devin:global"}`;
  },

  findHostContainer(vp) {
    return vp ? vp.firstElementChild || vp : null;
  },

  isUserHeading: () => false,

  // Calibrate message-reply selectors once Devin Desktop is signed in with an open chat thread
  findAgentReplyContainers: () => [],
  extractElementText: () => "",
  extractRecentContext: () => "",

  detectActiveFamily: () => "devin",
  poolShortName: (group) => String(group?.name || "Devin"),
};
