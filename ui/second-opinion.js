function gwaExtractAgentReplyText(container, maxChars = 3500) {
  return GWA_HOST.extractElementText(container, maxChars);
}

function gwaBuildSecondOpinionPrompt(replyText) {
  const clean = String(replyText || "").trim();
  if (!clean) return "";
  return `${gwaT("checkPromptPrefix")}\n\n---\n${clean}`;
}

function gwaCaptureAnchorForEl(container, vp) {
  const host = gwaFindHostContainer(vp);
  const kids = gwaGetNativeKids(host);
  let target = container;
  while (target && target.parentElement && target.parentElement !== host) {
    target = target.parentElement;
  }
  const idx = kids.indexOf(target);
  if (idx >= 0) {
    return {
      afterHostCount: idx + 1,
      afterHostSnippet: gwaGetSnippet(kids[idx]),
    };
  }
  return gwaCaptureAnchor();
}

function gwaMountCheckButtons() {
  const vp = GWA_HOST.findViewport();
  if (!vp) return;
  for (const container of GWA_HOST.findAgentReplyContainers(vp)) {
    if (!container || container.querySelector(".gwa-check-row")) continue;
    const text = gwaExtractAgentReplyText(container);
    if (text.length < 24) continue;

    const row = document.createElement("div");
    row.className = "gwa-check-row";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gwa-mini-btn gwa-check-btn";
    btn.title = gwaT("checkInGeminiTitle");
    btn.innerHTML = `${GEMINI_SVG}<span>${gwaEsc(gwaT("checkInGemini"))}</span>`;
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (gwaState.busy) {
        if (typeof gwaShowToast === "function") gwaShowToast(btn, gwaT("enhanceBusy"), true);
        return;
      }
      const freshText = gwaExtractAgentReplyText(container);
      const prompt = gwaBuildSecondOpinionPrompt(freshText);
      if (!prompt) return;
      const anchor = gwaCaptureAnchorForEl(container, vp);
      gwaSendTurn({ text: prompt, displayUser: gwaT("checkPromptPrefix"), anchor });
    });

    row.appendChild(btn);
    container.appendChild(row);
  }
}
