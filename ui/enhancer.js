let gwaToastTimer = null;

function gwaShowToast(anchorEl, msg, isError = true) {
  const prev = document.getElementById(TOAST_ID);
  if (prev) prev.remove();
  if (gwaToastTimer) {
    clearTimeout(gwaToastTimer);
    gwaToastTimer = null;
  }
  const toast = document.createElement("div");
  toast.id = TOAST_ID;
  toast.className = "gwa-toast" + (isError ? " gwa-toast-error" : "");
  toast.textContent = String(msg || "");
  document.body.appendChild(toast);

  const tr = toast.getBoundingClientRect();
  const ar = anchorEl?.getBoundingClientRect?.();
  if (ar && ar.width > 0) {
    const left = Math.max(8, Math.min(window.innerWidth - tr.width - 8, ar.left));
    const top = Math.max(8, ar.top - tr.height - 8);
    toast.style.left = `${left}px`;
    toast.style.top = `${top}px`;
  } else {
    toast.style.left = `${Math.max(8, (window.innerWidth - tr.width) / 2)}px`;
    toast.style.bottom = "80px";
  }

  gwaToastTimer = setTimeout(() => {
    toast.remove();
    gwaToastTimer = null;
  }, 3500);
}

function gwaFindLexicalCmd(ed, typeName) {
  if (!ed?._commands) return null;
  for (const k of ed._commands.keys()) {
    if (k && k.type === typeName) return k;
  }
  return null;
}

function gwaMoveCaretToEnd(inp) {
  try {
    inp.focus();
    if (inp.tagName === "TEXTAREA") {
      inp.selectionStart = inp.selectionEnd = inp.value.length;
      return;
    }
    const sel = window.getSelection();
    if (!sel) return;
    sel.removeAllRanges();
    const rg = document.createRange();
    rg.selectNodeContents(inp);
    rg.collapse(false);
    sel.addRange(rg);
  } catch {}
}

function gwaSetInputText(inp, text) {
  if (!inp) return false;
  const value = String(text ?? "");
  if (inp.tagName === "TEXTAREA") {
    inp.value = value;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    gwaMoveCaretToEnd(inp);
    return true;
  }

  gwaClearInput(inp);
  inp.focus();
  const ed = inp.__lexicalEditor;

  // 1. Lexical PASTE_COMMAND preserves multi-line paragraphs natively
  if (ed && typeof ed.dispatchCommand === "function") {
    const pasteCmd = gwaFindLexicalCmd(ed, "PASTE_COMMAND");
    if (pasteCmd) {
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", value);
        let ev;
        try {
          ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
        } catch {
          ev = { clipboardData: dt, preventDefault() {}, stopPropagation() {} };
        }
        if (!ev.clipboardData || !ev.clipboardData.getData("text/plain")) {
          ev = { clipboardData: dt, preventDefault() {}, stopPropagation() {} };
        }
        ed.dispatchCommand(pasteCmd, ev);
      } catch {}
    }

    // 2. Fallback: CONTROLLED_TEXT_INSERTION_COMMAND
    if (!gwaGetInputText(inp) && value.trim()) {
      const insertCmd = gwaFindLexicalCmd(ed, "CONTROLLED_TEXT_INSERTION_COMMAND");
      if (insertCmd) {
        try { ed.dispatchCommand(insertCmd, value); } catch {}
      }
    }
  }

  // 3. Last-resort DOM insertText
  if (!gwaGetInputText(inp) && value.trim()) {
    try {
      inp.focus();
      document.execCommand("insertText", false, value);
    } catch {}
  }

  if (gwaGetInputText(inp)) {
    gwaMoveCaretToEnd(inp);
    return true;
  }
  return false;
}

function gwaUpdateEnhancerBtn() {
  const btn = document.querySelector(".gwa-btn-enhance");
  if (!btn) return;
  const on = Boolean(gwaState.enhancing);
  btn.classList.toggle("gwa-enhancing", on);
  btn.setAttribute("aria-busy", on ? "true" : "false");
  btn.title = on ? gwaT("enhanceCancelTitle") : gwaT("enhanceTitle");
  const label = on ? gwaT("enhancing") : gwaT("enhanceBtn");
  const span = btn.querySelector("span");
  if (span && span.textContent !== label) span.textContent = label;
}

