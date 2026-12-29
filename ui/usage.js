const GWA_USAGE_POLL_MS = 45000;
const GWA_FIVE_H_MS = 5 * 60 * 60 * 1000;
const GWA_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

let gwaUsageVisHandler = null;

function gwaQuotaColor(pct) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const l = document.documentElement?.dataset?.gwaTheme === "light";
  const [c0, c1, c2] = l ? [[220, 38, 38], [202, 138, 4], [22, 163, 74]] : [[239, 68, 68], [234, 179, 8], [34, 197, 94]];
  const [a, b, t] = p >= 50 ? [c1, c2, (p - 50) / 50] : [c0, c1, p / 50];
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)}, ${Math.round(a[1] + (b[1] - a[1]) * t)}, ${Math.round(a[2] + (b[2] - a[2]) * t)})`;
}

function gwaFormatResetEta(isoStr) {
  if (!isoStr) return "";
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return "";
  const secs = Math.floor((ts - Date.now()) / 1000);
  if (secs <= 0) return gwaT("usageResetSoon");
  const mins = Math.floor(secs / 60);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}${gwaT("dayUnit")} ${hours % 24}${gwaT("hourUnit")}`;
  if (hours > 0) return `${hours}${gwaT("hourUnit")} ${mins % 60}${gwaT("minUnit")}`;
  return `${Math.max(1, mins)}${gwaT("minUnit")}`;
}

function gwaComputePace(pct, isoStr, spanMs) {
  if (pct == null || !isoStr) return null;
  const ts = Date.parse(isoStr);
  if (!Number.isFinite(ts)) return null;
  const leftMs = ts - Date.now();
  if (leftMs <= 0 || leftMs >= spanMs) return null;
  const expectedPct = Math.round((leftMs / spanMs) * 100);
  if (pct >= 99.5 && expectedPct >= 98) return null;
  const delta = Math.round(pct) - expectedPct;
  const trend = (pct <= 1 && expectedPct > 2) || delta <= -5 ? "fast" : delta >= 5 ? "slow" : "ok";
  return { expectedPct, delta, trend };
}

function gwaDetectActiveFamily() {
  const el = document.querySelector('[data-testid="model-selector-trigger"]');
  const txt = (el?.textContent || "").trim();
  if (/claude|opus|sonnet|haiku|gpt|openai/i.test(txt)) return "claude";
  return "gemini";
}

function gwaPickActivePool(groups) {
  if (!Array.isArray(groups) || !groups.length) return null;
  const fam = gwaDetectActiveFamily();
  return groups.find((g) => g.family === fam) || groups.find((g) => g.fiveHour || g.weekly) || groups[0];
}

function gwaPoolShortName(group) {
  if (group?.family === "gemini") return "Gemini";
  if (group?.family === "claude") return "Claude / GPT";
  return String(group?.name || "Quotas");
}

function gwaBuildRing(pct, tag, tip, isMuted = false) {
  const r = 11;
  const circ = 2 * Math.PI * r;
  const hasVal = typeof pct === "number" && Number.isFinite(pct);
  const clamped = hasVal ? Math.max(0, Math.min(100, Math.round(pct))) : 0;
  const offset = circ * (1 - clamped / 100);
  const color = hasVal ? gwaQuotaColor(clamped) : "transparent";
  const label = hasVal ? String(clamped) : (isMuted ? "--" : "!");
  const sm = clamped >= 100 ? " gwa-ring-val-sm" : "";
  const valCls = isMuted ? " gwa-usage-muted" : "";
  const arc = hasVal && clamped > 0
    ? `<circle class="gwa-ring-fill" cx="13" cy="13" r="${r}" stroke="${color}" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 13 13)"/>`
    : "";
  const tagHtml = tag ? `<span class="gwa-ring-tag">${gwaEsc(tag)}</span>` : "";
  return `<span class="gwa-ring-item" title="${gwaEsc(tip)}">${tagHtml}` +
    `<span class="gwa-ring"><svg class="gwa-ring-svg" viewBox="0 0 26 26" aria-hidden="true">` +
    `<circle class="gwa-ring-track" cx="13" cy="13" r="${r}"/>${arc}</svg>` +
    `<span class="gwa-ring-val${sm}${valCls}">${label}</span></span></span>`;
}

