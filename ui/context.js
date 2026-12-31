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
  const m = location.pathname.match(/\/c\/([a-f0-9-]{8,64})/i);
  if (m) return m[1];
  const { projectId, projectName } = typeof gwaGetProjectInfo === "function" ? gwaGetProjectInfo() : { projectId: "", projectName: "" };
  const scope = String(projectId || "").trim() || String(projectName || "").trim().toLowerCase() || "global";
  return `draft:${scope}`;
}

function gwaHandleConvTransition(prevId, nextId) {
  if (!prevId || prevId === nextId) return;
  const prevIsDraft = gwaIsDraftConvId(prevId);
  const nextIsDraft = gwaIsDraftConvId(nextId);
  if (prevIsDraft && !nextIsDraft) {
    const draftTurns = Array.isArray(gwaState.turnsByConv[prevId]) ? gwaState.turnsByConv[prevId].filter(Boolean) : [];
    const vp = document.querySelector('[data-testid="autoscroll-viewport"]');
    const userMsgCount = vp
      ? Array.from(vp.querySelectorAll("h5, h6")).filter((h) => !h.closest(".gwa-turn") && /^you said$/i.test((h.textContent || "").trim())).length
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
  const candidate = vp.querySelector("div.relative.flex.flex-col.gap-y-3");
  if (candidate) return candidate;
  return vp.firstElementChild || vp;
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
  const vp = document.querySelector('[data-testid="autoscroll-viewport"]');
  const host = gwaFindHostContainer(vp);
  const kids = gwaGetNativeKids(host);
  const last = kids.length ? kids[kids.length - 1] : null;
  return {
    afterHostCount: kids.length,
    afterHostSnippet: last ? gwaGetSnippet(last) : "",
  };
}

function gwaExtractRecentContext(maxTurns = 8, maxChars = 4200) {
  const vp = document.querySelector('[data-testid="autoscroll-viewport"]');
  if (!vp) return "";

  const entries = [];
  const headings = Array.from(vp.querySelectorAll("h5, h6"));
  for (const h of headings) {
    if (h.closest(".gwa-turn, #gwa-thread")) continue;
    const label = (h.textContent || "").trim().toLowerCase();
    const isUser = label === "you said";
    const isAgent = label === "agent said";
    if (!isUser && !isAgent) continue;
    const container = h.parentElement;
    if (!container) continue;

    const clone = container.cloneNode(true);
    // Preserve inline file-link button text (e.g. "ui/boot.js") before stripping UI action buttons
    clone.querySelectorAll("button").forEach((btn) => {
      const isInlineLink = Boolean(btn.closest("p, li, td, th, h1, h2, h3, h4")) && !btn.closest("[data-testid='worked-for-collapsible'], [data-testid='step-plan']");
      if (isInlineLink) {
        const txt = (btn.textContent || "").trim();
        btn.replaceWith(txt ? `\`${txt}\`` : "");
      } else {
        btn.remove();
      }
    });
    clone.querySelectorAll("h5, h6, style, script, noscript, [data-testid='worked-for-collapsible'], [data-testid='step-plan'], .gwa-turn, #gwa-thread, svg").forEach((el) => el.remove());
    clone.querySelectorAll("span, time").forEach((el) => {
      if (el.children.length === 0 && /^(\d+[smhd]\s+ago|just now)$/i.test((el.textContent || "").trim())) {
        el.remove();
      }
    });
    let text = (clone.innerText || clone.textContent || "")
      .replace(/\s*\d+[smhd]\s+ago\s*$/i, "")
      .replace(/\s*just now\s*$/i, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (!text) continue;
    if (text.length > 900) text = text.slice(0, 900) + "...";
    entries.push({ role: isUser ? "Пользователь" : "Ассистент (Antigravity)", text });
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
}
