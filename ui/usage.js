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

function gwaFormatRunway(runway) {
  const h = Number(runway?.hours);
  if (!Number.isFinite(h) || h <= 0) return "";
  const totalMins = Math.max(1, Math.round(h * 60));
  if (totalMins >= 24 * 60) return `~${Math.round(totalMins / (24 * 60))}${gwaT("dayUnit")}`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs >= 1) return `~${hrs}${gwaT("hourUnit")}${mins > 0 ? ` ${mins}${gwaT("minUnit")}` : ""}`;
  return `~${mins}${gwaT("minUnit")}`;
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
  const elapsedOk = leftMs <= spanMs * 0.85;
  const trend = elapsedOk && ((pct <= 1 && expectedPct > 2) || delta <= -5) ? "fast" : delta >= 5 ? "slow" : "ok";
  return { expectedPct, delta, trend };
}

function gwaDetectActiveFamily() {
  return GWA_HOST.detectActiveFamily();
}

function gwaPickActivePool(groups) {
  if (!Array.isArray(groups) || !groups.length) return null;
  const fam = gwaDetectActiveFamily();
  return groups.find((g) => g.family === fam) || groups.find((g) => g.fiveHour || g.weekly) || groups[0];
}

function gwaPoolShortName(group) {
  return GWA_HOST.poolShortName(group);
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
  const t5 = GWA_HOST.shortWindowTag();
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
      add(t5, GWA_HOST.shortWindowFull(), active.fiveHour);
      add(t7, gwaT("usageWkFull"), active.weekly);
      const p5 = active.fiveHour ? Math.round(active.fiveHour.pct) : "";
      const pw = active.weekly ? Math.round(active.weekly.pct) : "";
      const r5 = active.fiveHour?.resetAt || "";
      const rw = active.weekly?.resetAt || "";
      const title = `${gwaPoolShortName(active)} — ${tips.join(" · ")}`;
      const theme = document.documentElement?.dataset?.gwaTheme || "dark";
      return { html: rings.join(""), title, sig: `ok|${active.name}|${p5}|${pw}|${r5}|${rw}|${gwaLang}|${theme}` };
    }
  }
  if (gwaState.usageError) {
    const tip = `${gwaT("usageUnavailable")}: ${gwaState.usageError}`;
    return { html: gwaBuildRing(null, "", tip, false), title: tip, sig: `err|${gwaState.usageError}|${gwaLang}` };
  }
  return {
    html: gwaBuildRing(null, t5, GWA_HOST.shortWindowFull(), true) + gwaBuildRing(null, t7, gwaT("usageWkFull"), true),
    title: gwaT("usageQuotas"),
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
  const existing = document.querySelectorAll(".gwa-usage-pill");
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
  GWA_HOST.mountUsagePill(comp, pill, nativeModel, flexRow);
  gwaRenderUsagePill();
}

async function gwaRefreshUsage(force = false) {
  if (gwaState.usageLoading) return;
  gwaState.usageLoading = true;
  const popBtn = document.querySelector(`#${USAGE_POPOVER_ID} .gwa-menu-refresh`);
  if (popBtn) popBtn.classList.add("gwa-spinning");
  try {
    const prov = encodeURIComponent(GWA_HOST.usageProvider || "antigravity");
    const qs = force ? `?provider=${prov}&refresh=1` : `?provider=${prov}`;
    const data = await gwaApi("GET", `/usage${qs}`);
    if (Array.isArray(data.groups)) {
      gwaState.usage = { groups: data.groups, fetchedAt: data.fetchedAt || Date.now() };
      gwaState.usageError = "";
      if (typeof gwaCheckUsageAlerts === "function") gwaCheckUsageAlerts(data.groups);
    }
  } catch (err) {
    gwaState.usageError = err?.message || gwaT("usageUnavailable");
  } finally {
    gwaState.usageLoading = false;
    if (popBtn) popBtn.classList.remove("gwa-spinning");
    gwaRenderUsagePill();
    const pop = document.getElementById(USAGE_POPOVER_ID);
    const pill = document.querySelector(".gwa-usage-pill");
    if (pop && typeof gwaRenderUsagePopoverBody === "function") {
      gwaRenderUsagePopoverBody(pop);
      if (pill && typeof gwaPositionUsagePopover === "function") gwaPositionUsagePopover(pop, pill);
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
