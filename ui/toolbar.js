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
  } else {
    inp.focus();
    document.execCommand("selectAll", false, null);
    document.execCommand("delete", false, null);
    if ((inp.innerText || "").trim()) inp.innerHTML = "";
    inp.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
}

function gwaRestoreNativeControls() {
  document.querySelectorAll(".gwa-hide-native").forEach((el) => {
    el.classList.remove("gwa-hide-native");
    const prev = el.dataset.gwaPrevDisplay || "";
    if (prev) el.style.display = prev;
    else el.style.removeProperty("display");
    delete el.dataset.gwaPrevDisplay;
  });
  document.querySelectorAll(".gwa-dim-native").forEach((el) => {
    el.classList.remove("gwa-dim-native");
    el.style.removeProperty("opacity");
    el.style.removeProperty("pointer-events");
    el.removeAttribute("aria-disabled");
  });
  document.querySelectorAll(".gwa-composer-active, .gwa-drag-over").forEach((el) => {
    el.classList.remove("gwa-composer-active", "gwa-drag-over");
  });
  document.querySelectorAll("[data-gwa-orig-ph]").forEach((el) => {
    el.textContent = el.dataset.gwaOrigPh;
    delete el.dataset.gwaOrigPh;
  });
}

function gwaSyncPlaceholder(comp) {
  if (!comp) return;
  const p = Array.from(comp.querySelectorAll("p, span, div")).find((e) => {
    if (e.children.length > 0) return false;
    const t = (e.textContent || "").trim();
    return Boolean(e.dataset.gwaOrigPh) || /^Ask anything/i.test(t);
  });
  if (!p) return;
  if (gwaState.active) {
    if (!p.dataset.gwaOrigPh) p.dataset.gwaOrigPh = p.textContent;
    if (p.textContent !== PLACEHOLDER_TEXT) p.textContent = PLACEHOLDER_TEXT;
  } else if (p.dataset.gwaOrigPh) {
    p.textContent = p.dataset.gwaOrigPh;
    delete p.dataset.gwaOrigPh;
  }
}

function gwaSyncNativeControls(comp) {
  if (!comp) return;
  const modelBtn = comp.querySelector('[data-testid="model-selector-trigger"]');
  const addCtxBtn = comp.querySelector('[data-testid="add-context-button"]');
  const permBtn = comp.querySelector('[data-testid="permissions-selector-trigger"]');
  if (gwaState.active) {
    comp.classList.add("gwa-composer-active");
    if (modelBtn && !modelBtn.classList.contains("gwa-hide-native")) {
      modelBtn.dataset.gwaPrevDisplay = modelBtn.style.display || "";
      modelBtn.classList.add("gwa-hide-native");
      modelBtn.style.setProperty("display", "none", "important");
    }
    if (addCtxBtn && !addCtxBtn.classList.contains("gwa-hide-native")) {
      addCtxBtn.dataset.gwaPrevDisplay = addCtxBtn.style.display || "";
      addCtxBtn.classList.add("gwa-hide-native");
      addCtxBtn.style.setProperty("display", "none", "important");
    }
    if (permBtn && !permBtn.classList.contains("gwa-dim-native")) {
      permBtn.classList.add("gwa-dim-native");
      permBtn.style.setProperty("opacity", "0.35", "important");
      permBtn.style.setProperty("pointer-events", "none", "important");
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
    modelBtn.style.display = gwaState.active ? "inline-flex" : "none";
    const isAuto = /^(авто|auto)$/i.test(gwaState.selectedModel || "");
    const eff = !isAuto && gwaState.selectedReasoning
      ? `<span class="gwa-model-effort">${gwaEsc(gwaState.selectedReasoning)}</span>`
      : "";
    modelBtn.innerHTML = `${GEMINI_SVG}<span><span>${gwaEsc(gwaState.selectedModel || "Gemini")}</span>${eff}</span>${CHEVRON_SVG}`;
  }
  const ctxBtn = document.querySelector(".gwa-btn-ctx");
  if (ctxBtn) {
    ctxBtn.style.display = gwaState.active ? "inline-flex" : "none";
    ctxBtn.classList.toggle("gwa-active", gwaState.includeCtx);
  }
  const chromeBtn = document.querySelector(".gwa-btn-chrome");
  if (chromeBtn) chromeBtn.style.display = gwaState.active ? "inline-flex" : "none";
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
  ctxBtn.textContent = gwaT("contextBtn");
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
  chromeBtn.textContent = gwaT("browserBtn");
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

  rightGroup.append(toggle, ctxBtn, chromeBtn);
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
  gwaUpdateToolbarLabels();
}