function gwaBuildPillMarkup() {
  const groups = gwaState.usage?.groups;
  const t5 = `5${gwaT("hourUnit")}`;
  const t7 = `7${gwaT("dayUnit")}`;
  if (Array.isArray(groups) && groups.length) {
    const active = gwaPickActivePool(groups);
    if (active) {
      const rings = [];
      const tips = [];
      const add = (tag, label, bucket) => {
        if (!bucket) return;
        const p = Math.round(bucket.pct);
        const eta = gwaFormatResetEta(bucket.resetAt);
        const tip = `${label}: ${p}%${eta ? ` (${eta})` : ""}`;
        tips.push(tip);
        rings.push(gwaBuildRing(p, tag, tip));
      };
      add(t5, gwaT("usage5hFull"), active.fiveHour);
      add(t7, gwaT("usageWkFull"), active.weekly);
      const p5 = active.fiveHour ? Math.round(active.fiveHour.pct) : "";
      const pw = active.weekly ? Math.round(active.weekly.pct) : "";
      const title = `${gwaPoolShortName(active)} — ${tips.join(" · ")}`;
      const theme = document.documentElement?.dataset?.gwaTheme || "dark";
      return { html: rings.join(""), title, sig: `ok|${active.name}|${p5}|${pw}|${gwaLang}|${theme}` };
    }
  }
  if (gwaState.usageError) {
    const tip = `${gwaT("usageUnavailable")}: ${gwaState.usageError}`;
    return { html: gwaBuildRing(null, "", tip, false), title: tip, sig: `err|${gwaState.usageError}|${gwaLang}` };
  }
  return {
    html: gwaBuildRing(null, t5, gwaT("usage5hFull"), true) + gwaBuildRing(null, t7, gwaT("usageWkFull"), true),
    title: gwaT("usageHeader"),
    sig: `load|${gwaLang}`,
  };
}

function gwaRenderUsagePill() {
  const pill = document.querySelector(".gwa-usage-pill");
  if (!pill) return;
  const { html, title, sig } = gwaBuildPillMarkup();
  if (pill.dataset.gwaSig !== sig) { pill.dataset.gwaSig = sig; pill.innerHTML = html; }
  if (pill.title !== title) { pill.title = title; pill.setAttribute("aria-label", title); }
}

function gwaMountUsagePill(comp, nativeModel, flexRow) {
  if (!comp) return;
  const existing = comp.querySelectorAll(".gwa-usage-pill");
  if (existing.length > 0) {
    existing.forEach((el, idx) => { if (idx > 0) el.remove(); });
    gwaRenderUsagePill();
    return;
  }
  const pill = document.createElement("button");
  pill.type = "button";
  pill.className = "gwa-usage-pill";
  gwaMirrorTypography(nativeModel, pill);
  pill.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    gwaOpenUsagePopover(pill);
  });

  const footer = flexRow?.parentElement;
  if (footer && footer !== comp && footer.children.length >= 2) {
    footer.insertBefore(pill, footer.lastElementChild);
  } else if (flexRow && flexRow !== comp) {
    flexRow.appendChild(pill);
  } else {
    comp.appendChild(pill);
  }
  gwaRenderUsagePill();
}

function gwaRenderUsageRow(label, bucket, spanMs) {
  if (!bucket) return "";
  const pct = Math.max(0, Math.min(100, Number(bucket.pct) || 0));
  const pctInt = Math.round(pct);
  const color = gwaQuotaColor(pct);
  const eta = gwaFormatResetEta(bucket.resetAt);
  const pace = gwaComputePace(pct, bucket.resetAt, spanMs);
  let markHtml = "";
  let rowTitle = "";
  if (pace) {
    const pLabel = pace.trend === "fast" ? gwaT("usagePaceFast") : pace.trend === "slow" ? gwaT("usagePaceSlow") : gwaT("usagePaceOk");
    const sign = pace.delta > 0 ? `+${pace.delta}%` : pace.delta < 0 ? `${pace.delta}%` : "";
    rowTitle = `${gwaT("usageExpected")} ${pace.expectedPct}% · ${pLabel}${sign ? ` (${sign})` : ""}`;
    markHtml = `<span class="gwa-usage-pace-mark" style="left:${pace.expectedPct}%"></span>`;
  }
  const etaHtml = eta ? `<span class="gwa-usage-eta">${gwaEsc(eta)}</span>` : "";
  return `<div class="gwa-usage-row" title="${gwaEsc(rowTitle)}">` +
    `<div class="gwa-usage-row-top"><span>${gwaEsc(label)}</span><span class="gwa-usage-meta"><strong>${pctInt}%</strong>${etaHtml}</span></div>` +
    `<div class="gwa-usage-track"><div class="gwa-usage-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div>${markHtml}</div>` +
    `</div>`;
}

