function gwaSyncTheme() {
  const b = document.body;
  const root = document.documentElement;
  if (!b || !root) return;
  let mode = typeof GWA_HOST !== "undefined" && typeof GWA_HOST.detectTheme === "function" ? GWA_HOST.detectTheme() : "";
  if (!mode) {
    const bg = getComputedStyle(b).backgroundColor || "";
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
    if (m && (m[4] === undefined || Number(m[4]) > 0.1)) {
      const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
      mode = lum > 0.55 ? "light" : "dark";
    } else {
      mode = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
  }
  if (root.dataset.gwaTheme !== mode) root.dataset.gwaTheme = mode;
}

function gwaFindComposer() {
  return GWA_HOST.findComposer();
}

function gwaFindInput(comp) {
  return GWA_HOST.findInput(comp);
}

function gwaGetInputText(inp) {
  return !inp ? "" : (inp.tagName === "TEXTAREA" ? inp.value : inp.innerText || "").trim();
}

function gwaClearInput(inp) {
  return GWA_HOST.clearInput(inp);
}

function gwaRestoreNativeControls() {
  document.querySelectorAll(".gwa-hide-native").forEach((el) => {
    el.classList.remove("gwa-hide-native");
  });
  document.querySelectorAll(".gwa-dim-native").forEach((el) => {
    el.classList.remove("gwa-dim-native");
    el.removeAttribute("aria-disabled");
  });
  document.querySelectorAll(".gwa-composer-active, .gwa-drag-over").forEach((el) => {
    el.classList.remove("gwa-composer-active", "gwa-drag-over");
  });
  document.querySelectorAll(".gwa-ph-swap").forEach((el) => {
    el.classList.remove("gwa-ph-swap");
    el.removeAttribute("data-gwa-ph");
  });
}

function gwaSyncNativeControls(comp) {
  if (!comp) return;
  GWA_HOST.syncNativeControls(comp, gwaState.active);
}

function gwaMirrorTypography(nativeBtn, targetEl) {
  if (!nativeBtn || !targetEl) return;
  try {
    const lbl = nativeBtn.querySelector('[data-testid="model-selector-trigger-label"]') || nativeBtn;
    const cs = getComputedStyle(nativeBtn);
    const csl = getComputedStyle(lbl);
    targetEl.style.fontFamily = csl.fontFamily || cs.fontFamily;
    targetEl.style.fontSize = csl.fontSize || cs.fontSize;
    targetEl.style.fontWeight = csl.fontWeight || cs.fontWeight;
    targetEl.style.height = cs.height;
    targetEl.style.lineHeight = csl.lineHeight || cs.lineHeight;
  } catch {}
}

function gwaUpdateToolbarLabels() {
  const toggle = document.querySelector(".gwa-toggle-btn");
  if (toggle) toggle.classList.toggle("gwa-active", gwaState.active);
  const attachBtn = document.querySelector(".gwa-attach-btn");
  if (attachBtn) attachBtn.style.display = gwaState.active ? "inline-flex" : "none";
  const modelBtn = document.querySelector(".gwa-model-btn");
  if (modelBtn) {
    const nextDisp = gwaState.active ? "inline-flex" : "none";
    if (modelBtn.style.display !== nextDisp) modelBtn.style.display = nextDisp;
    const isAuto = /^(авто|auto)$/i.test(gwaState.selectedModel || "");
    const eff = !isAuto && gwaState.selectedReasoning
      ? `<span class="gwa-model-effort">${gwaEsc(gwaState.selectedReasoning)}</span>`
      : "";
    const sig = `${gwaState.selectedModel || "Gemini"}|${eff}`;
    if (modelBtn.dataset.gwaSig !== sig) {
      modelBtn.dataset.gwaSig = sig;
      modelBtn.innerHTML = `${GEMINI_SVG}<span><span>${gwaEsc(gwaState.selectedModel || "Gemini")}</span>${eff}</span>${CHEVRON_SVG}`;
    }
  }
  const ctxBtn = document.querySelector(".gwa-btn-ctx");
  if (ctxBtn) {
    ctxBtn.style.display = gwaState.active ? "inline-flex" : "none";
    ctxBtn.classList.toggle("gwa-active", gwaState.includeCtx);
  }
  const chromeBtn = document.querySelector(".gwa-btn-chrome");
  if (chromeBtn) chromeBtn.style.display = gwaState.active ? "inline-flex" : "none";
  if (typeof gwaUpdateEnhancerBtn === "function") gwaUpdateEnhancerBtn();
  if (typeof gwaRenderUsagePill === "function") gwaRenderUsagePill();
  gwaSyncNativeControls(gwaFindComposer());
  gwaRenderAttachmentStrip();
}

function gwaSubmitFromComposer() {
  if (gwaState.busy) return;
  const comp = gwaFindComposer();
  const inp = gwaFindInput(comp);
  const text = gwaGetInputText(inp);
  const readyAtts = gwaState.stagedAttachments.filter((a) => !a.uploading && a.fileName);
  if (!text && !readyAtts.length) return;
  if (gwaState.stagedAttachments.some((a) => a.uploading)) return;
  if (typeof gwaClearEnhancerUndo === "function") gwaClearEnhancerUndo();
  gwaClearInput(inp);
  gwaClearStagedAttachments();
  gwaSendTurn({ text, attachments: readyAtts });
}

function gwaMountControls() {
  const comp = gwaFindComposer();
  if (!comp) return;
  if (comp.querySelector(".gwa-toggle-btn") || comp.parentElement?.querySelector(".gwa-toggle-btn")) {
    document.querySelectorAll(".gwa-model-btn").forEach((el, idx) => { if (idx > 0) el.remove(); });
    document.querySelectorAll(".gwa-right-group").forEach((el, idx) => { if (idx > 0) el.remove(); });
    document.querySelectorAll(".gwa-attach-btn").forEach((el, idx) => { if (idx > 0) el.remove(); });
    if (!comp.querySelector(".gwa-usage-pill") && !comp.parentElement?.querySelector(".gwa-usage-pill") && typeof gwaMountUsagePill === "function") {
      const refEl = GWA_HOST.getStyleRefEl(comp);
      const rg = document.querySelector(".gwa-right-group");
      gwaMountUsagePill(comp, refEl, rg?.parentElement || null);
    }
    gwaSyncNativeControls(comp);
    return;
  }
  document.querySelectorAll(".gwa-model-btn, .gwa-right-group, .gwa-attach-btn").forEach((el) => el.remove());

  const refEl = GWA_HOST.getStyleRefEl(comp);
  const attachBtn = document.createElement("button");
  attachBtn.type = "button";
  attachBtn.className = "gwa-attach-btn";
  attachBtn.title = gwaT("attachTitle");
  attachBtn.innerHTML = PLUS_SVG;
  attachBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    gwaOpenFilePicker();
  });

  const modelBtn = document.createElement("button");
  modelBtn.type = "button";
  modelBtn.className = "gwa-model-btn";
  modelBtn.title = gwaT("modelTitle");
  gwaMirrorTypography(refEl, modelBtn);
  modelBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); gwaOpenModelMenu(modelBtn); });

  const rightGroup = document.createElement("div");
  rightGroup.className = "gwa-right-group";

  const ctxBtn = document.createElement("button");
  ctxBtn.type = "button";
  ctxBtn.className = "gwa-btn gwa-btn-ctx";
  ctxBtn.title = gwaT("contextTitle");
  ctxBtn.innerHTML = `${CTX_SVG}<span>${gwaEsc(gwaT("contextBtn"))}</span>`;
  ctxBtn.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    gwaState.includeCtx = !gwaState.includeCtx;
    try { localStorage.setItem(CTX_KEY, gwaState.includeCtx ? "1" : "0"); } catch {}
    gwaUpdateToolbarLabels();
    gwaApi("POST", "/state", { includeContext: gwaState.includeCtx }).catch(() => {});
  });

  const chromeBtn = document.createElement("button");
  chromeBtn.type = "button";
  chromeBtn.className = "gwa-btn gwa-btn-chrome";
  chromeBtn.title = gwaT("browserTitle");
  chromeBtn.innerHTML = `${BROWSER_SVG}<span>${gwaEsc(gwaT("browserBtn"))}</span>`;
  chromeBtn.addEventListener("click", async (e) => {
    e.preventDefault(); e.stopPropagation();
    gwaState.chromeVisible = !gwaState.chromeVisible;
    try { const r = await gwaApi("POST", "/chrome", { visible: gwaState.chromeVisible }); gwaState.chromeVisible = Boolean(r.visible); } catch {}
  });

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "gwa-btn gwa-toggle-btn";
  toggle.title = gwaT("toggleTitle");
  toggle.innerHTML = `${GEMINI_SVG}<span>Gemini web</span>`;
  toggle.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    gwaState.active = !gwaState.active;
    try { localStorage.setItem(MODE_KEY, gwaState.active ? "1" : "0"); } catch {}
    gwaCloseMenu();
    gwaUpdateToolbarLabels();
    if (gwaState.active) { gwaRefreshModels(); gwaLoadHistory(); }
  });

  const enhanceBtn = typeof gwaCreateEnhancerBtn === "function" ? gwaCreateEnhancerBtn(refEl) : null;
  const undoBtn = typeof gwaCreateUndoBtn === "function" ? gwaCreateUndoBtn(refEl) : null;
  rightGroup.append(toggle);
  if (enhanceBtn) rightGroup.append(enhanceBtn);
  if (undoBtn) rightGroup.append(undoBtn);
  rightGroup.append(ctxBtn, chromeBtn);
  [toggle, ctxBtn, chromeBtn].forEach((b) => gwaMirrorTypography(refEl, b));

  const mounted = GWA_HOST.mountControls(comp, {
    attachBtn,
    modelBtn,
    rightGroup,
    usageFn: typeof gwaMountUsagePill === "function" ? gwaMountUsagePill : null,
  });
  if (mounted) gwaUpdateToolbarLabels();
}
