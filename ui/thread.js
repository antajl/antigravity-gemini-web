const STAGE_KEYS = { preparing: "stagePreparing", uploading: "stageUploading", waiting: "stageWaiting", thinking: "stageThinking", streaming: "stageStreaming", renaming: "stageRenaming" };

function gwaFormatMetaLabel(t) {
  const sec = t.pending ? (t.liveElapsedSec || Math.max(0, Math.round((Date.now() - (t.startedAt || t.id)) / 1000))) : t.elapsedSec;
  const stageText = t.pending ? `${gwaT(STAGE_KEYS[t.stage] || "stageThinking")} ${sec}${gwaT("secSuffix")}` : (sec ? `${sec}${gwaT("secSuffix")}` : "");
  return [t.model || "Gemini", t.reasoning || "", stageText, t.usedContext ? gwaT("contextTag") : ""].filter(Boolean).join(" · ");
}

function gwaWireCopyButtons(root) {
  root.querySelectorAll(".gwa-copy-code").forEach((b) => {
    b.addEventListener("click", () => {
      const code = b.parentElement?.querySelector("code")?.innerText || "";
      navigator.clipboard?.writeText(code).catch(() => {});
      b.textContent = gwaT("copied");
      setTimeout(() => { b.textContent = gwaT("copy"); }, 1200);
    });
  });
}

function gwaBuildTurnNode(t, convId) {
  const wrap = document.createElement("div");
  wrap.className = "gwa-turn" + (t.error ? " gwa-has-error" : "") + (t.pending ? " gwa-is-pending" : "");
  wrap.dataset.gwaTurnId = String(t.id);
  const userWrap = document.createElement("div");
  userWrap.className = "gwa-user-wrap";
  if (Array.isArray(t.attachments) && t.attachments.length) {
    const filesRow = document.createElement("div");
    filesRow.className = "gwa-user-files";
    for (const att of t.attachments) {
      if (att.isImage && att.previewUrl) {
        const img = document.createElement("img");
        img.className = "gwa-user-thumb"; img.src = att.previewUrl; img.alt = att.name || "";
        img.addEventListener("click", () => gwaOpenLightbox(att.previewUrl));
        filesRow.appendChild(img);
      } else {
        const chip = document.createElement("div");
        chip.className = "gwa-attach-chip";
        chip.innerHTML = `${FILE_SVG}<span class="gwa-attach-name">${gwaEsc(att.name || "file")}</span>`;
        filesRow.appendChild(chip);
      }
    }
    userWrap.appendChild(filesRow);
  }
  if (t.displayUser || t.user) {
    const ub = document.createElement("div");
    ub.className = "gwa-user-bubble"; ub.textContent = t.displayUser || t.user;
    userWrap.appendChild(ub);
  }
  wrap.appendChild(userWrap);

  const card = document.createElement("div"); card.className = "gwa-reply-card";
  const meta = document.createElement("div"); meta.className = "gwa-reply-meta";
  meta.innerHTML = `<span class="gwa-reply-meta-left">${GEMINI_SVG}<span class="gwa-live-timer">${gwaEsc(gwaFormatMetaLabel(t))}</span></span>`;
  const actions = document.createElement("span"); actions.className = "gwa-reply-actions";
  const mkBtn = (cls, html, fn) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = cls; b.innerHTML = html;
    b.addEventListener("click", fn);
    return b;
  };
  if (t.pending) {
    actions.appendChild(mkBtn("gwa-mini-btn", gwaEsc(gwaT("stop")), () => { gwaApi("POST", "/stop").catch(() => {}); try { gwaState.abortCtrl?.abort(); } catch {} }));
  } else {
    if (t.reply) actions.appendChild(mkBtn("gwa-mini-btn", `${COPY_SVG}<span>${gwaEsc(gwaT("copy"))}</span>`, () => navigator.clipboard?.writeText(t.reply).catch(() => {})));
    if (t.reply) {
      const fwdBtn = mkBtn("gwa-mini-btn", `${FORWARD_SVG}<span>${gwaEsc(gwaT("sendToAgy"))}</span>`, () => {
        if (gwaState.active) {
          gwaState.active = false;
          try { localStorage.setItem(MODE_KEY, "0"); } catch {}
          gwaCloseMenu();
          gwaUpdateToolbarLabels();
        }
        const comp = gwaFindComposer();
        const inp = gwaFindInput(comp);
        if (inp && typeof gwaSetInputText === "function") gwaSetInputText(inp, t.reply);
        if (comp) { comp.classList.add("gwa-composer-enhanced"); setTimeout(() => comp.classList.remove("gwa-composer-enhanced"), 700); }
      });
      fwdBtn.title = gwaT("sendToAgyTitle");
      actions.appendChild(fwdBtn);
    }
    actions.appendChild(mkBtn("gwa-mini-btn", `${RETRY_SVG}<span>${gwaEsc(gwaT("retry"))}</span>`, () => gwaSendTurn({
      text: t.user || "", displayUser: t.displayUser || "", attachments: Array.isArray(t.attachments) ? t.attachments : [],
      replaceTurnId: t.id, anchor: { afterHostCount: t.afterHostCount, afterHostSnippet: t.afterHostSnippet },
    })));
    actions.appendChild(mkBtn("gwa-mini-btn gwa-danger", `${TRASH_SVG}<span>${gwaEsc(gwaT("delete"))}</span>`, () => gwaDeleteTurn(convId, t.id)));
  }
  meta.appendChild(actions); card.appendChild(meta);

  const body = document.createElement("div");
  body.className = "gwa-body-slot";
  if (t.error) {
    const err = document.createElement("div");
    err.className = "gwa-error";
    err.textContent = t.error;
    body.appendChild(err);
  } else if (t.pending && !t.reply) {
    const wait = document.createElement("div");
    wait.className = "gwa-waiting";
    wait.textContent = gwaT("waiting");
    body.appendChild(wait);
  } else if (t.reply) {
    const md = document.createElement("div");
    md.className = "gwa-md";
    md.innerHTML = gwaRenderMarkdown(t.reply);
    gwaWireCopyButtons(md);
    body.appendChild(md);
  }
  card.appendChild(body);

  if (Array.isArray(t.images) && t.images.length) {
    const grid = document.createElement("div");
    grid.className = "gwa-images";
    for (const im of t.images) {
      const img = document.createElement("img");
      img.className = "gwa-img"; img.src = im.url; img.alt = im.alt || "Gemini Image";
      img.addEventListener("click", () => gwaOpenLightbox(im.url));
      grid.appendChild(img);
    }
    card.appendChild(grid);
  }
  wrap.appendChild(card);
  return wrap;
}