function gwaRenderUsagePopoverBody(pop) {
  const groups = gwaState.usage?.groups || [];
  const activeFam = gwaDetectActiveFamily();
  const body = pop.querySelector(".gwa-usage-body");
  const foot = pop.querySelector(".gwa-usage-foot");
  if (!body || !foot) return;

  if (!groups.length) {
    body.innerHTML = `<div class="gwa-usage-empty">${gwaEsc(gwaState.usageError || gwaT("usageLoading"))}</div>`;
    foot.textContent = "";
    return;
  }

  body.innerHTML = groups.map((g) => {
    const isActive = g.family === activeFam;
    const badge = isActive ? `<span class="gwa-usage-active-tag">${gwaEsc(gwaT("usageActivePool"))}</span>` : "";
    const rows = [
      gwaRenderUsageRow(gwaT("usage5hFull"), g.fiveHour, GWA_FIVE_H_MS),
      gwaRenderUsageRow(gwaT("usageWkFull"), g.weekly, GWA_WEEK_MS),
    ].join("");
    return `<div class="gwa-usage-pool">` +
      `<div class="gwa-usage-pool-hdr"><span>${gwaEsc(gwaPoolShortName(g))}</span>${badge}</div>` +
      rows +
      `</div>`;
  }).join("");

  if (gwaState.usage?.fetchedAt) {
    const t = new Date(gwaState.usage.fetchedAt);
    const stamp = t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    foot.textContent = gwaState.usageError
      ? `${gwaT("usageUnavailable")} (${stamp})`
      : `${gwaT("usageUpdatedAgo")} ${stamp}`;
  } else {
    foot.textContent = "";
  }
}

function gwaPositionUsagePopover(pop, anchor) {
  const ar = anchor.getBoundingClientRect();
  const pr = pop.getBoundingClientRect();
  pop.style.left = `${Math.max(8, Math.min(window.innerWidth - pr.width - 8, ar.right - pr.width))}px`;
  pop.style.top = `${Math.max(8, ar.top - pr.height - 6)}px`;
}

function gwaCloseUsagePopover() {
  document.getElementById(USAGE_POPOVER_ID)?.remove();
}

function gwaOpenUsagePopover(anchor) {
  if (document.getElementById(USAGE_POPOVER_ID)) { gwaCloseUsagePopover(); return; }
  if (typeof gwaCloseMenu === "function") gwaCloseMenu();
  const pop = document.createElement("div");
  pop.id = USAGE_POPOVER_ID;
  pop.className = "gwa-usage-popover";
  const hdr = document.createElement("div");
  hdr.className = "gwa-menu-header";
  hdr.innerHTML = `<span>${gwaEsc(gwaT("usageHeader"))}</span>`;
  const refBtn = document.createElement("button");
  refBtn.type = "button";
  refBtn.className = "gwa-menu-refresh";
  refBtn.title = gwaT("usageRefresh");
  refBtn.innerHTML = REFRESH_SVG;
  refBtn.addEventListener("click", (e) => { e.stopPropagation(); gwaRefreshUsage(true); });
  hdr.appendChild(refBtn);
  const body = document.createElement("div");
  body.className = "gwa-usage-body";
  const foot = document.createElement("div");
  foot.className = "gwa-usage-foot";
  pop.append(hdr, body, foot);
  document.body.appendChild(pop);
  gwaRenderUsagePopoverBody(pop);
  gwaPositionUsagePopover(pop, anchor);
  if (!gwaState.usage?.groups?.length) gwaRefreshUsage(true);
}

async function gwaRefreshUsage(force = false) {
  if (gwaState.usageLoading) return;
  gwaState.usageLoading = true;
  const popBtn = document.querySelector(`#${USAGE_POPOVER_ID} .gwa-menu-refresh`);
  if (popBtn) popBtn.classList.add("gwa-spinning");
  try {
    const data = await gwaApi("GET", force ? "/usage?refresh=1" : "/usage");
    if (Array.isArray(data.groups)) {
      gwaState.usage = { groups: data.groups, fetchedAt: data.fetchedAt || Date.now() };
      gwaState.usageError = "";
    }
  } catch (err) {
    gwaState.usageError = err?.message || gwaT("usageUnavailable");
  } finally {
    gwaState.usageLoading = false;
    if (popBtn) popBtn.classList.remove("gwa-spinning");
    gwaRenderUsagePill();
    const pop = document.getElementById(USAGE_POPOVER_ID);
    const pill = document.querySelector(".gwa-usage-pill");
    if (pop) {
      gwaRenderUsagePopoverBody(pop);
      if (pill) gwaPositionUsagePopover(pop, pill);
    }
  }
}

function gwaStartUsagePolling() {
  gwaStopUsagePolling();
  gwaRefreshUsage(false);
  gwaState.usagePollTimer = setInterval(() => {
    if (!document.hidden) gwaRefreshUsage(false);
  }, GWA_USAGE_POLL_MS);
  gwaUsageVisHandler = () => {
    if (document.hidden) return;
    const age = gwaState.usage?.fetchedAt ? Date.now() - gwaState.usage.fetchedAt : Infinity;
    if (age > 30000) gwaRefreshUsage(false);
  };
  document.addEventListener("visibilitychange", gwaUsageVisHandler);
}

function gwaStopUsagePolling() {
  if (gwaState.usagePollTimer) { clearInterval(gwaState.usagePollTimer); gwaState.usagePollTimer = null; }
  if (gwaUsageVisHandler) { document.removeEventListener("visibilitychange", gwaUsageVisHandler); gwaUsageVisHandler = null; }
}