function gwaClearEnhancerUndo() {
  if (gwaState.enhanceUndo?.timerId) {
    clearTimeout(gwaState.enhanceUndo.timerId);
  }
  gwaState.enhanceUndo = null;
  const undoBtn = document.querySelector(".gwa-btn-undo");
  if (undoBtn) undoBtn.style.display = "none";
}

function gwaArmEnhancerUndo(draft) {
  gwaClearEnhancerUndo();
  const undoBtn = document.querySelector(".gwa-btn-undo");
  const timerId = setTimeout(gwaClearEnhancerUndo, 15000);
  gwaState.enhanceUndo = { draft, timerId };
  if (undoBtn) undoBtn.style.display = "inline-flex";
}

function gwaCreateUndoBtn(nativeModel) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "gwa-btn gwa-btn-undo";
  btn.title = gwaT("undoTitle");
  btn.style.display = gwaState.enhanceUndo ? "inline-flex" : "none";
  btn.innerHTML = `${UNDO_SVG}<span>${gwaEsc(gwaT("undoBtn"))}</span>`;
  gwaMirrorTypography(nativeModel, btn);
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const draft = gwaState.enhanceUndo?.draft;
    if (typeof draft === "string") {
      const inp = gwaFindInput(gwaFindComposer());
      if (inp) gwaSetInputText(inp, draft);
    }
    gwaClearEnhancerUndo();
  });
  return btn;
}

function gwaCreateEnhancerBtn(nativeModel) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "gwa-btn gwa-btn-enhance";
  btn.title = gwaT("enhanceTitle");
  btn.innerHTML = `${SPARK_SVG}<span>${gwaEsc(gwaT("enhanceBtn"))}</span>`;
  gwaMirrorTypography(nativeModel, btn);
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    gwaRunEnhancer(btn);
  });
  return btn;
}

async function gwaRunEnhancer(btn) {
  if (gwaState.enhancing) {
    if (gwaState.enhanceAbortCtrl) {
      try { gwaState.enhanceAbortCtrl.abort(); } catch {}
    }
    gwaApi("POST", "/stop").catch(() => {});
    gwaState.enhancing = false;
    gwaState.enhanceAbortCtrl = null;
    gwaUpdateEnhancerBtn();
    return;
  }
  if (gwaState.busy) {
    gwaShowToast(btn, gwaT("enhanceBusy"), true);
    return;
  }
  const comp = gwaFindComposer();
  const inp = gwaFindInput(comp);
  const draft = gwaGetInputText(inp);
  if (!draft) {
    if (inp) inp.focus();
    gwaShowToast(btn, gwaT("enhanceEmpty"), false);
    return;
  }

  gwaClearEnhancerUndo();
  const context = gwaExtractRecentContext(6, 3600);
  const { projectName } = gwaGetProjectInfo();
  const ctrl = new AbortController();
  gwaState.enhancing = true;
  gwaState.enhanceAbortCtrl = ctrl;
  gwaUpdateEnhancerBtn();

  try {
    const res = await fetch(`${API_BASE}/enhance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: draft,
        context,
        projectName,
        model: gwaState.selectedModel || "",
        reasoning: gwaState.selectedReasoning || "",
      }),
      signal: ctrl.signal,
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    if (data.enhanced) {
      const targetComp = gwaFindComposer();
      const targetInp = gwaFindInput(targetComp);
      if (targetInp) {
        gwaSetInputText(targetInp, data.enhanced);
        gwaArmEnhancerUndo(draft);
      }
      if (targetComp) {
        targetComp.classList.add("gwa-composer-enhanced");
        setTimeout(() => targetComp.classList.remove("gwa-composer-enhanced"), 700);
      }
    }
  } catch (err) {
    if (err?.name !== "AbortError") {
      gwaShowToast(btn, err?.message || gwaT("streamError"), true);
    }
  } finally {
    if (gwaState.enhanceAbortCtrl === ctrl) {
      gwaState.enhancing = false;
      gwaState.enhanceAbortCtrl = null;
      gwaUpdateEnhancerBtn();
    }
  }
}