function gwaUpdateStreamingTurn(turnObj) {
  const el = document.querySelector(`.gwa-turn[data-gwa-turn-id="${CSS.escape(String(turnObj.id))}"]`);
  if (!el) return;
  const timerEl = el.querySelector(".gwa-live-timer");
  if (timerEl) timerEl.textContent = gwaFormatMetaLabel(turnObj);
  const slot = el.querySelector(".gwa-body-slot");
  if (!slot) return;
  if (turnObj.reply) {
    slot.innerHTML = `<div class="gwa-md">${gwaRenderMarkdown(turnObj.reply)}</div>`;
    gwaWireCopyButtons(slot);
  } else if (turnObj.pending) {
    const sec = turnObj.liveElapsedSec || Math.max(0, Math.round((Date.now() - (turnObj.startedAt || turnObj.id)) / 1000));
    const waitEl = slot.querySelector(".gwa-waiting");
    const txt = `${gwaT(STAGE_KEYS[turnObj.stage] || "stageThinking")} ${sec}${gwaT("secSuffix")}`;
    if (waitEl) waitEl.textContent = txt;
    else slot.innerHTML = `<div class="gwa-waiting">${gwaEsc(txt)}</div>`;
  }
}

function gwaRenderThread(forceScroll = false) {
  const convId = gwaGetConvId();
  if (gwaState.currentConvId !== convId) {
    gwaHandleConvTransition(gwaState.currentConvId, convId);
    gwaState.currentConvId = convId;
    gwaState.lastRenderSig = "";
  }
  const turns = Array.isArray(gwaState.turnsByConv[convId]) ? gwaState.turnsByConv[convId] : [];
  const vp = document.querySelector('[data-testid="autoscroll-viewport"]');
  if (!vp) {
    const sig = `${convId}|new|${turns.map((t) => `${t.id}:${t.pending ? 1 : 0}:${(t.reply || "").length}:${(t.images || []).length}:${t.error ? 1 : 0}`).join(",")}`;
    const th = turns.length ? gwaEnsureNewChatThread(gwaFindComposer()) : (document.getElementById(THREAD_ID)?.remove(), null);
    if (!th || (!forceScroll && sig === gwaState.lastRenderSig && th.querySelectorAll(".gwa-turn").length === turns.length)) return;
    gwaState.lastRenderSig = sig;
    th.innerHTML = "";
    for (const t of turns) th.appendChild(gwaBuildTurnNode(t, convId));
    if (forceScroll) th.scrollTop = th.scrollHeight;
    return;
  }
  const host = gwaFindHostContainer(vp);
  if (!host) return;
  const oldThread = document.getElementById(THREAD_ID);
  if (oldThread) oldThread.remove();
  const nativeKids = gwaGetNativeKids(host);
  const firstMsg = nativeKids.find((el) => !/^H[1-6]$/i.test(el.tagName)) || null;
  const lastMsg = nativeKids.length ? nativeKids[nativeKids.length - 1] : null;
  const winSig = `${nativeKids.length}:${firstMsg ? gwaGetSnippet(firstMsg).slice(0, 24) : ""}:${lastMsg ? gwaGetSnippet(lastMsg).slice(0, 24) : ""}`;
  const sig = `${convId}|${winSig}|${turns.map((t) => `${t.id}:${t.pending ? 1 : 0}:${(t.reply || "").length}:${(t.images || []).length}:${t.error ? 1 : 0}`).join(",")}`;
  if (!forceScroll && sig === gwaState.lastRenderSig && host.querySelectorAll(".gwa-turn").length === turns.length) return;
  gwaState.lastRenderSig = sig;

  const existing = new Map();
  document.querySelectorAll(".gwa-turn").forEach((el) => existing.set(el.dataset.gwaTurnId, el));
  const keepIds = new Set();
  const lastAfter = new Map();
  const topRef = gwaFindTopInsertionRef(host, nativeKids);

  for (const t of turns) {
    const tid = String(t.id);
    keepIds.add(tid);
    const anchor = gwaMatchAnchor(t, nativeKids);
    const stateSig = `${t.pending ? 1 : 0}:${(t.reply || "").length}:${(t.images || []).length}:${t.error ? 1 : 0}:${t.elapsedSec || 0}`;
    let node = existing.get(tid);
    if (!node || node.dataset.gwaSig !== stateSig) {
      const fresh = gwaBuildTurnNode(t, convId);
      fresh.dataset.gwaSig = stateSig;
      if (node) node.remove();
      node = fresh;
    }
    if (anchor && anchor.parentElement === host) {
      const prev = lastAfter.get(anchor) || anchor;
      if (prev.nextSibling !== node) host.insertBefore(node, prev.nextSibling);
      lastAfter.set(anchor, node);
    } else {
      const prevTop = lastAfter.get("__TOP__");
      if (prevTop && prevTop.parentElement === host) {
        if (prevTop.nextSibling !== node) host.insertBefore(node, prevTop.nextSibling);
      } else if (topRef && topRef.parentElement === host) {
        if (topRef.previousSibling !== node) host.insertBefore(node, topRef);
      } else if (host.firstChild !== node) {
        host.insertBefore(node, host.firstChild);
      }
      lastAfter.set("__TOP__", node);
    }
  }
  for (const [id, el] of existing.entries()) { if (!keepIds.has(id)) el.remove(); }
  nativeKids.forEach((el) => {
    const hasFollowingGwa = Boolean(el.nextElementSibling && el.nextElementSibling.classList?.contains("gwa-turn"));
    el.classList.toggle("gwa-trim-minh", hasFollowingGwa);
  });
  if (forceScroll) vp.scrollTop = vp.scrollHeight;
}

