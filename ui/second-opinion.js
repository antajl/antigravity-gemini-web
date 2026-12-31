function gwaExtractAgentReplyText(container, maxChars = 3500) {
  if (!container) return "";
  const clone = container.cloneNode(true);
  clone.querySelectorAll("button").forEach((btn) => {
    const isInlineLink =
      Boolean(btn.closest("p, li, td, th, h1, h2, h3, h4")) &&
      !btn.closest("[data-testid='worked-for-collapsible'], [data-testid='step-plan'], .gwa-check-row");
    if (isInlineLink) {
      const txt = (btn.textContent || "").trim();
      btn.replaceWith(txt ? `\`${txt}\`` : "");
    } else {
      btn.remove();
    }
  });
  clone
    .querySelectorAll(
      "h5, h6, style, script, noscript, [data-testid='worked-for-collapsible'], [data-testid='step-plan'], .gwa-turn, .gwa-check-row, #gwa-thread, svg"
    )
    .forEach((el) => el.remove());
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
  if (text.length > maxChars) text = text.slice(0, maxChars) + "...";
  return text;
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
  const vp = document.querySelector('[data-testid="autoscroll-viewport"]');
  if (!vp) return;
  const headings = Array.from(vp.querySelectorAll("h5, h6")).filter(
    (h) => !h.closest(".gwa-turn, #gwa-thread") && /^agent said$/i.test((h.textContent || "").trim())
  );
  for (const h of headings) {
    const container = h.parentElement;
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
