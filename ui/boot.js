if (typeof window.__GWA_REMOVE__ === "function") {
  try { window.__GWA_REMOVE__(); } catch {}
}

const gwaStyleEl = document.createElement("style");
gwaStyleEl.id = STYLE_ID;
gwaStyleEl.textContent = __GWA_STYLES__;
document.head.appendChild(gwaStyleEl);

const gwaOnKeyDown = (e) => {
  if (e.altKey && e.code === "KeyG") {
    e.preventDefault();
    e.stopPropagation();
    gwaState.chromeVisible = !gwaState.chromeVisible;
    gwaApi("POST", "/chrome", { visible: gwaState.chromeVisible }).catch(() => {});
    return;
  }
  if (e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.isComposing) {
    const comp = gwaFindComposer();
    if (comp && comp.contains(e.target)) {
      if (typeof gwaClearEnhancerUndo === "function") gwaClearEnhancerUndo();
      if (!gwaState.active) return;
      e.preventDefault();
      e.stopPropagation();
      gwaSubmitFromComposer();
    }
  }
};

const gwaOnClick = (e) => {
  const menu = document.getElementById(MENU_ID);
  const sub = document.getElementById(SUBMENU_ID);
  if (menu && !menu.contains(e.target) && !(sub && sub.contains(e.target)) && !e.target.closest?.(".gwa-model-btn")) {
    gwaCloseMenu();
  }
  const usagePop = document.getElementById(USAGE_POPOVER_ID);
  if (usagePop && !usagePop.contains(e.target) && !e.target.closest?.(".gwa-usage-pill")) {
    gwaCloseUsagePopover();
  }
  const comp = gwaFindComposer();
  if (!comp) return;
  const sendBtn = e.target.closest?.(GWA_HOST.sendBtnSelector);
  if (sendBtn && comp.contains(sendBtn) && !sendBtn.closest(".gwa-btn, .gwa-model-btn, .gwa-attach-btn")) {
    if (typeof gwaClearEnhancerUndo === "function") gwaClearEnhancerUndo();
    if (!gwaState.active) return;
    e.preventDefault();
    e.stopPropagation();
    gwaSubmitFromComposer();
  }
};

window.addEventListener("keydown", gwaOnKeyDown, true);
window.addEventListener("click", gwaOnClick, true);
window.addEventListener("paste", gwaOnPaste, true);
window.addEventListener("dragover", gwaOnDragOver, true);
window.addEventListener("dragleave", gwaOnDragLeave, true);
window.addEventListener("drop", gwaOnDrop, true);

let gwaRafId = 0;
let gwaIsMutating = false;

const gwaIsOwnNode = (node) => {
  if (!node || node.nodeType !== 1) return false;
  if (typeof node.id === "string" && node.id.startsWith("gwa-")) return true;
  if (node.className && typeof node.className === "string" && /\bgwa-/.test(node.className)) return true;
  return Boolean(node.closest?.(".gwa-turn, .gwa-check-row, .gwa-right-group, .gwa-attach-strip, .gwa-menu, .gwa-submenu, .gwa-usage-pill, .gwa-usage-popover, .gwa-usage-alert, .gwa-btn-undo, .gwa-toast, #gwa-file-input"));
};

const gwaScheduleSync = () => {
  if (gwaRafId || gwaIsMutating) return;
  gwaRafId = requestAnimationFrame(() => {
    gwaRafId = 0;
    if (gwaIsMutating) return;
    gwaIsMutating = true;
    try {
      gwaMountControls();
      if (typeof gwaMountCheckButtons === "function") gwaMountCheckButtons();
      const cid = gwaGetConvId();
      if (cid !== gwaState.currentConvId) {
        gwaState.lastRenderSig = "";
        gwaRenderThread(false);
      } else if (Array.isArray(gwaState.turnsByConv[cid]) && gwaState.turnsByConv[cid].length) {
        gwaRenderThread(false);
      }
    } finally {
      gwaIsMutating = false;
    }
  });
};

const gwaThemeObserver = new MutationObserver(() => {
  if (!gwaIsMutating) gwaSyncTheme();
});
gwaThemeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
gwaThemeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
const gwaWorkbench = document.querySelector(".monaco-workbench");
if (gwaWorkbench) gwaThemeObserver.observe(gwaWorkbench, { attributes: true, attributeFilter: ["class"] });

const gwaObserver = new MutationObserver((records) => {
  if (gwaIsMutating) return;
  const hasExternal = records.some((r) => !gwaIsOwnNode(r.target));
  if (hasExternal) gwaScheduleSync();
});
gwaObserver.observe(document.body, { childList: true, subtree: true });

gwaSyncTheme();
gwaMountControls();
if (typeof gwaMountCheckButtons === "function") gwaMountCheckButtons();
gwaLoadHistory();
gwaStartUsagePolling();
if (gwaState.active) gwaRefreshModels();

window.__GWA_REMOVE__ = () => {
  if (gwaRafId) { cancelAnimationFrame(gwaRafId); gwaRafId = 0; }
  gwaStopUsagePolling();
  gwaCloseUsagePopover();
  if (typeof gwaCloseUsageAlert === "function") gwaCloseUsageAlert();
  if (typeof gwaClearEnhancerUndo === "function") gwaClearEnhancerUndo();
  if (gwaState.enhanceAbortCtrl) { try { gwaState.enhanceAbortCtrl.abort(); } catch {} gwaState.enhanceAbortCtrl = null; }
  gwaThemeObserver.disconnect();
  gwaObserver.disconnect();
  window.removeEventListener("keydown", gwaOnKeyDown, true);
  window.removeEventListener("click", gwaOnClick, true);
  window.removeEventListener("paste", gwaOnPaste, true);
  window.removeEventListener("dragover", gwaOnDragOver, true);
  window.removeEventListener("dragleave", gwaOnDragLeave, true);
  window.removeEventListener("drop", gwaOnDrop, true);
  gwaRestoreNativeControls();
  gwaCloseMenu();
  document.querySelectorAll(".gwa-trim-minh").forEach((el) => el.classList.remove("gwa-trim-minh"));
  document.querySelectorAll(".gwa-attach-strip, .gwa-right-group, .gwa-model-btn, .gwa-attach-btn, .gwa-agy-badge, .gwa-turn, .gwa-check-row, .gwa-usage-pill, .gwa-usage-popover, .gwa-usage-alert, .gwa-toast").forEach((el) => el.remove());
  const oldTh = document.getElementById(THREAD_ID);
  if (oldTh) oldTh.remove();
  const lb = document.getElementById(LIGHTBOX_ID);
  if (lb) lb.remove();
  const fi = document.getElementById(FILE_INPUT_ID);
  if (fi) fi.remove();
  gwaStyleEl.remove();
  delete document.documentElement.dataset.gwaTheme;
  delete window.__GWA_REMOVE__;
};