async function gwaDeleteTurn(convId, turnId) {
  const list = gwaState.turnsByConv[convId];
  if (Array.isArray(list)) {
    gwaState.turnsByConv[convId] = list.filter((t) => String(t.id) !== String(turnId));
    gwaState.lastRenderSig = "";
    gwaRenderThread(false);
  }
  await gwaApi("DELETE", `/history/turn?convId=${encodeURIComponent(convId)}&turnId=${encodeURIComponent(turnId)}`).catch(() => {});
}

async function gwaLoadHistory() {
  try {
    const data = await gwaApi("GET", "/history");
    if (data.turnsByConv) {
      const next = { ...data.turnsByConv };
      const curCid = gwaState.currentConvId;
      for (const [cid, list] of Object.entries(gwaState.turnsByConv || {})) {
        if (!Array.isArray(list) || !list.length) continue;
        if (gwaIsDraftConvId(cid) && cid === curCid) { next[cid] = list.slice(); continue; }
        const pending = list.filter((t) => t && t.pending);
        if (!pending.length) continue;
        const base = Array.isArray(next[cid]) ? next[cid].slice() : [];
        for (const p of pending) { if (!base.some((t) => String(t.id) === String(p.id))) base.push(p); }
        next[cid] = base;
      }
      gwaState.turnsByConv = next;
    }
    gwaState.lastRenderSig = "";
    gwaRenderThread(false);
  } catch {}
}

