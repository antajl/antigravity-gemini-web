function gwaEnsureNewChatThread(comp) {
  let th = document.getElementById(THREAD_ID);
  if (!comp) { if (th) th.remove(); return null; }
  let anchor = comp;
  while (anchor.parentElement && anchor.parentElement !== document.body) {
    const cs = getComputedStyle(anchor.parentElement);
    if (cs.display === "flex" && cs.flexDirection === "column" && anchor.parentElement.clientHeight >= 220) break;
    anchor = anchor.parentElement;
  }
  const parent = anchor.parentElement;
  if (!parent) return null;
  if (!th) {
    th = document.createElement("div");
    th.id = THREAD_ID;
    th.className = "gwa-newchat-thread";
  }
  if (th.parentElement !== parent || th.nextSibling !== anchor) {
    parent.insertBefore(th, anchor);
  }
  return th;
}

function gwaIsDraftConvId(id) {
  const s = String(id || "").trim().toLowerCase();
  return !s || s === "default" || s.startsWith("draft:");
}

function gwaGetConvId() {
  if (typeof GWA_HOST !== "undefined" && typeof GWA_HOST.getConvId === "function") return GWA_HOST.getConvId();
  const m = location.pathname.match(/\/c\/([a-f0-9-]{8,64})/i);
  if (m) return m[1];
  return "draft:global";
}

function gwaHandleConvTransition(prevId, nextId) {
  if (!prevId || prevId === nextId) return;
  const prevIsDraft = gwaIsDraftConvId(prevId);
  const nextIsDraft = gwaIsDraftConvId(nextId);
  if (prevIsDraft && !nextIsDraft) {
    const draftTurns = Array.isArray(gwaState.turnsByConv[prevId]) ? gwaState.turnsByConv[prevId].filter(Boolean) : [];
    const vp = GWA_HOST.findViewport();
    const userMsgCount = vp
      ? Array.from(vp.querySelectorAll("h5, h6")).filter((h) => GWA_HOST.isUserHeading(h)).length
      : 0;
    const isFreshConv = draftTurns.length > 0 && !gwaState.turnsByConv[nextId] && userMsgCount <= 1;
    if (isFreshConv) {
      const migrated = draftTurns.map((t) => ({ ...t, afterHostCount: 0, afterHostSnippet: "" }));
      gwaState.turnsByConv[nextId] = migrated;
      const done = migrated.filter((t) => !t.pending);
      if (done.length) gwaApi("POST", "/history/adopt", { convId: nextId, turns: done }).catch(() => {});
    }
    delete gwaState.turnsByConv[prevId];
  } else if (nextIsDraft && !gwaState.busy) {
    delete gwaState.turnsByConv[nextId];
  }
}

function gwaFindHostContainer(vp) {
  return typeof GWA_HOST !== "undefined" ? GWA_HOST.findHostContainer(vp) : vp;
}

function gwaGetNativeKids(host) {
  return host
    ? Array.from(host.children).filter((el) => !el.classList?.contains("gwa-turn") && el.id !== THREAD_ID)
    : [];
}

function gwaNormalizeAnchorSnippet(raw) {
  return String(raw || "")
    .replace(/\b\d+[smhd]\s+ago\b/gi, "")
    .replace(/\bjust now\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function gwaGetSnippet(el) {
  return gwaNormalizeAnchorSnippet(el?.innerText || el?.textContent || "").slice(0, 80);
}

function gwaFindTopInsertionRef(host, nativeKids) {
  if (!host || !nativeKids.length) return host ? host.firstChild : null;
  let idx = 0;
  while (idx < nativeKids.length && /^H[1-6]$/i.test(nativeKids[idx].tagName)) {
    idx += 1;
  }
  return idx < nativeKids.length ? nativeKids[idx] : null;
}

function gwaMatchAnchor(t, nativeKids) {
  const rawSnip = gwaNormalizeAnchorSnippet(t?.afterHostSnippet || "");
  if (rawSnip) {
    const key = rawSnip.slice(0, 44);
    for (let i = nativeKids.length - 1; i >= 0; i -= 1) {
      if (gwaGetSnippet(nativeKids[i]).startsWith(key)) return nativeKids[i];
    }
    return null;
  }
  if (Number.isInteger(t?.afterHostCount) && t.afterHostCount > 0) {
    return nativeKids[Math.min(t.afterHostCount, nativeKids.length) - 1] || null;
  }
  return null;
}

function gwaCaptureAnchor() {
  const vp = GWA_HOST.findViewport();
  const host = gwaFindHostContainer(vp);
  const kids = gwaGetNativeKids(host);
  const last = kids.length ? kids[kids.length - 1] : null;
  return {
    afterHostCount: kids.length,
    afterHostSnippet: last ? gwaGetSnippet(last) : "",
  };
}

function gwaExtractRecentContext(maxTurns = 8, maxChars = 4200) {
  return GWA_HOST.extractRecentContext(maxTurns, maxChars);
}
