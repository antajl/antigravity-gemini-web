const API_BASE = __GWA_API_BASE__;
const STYLE_ID = "gwa-style";
const THREAD_ID = "gwa-thread";
const MENU_ID = "gwa-model-menu";
const SUBMENU_ID = "gwa-effort-submenu";
const LIGHTBOX_ID = "gwa-lightbox";
const FILE_INPUT_ID = "gwa-file-input";
const USAGE_POPOVER_ID = "gwa-usage-popover";
const USAGE_ALERT_ID = "gwa-usage-alert";
const USAGE_ALERT_KEY = "gwa_usage_alerted_v1";
const TOAST_ID = "gwa-toast";

const MODE_KEY = "gwa_mode_on_v1";
const CTX_KEY = "gwa_ctx_on_v1";
const MODEL_KEY = "gwa_model_v1";
const REASON_KEY = "gwa_reason_v1";
const PLACEHOLDER_TEXT = gwaT("placeholder");

const GEMINI_SVG = `<img class="gwa-gemini-icon" src="${__GWA_GEMINI_ICON__}" alt="" draggable="false" />`;
const AGY_SVG = `<img class="gwa-agy-icon" src="${__GWA_AGY_ICON__}" alt="" draggable="false" />`;
const CHEVRON_SVG = `<svg class="gwa-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
const ARROW_RIGHT_SVG = `<svg class="gwa-menu-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
const REFRESH_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/></svg>`;
const CHECK_SVG = `<svg class="gwa-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const PLUS_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`;
const FILE_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>`;
const CLOSE_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
const COPY_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
const RETRY_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>`;
const TRASH_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>`;
const SPARK_SVG = `<svg class="gwa-spark-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/></svg>`;
const UNDO_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>`;
const CTX_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
const BROWSER_SVG = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 1 0 18"/><path d="M12 3a13.5 13.5 0 0 0 0 18"/></svg>`;
const ALERT_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`;
const FORWARD_SVG = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 17 5-5-5-5"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>`;

const gwaState = {
  active: false,
  includeCtx: true,
  selectedModel: "",
  selectedReasoning: "",
  models: [],
  reasoningOptions: [],
  busy: false,
  chromeVisible: false,
  turnsByConv: {},
  stagedAttachments: [],
  currentConvId: "default",
  lastRenderSig: "",
  submenuCloseTimer: null,
  abortCtrl: null,
  enhancing: false,
  enhanceAbortCtrl: null,
  enhanceUndo: null,
  usage: null,
  usageError: "",
  usageLoading: false,
  usagePollTimer: null,
};

try { gwaState.active = localStorage.getItem(MODE_KEY) === "1"; } catch {}
try { gwaState.includeCtx = localStorage.getItem(CTX_KEY) !== "0"; } catch {}
try { gwaState.selectedModel = localStorage.getItem(MODEL_KEY) || ""; } catch {}
try { gwaState.selectedReasoning = localStorage.getItem(REASON_KEY) || ""; } catch {}

const gwaApi = async (method, route, body) => {
  const res = await fetch(`${API_BASE}${route}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
};

const gwaStreamChat = async (payload, onEvent, signal) => {
  const res = await fetch(`${API_BASE}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let doneTurn = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let ev;
      try { ev = JSON.parse(line); } catch { continue; }
      if (ev.type === "error") throw new Error(ev.error || gwaT("streamError"));
      if (ev.type === "done") doneTurn = ev.turn;
      onEvent(ev);
    }
  }
  if (!doneTurn) throw new Error(gwaT("streamAborted"));
  return doneTurn;
};

const gwaGetProjectInfo = () => {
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
};
