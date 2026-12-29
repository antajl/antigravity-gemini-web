function gwaSyncTheme() {
  const b = document.body;
  const root = document.documentElement;
  if (!b || !root) return;
  const cls = `${b.className || ""} ${root.className || ""}`.toLowerCase();
  let mode = "";
  if (/\b(theme-light|light-theme|light)\b/.test(cls)) mode = "light";
  else if (/\b(theme-dark|dark-theme|dark)\b/.test(cls)) mode = "dark";
  else {
    const bg = getComputedStyle(b).backgroundColor || "";
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (m) {
      const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
      mode = lum > 0.55 ? "light" : "dark";
    } else {
      mode = window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
  }
  if (root.dataset.gwaTheme !== mode) root.dataset.gwaTheme = mode;
}

function gwaFindComposer() {
  return document.querySelector(".surface-composer");
}

function gwaFindInput(comp) {
  return comp && comp.querySelector('[contenteditable="true"], textarea');
}

function gwaGetInputText(inp) {
  return !inp ? "" : (inp.tagName === "TEXTAREA" ? inp.value : inp.innerText || "").trim();
}

function gwaClearInput(inp) {
  if (!inp) return;
  if (inp.tagName === "TEXTAREA") {
    inp.value = "";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  inp.focus();
  const ed = inp.__lexicalEditor;
  if (ed && ed._commands && typeof ed.dispatchCommand === "function") {
    const keys = Array.from(ed._commands.keys());
    const selAll = keys.find((k) => k && k.type === "SELECT_ALL_COMMAND");
    const remTxt = keys.find((k) => k && k.type === "REMOVE_TEXT_COMMAND");
    if (selAll && remTxt) {
      ed.dispatchCommand(selAll, new KeyboardEvent("keydown", { key: "a", ctrlKey: true, cancelable: true }));
      ed.dispatchCommand(remTxt, new InputEvent("beforeinput", { inputType: "deleteContentBackward", cancelable: true }));
      return;
    }
  }
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    const rg = document.createRange();
    rg.selectNodeContents(inp);
    sel.addRange(rg);
  }
  inp.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true }));
  if ((inp.innerText || "").trim()) {
    document.execCommand("selectAll", false, null);
    document.execCommand("delete", false, null);
    inp.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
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

function gwaSyncPlaceholder(comp) {
  if (!comp) return;
  const p = Array.from(comp.querySelectorAll("p, span, div")).find((e) => {
    if (e.children.length > 0) return false;
    return e.classList.contains("gwa-ph-swap") || /^Ask anything/i.test((e.textContent || "").trim());
  });
  if (!p) return;
  if (gwaState.active) {
    if (!p.classList.contains("gwa-ph-swap")) p.classList.add("gwa-ph-swap");
    if (p.getAttribute("data-gwa-ph") !== PLACEHOLDER_TEXT) p.setAttribute("data-gwa-ph", PLACEHOLDER_TEXT);
  } else if (p.classList.contains("gwa-ph-swap")) {
    p.classList.remove("gwa-ph-swap");
    p.removeAttribute("data-gwa-ph");
  }
}

function gwaSyncNativeControls(comp) {
  if (!comp) return;
  const modelBtn = comp.querySelector('[data-testid="model-selector-trigger"]');
  const addCtxBtn = comp.querySelector('[data-testid="add-context-button"]');
  const permBtn = comp.querySelector('[data-testid="permissions-selector-trigger"]');
  if (gwaState.active) {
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
  gwaSyncPlaceholder(comp);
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
  if (comp.querySelector(".gwa-toggle-btn")) {
    comp.querySelectorAll(".gwa-model-btn").forEach((el, idx) => { if (idx > 0) el.remove(); });
    comp.querySelectorAll(".gwa-right-group").forEach((el, idx) => { if (idx > 0) el.remove(); });
    comp.querySelectorAll(".gwa-attach-btn").forEach((el, idx) => { if (idx > 0) el.remove(); });
    if (!comp.querySelector(".gwa-usage-pill") && typeof gwaMountUsagePill === "function") {
      const nm = comp.querySelector('[data-testid="model-selector-trigger"]');
      const rg = comp.querySelector(".gwa-right-group");
      gwaMountUsagePill(comp, nm, rg?.parentElement || null);
    }
    gwaSyncNativeControls(comp);
    return;
  }
  comp.querySelectorAll(".gwa-model-btn, .gwa-right-group, .gwa-attach-btn").forEach((el) => el.remove());

  const nativeAddCtx = comp.querySelector('[data-testid="add-context-button"]');
  if (nativeAddCtx) {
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
    nativeAddCtx.parentElement.insertBefore(attachBtn, nativeAddCtx);
  }

  const nativeModel = comp.querySelector('[data-testid="model-selector-trigger"]');
  if (nativeModel && !nativeModel.querySelector(".gwa-agy-icon")) {
    const holder = document.createElement("span");
    holder.className = "gwa-agy-badge";
    holder.innerHTML = AGY_SVG;
    nativeModel.insertBefore(holder, nativeModel.firstChild);
  }
  const modelRow = nativeModel?.parentElement || comp.querySelector("button")?.parentElement;
  if (!modelRow) return;

  const modelBtn = document.createElement("button");
  modelBtn.type = "button";
  modelBtn.className = "gwa-model-btn";
  modelBtn.title = gwaT("modelTitle");
  gwaMirrorTypography(nativeModel, modelBtn);
  modelBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); gwaOpenModelMenu(modelBtn); });
  if (nativeModel && nativeModel.parentElement === modelRow) modelRow.insertBefore(modelBtn, nativeModel);
  else modelRow.appendChild(modelBtn);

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

  const enhanceBtn = typeof gwaCreateEnhancerBtn === "function" ? gwaCreateEnhancerBtn(nativeModel) : null;
  const undoBtn = typeof gwaCreateUndoBtn === "function" ? gwaCreateUndoBtn(nativeModel) : null;
  rightGroup.append(toggle);
  if (enhanceBtn) rightGroup.append(enhanceBtn);
  if (undoBtn) rightGroup.append(undoBtn);
  rightGroup.append(ctxBtn, chromeBtn);
  [toggle, ctxBtn, chromeBtn].forEach((b) => gwaMirrorTypography(nativeModel, b));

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
  if (typeof gwaMountUsagePill === "function") gwaMountUsagePill(comp, nativeModel, flexRow);
  gwaUpdateToolbarLabels();
}