async function gwaSendTurn({ text, displayUser = "", attachments = [], replaceTurnId = null, anchor = null }) {
  if (gwaState.busy) return;
  const convId = gwaGetConvId();
  const resolvedAnchor = anchor || gwaCaptureAnchor();
  const context = gwaState.includeCtx ? gwaExtractRecentContext() : "";
  const { projectId, projectName } = gwaGetProjectInfo();
  if (!Array.isArray(gwaState.turnsByConv[convId])) gwaState.turnsByConv[convId] = [];

  const pendingTurn = {
    id: replaceTurnId || Date.now(), startedAt: Date.now(), user: text, ...(displayUser ? { displayUser } : {}), reply: "", images: [], attachments,
    model: gwaState.selectedModel, reasoning: gwaState.selectedReasoning, usedContext: Boolean(context),
    pending: true, stage: "preparing", liveElapsedSec: 0, ...resolvedAnchor,
  };
  const existingIdx = replaceTurnId ? gwaState.turnsByConv[convId].findIndex((t) => String(t.id) === String(replaceTurnId)) : -1;
  if (existingIdx >= 0) gwaState.turnsByConv[convId][existingIdx] = pendingTurn;
  else gwaState.turnsByConv[convId].push(pendingTurn);
  gwaState.busy = true;
  gwaState.lastRenderSig = "";
  gwaRenderThread(true);

  const ticker = setInterval(() => {
    pendingTurn.liveElapsedSec = Math.max(0, Math.round((Date.now() - pendingTurn.startedAt) / 1000));
    gwaUpdateStreamingTurn(pendingTurn);
  }, 1000);

  gwaState.abortCtrl = typeof AbortController === "function" ? new AbortController() : null;
  try {
    const finalTurn = await gwaStreamChat({
      convId, text, displayUser, context, model: gwaState.selectedModel, reasoning: gwaState.selectedReasoning,
      attachments, projectId, projectName, replaceTurnId, ...resolvedAnchor,
    }, (ev) => {
      if (ev.type === "status") { pendingTurn.stage = ev.stage || "thinking"; if (Number.isFinite(ev.elapsedSec)) pendingTurn.liveElapsedSec = ev.elapsedSec; gwaUpdateStreamingTurn(pendingTurn); }
      else if (ev.type === "delta") { pendingTurn.stage = "streaming"; pendingTurn.reply = ev.reply || ""; if (Number.isFinite(ev.elapsedSec)) pendingTurn.liveElapsedSec = ev.elapsedSec; gwaUpdateStreamingTurn(pendingTurn); }
    }, gwaState.abortCtrl ? gwaState.abortCtrl.signal : undefined);
    const idx = gwaState.turnsByConv[convId].indexOf(pendingTurn);
    if (idx >= 0) gwaState.turnsByConv[convId][idx] = { ...finalTurn, ...resolvedAnchor };
  } catch (err) {
    pendingTurn.pending = false;
    if (err?.name !== "AbortError") pendingTurn.error = err.message || String(err);
  } finally {
    clearInterval(ticker);
    gwaState.abortCtrl = null;
    gwaState.busy = false;
    gwaState.lastRenderSig = "";
    gwaRenderThread(true);
  }
}
