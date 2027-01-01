let gwaAlertTimer = null;

function gwaFmtHm(d) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function gwaSlotShortLabel(resetAt, spanMs, slotCount, idx, isWeekly) {
  const endMs = Date.parse(String(resetAt || ""));
  if (!Number.isFinite(endMs)) return "";
  const slotMs = spanMs / slotCount;
  const d = new Date(idx === slotCount - 1 && !isWeekly ? endMs : endMs - spanMs + idx * slotMs);
  if (isWeekly) {
    try { return new Intl.DateTimeFormat(gwaLang, { weekday: "short" }).format(d).replace(/\.$/, ""); }
    catch { return String(d.getDate()); }
  }
  return idx === 0 || idx === Math.floor(slotCount / 2) || idx === slotCount - 1 ? gwaFmtHm(d) : "";
}

function gwaSlotTipLabel(resetAt, spanMs, slotCount, idx, isWeekly, fallback) {
  const endMs = Date.parse(String(resetAt || ""));
  if (!Number.isFinite(endMs)) return fallback;
  const slotMs = spanMs / slotCount;
  const s = new Date(endMs - spanMs + idx * slotMs);
  if (isWeekly) {
    try { return new Intl.DateTimeFormat(gwaLang, { weekday: "short", day: "numeric", month: "short" }).format(s).replace(/\.$/, ""); }
    catch { return fallback; }
  }
  return `${gwaFmtHm(s)}–${gwaFmtHm(new Date(endMs - spanMs + (idx + 1) * slotMs))}`;
}

function gwaRenderBurnBars(buckets, isWeekly, resetAt, spanMs) {
  if (!Array.isArray(buckets) || !buckets.length) return "";
  const maxSpent = Math.max(10, ...buckets.map((b) => Number(b?.spent) || 0));
  const prefix = isWeekly ? gwaT("usageDaySlot") : gwaT("usageSlotPrefix");
  const count = buckets.length;
  const cells = buckets.map((b) => {
    const idx = b.i || 0;
    const lbl = gwaSlotShortLabel(resetAt, spanMs, count, idx, isWeekly);
    const tipLbl = gwaSlotTipLabel(resetAt, spanMs, count, idx, isWeekly, `${prefix} ${idx + 1}`);
    const lblHtml = `<span class="gwa-burn-lbl">${gwaEsc(lbl || "\u00a0")}</span>`;
    if (b.isFuture) {
      return `<div class="gwa-burn-col">` +
        `<span class="gwa-burn-slot gwa-burn-future" title="${gwaEsc(`${tipLbl}: ${gwaT("usageSlotFuture")}`)}"></span>` +
        `${lblHtml}</div>`;
    }
    const spent = Math.max(0, Number(b.spent) || 0);
    const spentStr = spent > 0 ? `-${spent < 1 ? spent.toFixed(1) : Math.round(spent)}%` : "0%";
    const hPct = spent > 0 ? Math.max(20, Math.min(100, Math.round((spent / maxSpent) * 100))) : 0;
    const tone = spent >= 20 ? "var(--gwa-error)" : spent >= 8 ? "#eab308" : "var(--gwa-accent)";
    const fill = hPct > 0
      ? `<i class="gwa-burn-fill" style="height:${hPct}%;background:${tone}"></i>`
      : `<i class="gwa-burn-idle"></i>`;
    return `<div class="gwa-burn-col"><span class="gwa-burn-slot" title="${gwaEsc(`${tipLbl}: ${spentStr}`)}">${fill}</span>${lblHtml}</div>`;
  }).join("");
  return `<div class="gwa-burn-bars" aria-hidden="true">${cells}</div>`;
}

function gwaRenderUsageRow(label, bucket, spanMs) {
  if (!bucket) return "";
  const pct = Math.max(0, Math.min(100, Number(bucket.pct) || 0));
  const pctInt = Math.round(pct);
  const color = gwaQuotaColor(pct);
  const eta = gwaFormatResetEta(bucket.resetAt);
  const runway = gwaFormatRunway(bucket.runway);
  const pace = gwaComputePace(pct, bucket.resetAt, spanMs);
  const isFast = pace?.trend === "fast";

  let markHtml = "";
  const titleParts = [];
  if (pace) {
    const pLabel = isFast ? gwaT("usagePaceFast") : pace.trend === "slow" ? gwaT("usagePaceSlow") : gwaT("usagePaceOk");
    const sign = pace.delta > 0 ? `+${pace.delta}%` : pace.delta < 0 ? `${pace.delta}%` : "";
    titleParts.push(`${gwaT("usageExpected")} ${pace.expectedPct}% · ${pLabel}${sign ? ` (${sign})` : ""}`);
    markHtml = `<span class="gwa-usage-pace-mark" style="left:${pace.expectedPct}%"></span>`;
  }
  if (runway) titleParts.push(`${gwaT("usageRunwayPrefix")} ${runway}`);

  const etaHtml = eta ? `<span class="gwa-usage-eta">${gwaEsc(eta)}</span>` : "";
  const rowCls = "gwa-usage-row" + (isFast ? " gwa-usage-row-fast" : "");
  const barsHtml = gwaRenderBurnBars(bucket.buckets, spanMs === GWA_WEEK_MS, bucket.resetAt, spanMs);

  return `<div class="${rowCls}" title="${gwaEsc(titleParts.join(" · "))}">` +
    `<div class="gwa-usage-row-top"><span class="gwa-usage-label">${gwaEsc(label)}</span>` +
    `<span class="gwa-usage-meta"><strong>${pctInt}%</strong>${etaHtml}</span></div>` +
    `<div class="gwa-usage-track"><div class="gwa-usage-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div>${markHtml}</div>` +
    barsHtml +
    `</div>`;
}

function gwaBindUsageRefreshBtn(container) {
  const btn = container?.querySelector(".gwa-menu-refresh");
  if (!btn) return;
  if (gwaState.usageLoading) btn.classList.add("gwa-spinning");
  btn.addEventListener("click", (e) => { e.stopPropagation(); gwaRefreshUsage(true); });
}

function gwaRenderUsagePopoverBody(pop) {
  const groups = gwaState.usage?.groups || [];
  const activeFam = gwaDetectActiveFamily();
  const body = pop.querySelector(".gwa-usage-body");
  if (!body) return;

  const stamp = gwaState.usage?.fetchedAt
    ? new Date(gwaState.usage.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "";
  const footText = stamp
    ? (gwaState.usageError ? `${gwaT("usageUnavailable")} (${stamp})` : `${gwaT("usageUpdatedAgo")} ${stamp}`)
    : "";
  const updHtml = footText ? `<span class="gwa-usage-foot-inline">${gwaEsc(footText)}</span>` : "";
  const refHtml = `<button type="button" class="gwa-menu-refresh" title="${gwaEsc(gwaT("usageRefresh"))}">${REFRESH_SVG}</button>`;

  if (!groups.length) {
    body.innerHTML = `<div class="gwa-usage-pool-hdr"><span class="gwa-usage-empty" style="padding:0">${gwaEsc(gwaState.usageError || gwaT("usageLoading"))}</span><span class="gwa-usage-hdr-right">${updHtml}${refHtml}</span></div>`;
    gwaBindUsageRefreshBtn(body);
    return;
  }

  body.innerHTML = groups.map((g, idx) => {
    const isActive = groups.length > 1 && g.family === activeFam;
    const badge = isActive ? `<span class="gwa-usage-active-tag">${gwaEsc(gwaT("usageActivePool"))}</span>` : "";
    const right = idx === 0
      ? `<span class="gwa-usage-hdr-right">${badge}${updHtml}${refHtml}</span>`
      : badge;
    const shortMs = g.fiveHour?.spanMs || GWA_HOST.shortWindowMs || GWA_FIVE_H_MS;
    const rows = [
      gwaRenderUsageRow(gwaT("usageWkFull"), g.weekly, GWA_WEEK_MS),
      gwaRenderUsageRow(GWA_HOST.shortWindowFull(), g.fiveHour, shortMs),
    ].join("");
    return `<div class="gwa-usage-pool">` +
      `<div class="gwa-usage-pool-hdr"><span>${gwaEsc(gwaPoolShortName(g))}</span>${right}</div>` +
      rows +
      `</div>`;
  }).join("");
  gwaBindUsageRefreshBtn(body);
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
  const body = document.createElement("div");
  body.className = "gwa-usage-body";
  pop.append(body);
  document.body.appendChild(pop);
  gwaRenderUsagePopoverBody(pop);
  gwaPositionUsagePopover(pop, anchor);
  if (!gwaState.usage?.groups?.length) gwaRefreshUsage(true);
}

function gwaReadAlertedMap() {
  try {
    const raw = JSON.parse(localStorage.getItem(USAGE_ALERT_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function gwaMarkAlerted(key) {
  try {
    const map = gwaReadAlertedMap();
    map[key] = Date.now();
    const keys = Object.keys(map);
    if (keys.length > 24) {
      keys.sort((a, b) => map[a] - map[b]).slice(0, keys.length - 24).forEach((k) => delete map[k]);
    }
    localStorage.setItem(USAGE_ALERT_KEY, JSON.stringify(map));
  } catch {}
}

function gwaCloseUsageAlert() {
  if (gwaAlertTimer) { clearTimeout(gwaAlertTimer); gwaAlertTimer = null; }
  document.getElementById(USAGE_ALERT_ID)?.remove();
}

function gwaShowUsageAlert({ level, title, detail }) {
  gwaCloseUsageAlert();
  const card = document.createElement("div");
  card.id = USAGE_ALERT_ID;
  card.className = `gwa-usage-alert gwa-alert-${level}`;
  card.setAttribute("role", "status");
  card.innerHTML =
    `<div class="gwa-alert-icon">${ALERT_SVG}</div>` +
    `<div class="gwa-alert-body"><div class="gwa-alert-title">${gwaEsc(title)}</div>` +
    `<div class="gwa-alert-detail">${gwaEsc(detail)}</div></div>` +
    `<button type="button" class="gwa-alert-close" title="${gwaEsc(gwaT("usageAlertDismiss"))}">${CLOSE_SVG}</button>`;

  card.querySelector(".gwa-alert-close").addEventListener("click", (e) => {
    e.stopPropagation();
    gwaCloseUsageAlert();
  });
  card.addEventListener("click", () => {
    gwaCloseUsageAlert();
    const pill = document.querySelector(".gwa-usage-pill");
    if (pill && !document.getElementById(USAGE_POPOVER_ID)) gwaOpenUsagePopover(pill);
  });

  const scheduleHide = () => {
    if (gwaAlertTimer) clearTimeout(gwaAlertTimer);
    gwaAlertTimer = setTimeout(gwaCloseUsageAlert, 9000);
  };
  card.addEventListener("mouseenter", () => { if (gwaAlertTimer) { clearTimeout(gwaAlertTimer); gwaAlertTimer = null; } });
  card.addEventListener("mouseleave", scheduleHide);
  document.body.appendChild(card);
  scheduleHide();
}

function gwaCheckUsageAlerts(groups) {
  const active = gwaPickActivePool(groups);
  if (!active) return;
  const alerted = gwaReadAlertedMap();
  const candidates = [
    ["wk", `7${gwaT("dayUnit")}`, active.weekly],
    ["5h", GWA_HOST.shortWindowTag(), active.fiveHour],
  ];
  const pending = [];
  for (const [winKey, winTag, bucket] of candidates) {
    if (!bucket || !Number.isFinite(bucket.pct)) continue;
    const pctInt = Math.round(bucket.pct);
    const level = pctInt <= 10 ? "crit" : pctInt <= 25 ? "warn" : "";
    if (!level) continue;
    const key = `${active.name}|${winKey}|${bucket.resetAt || "none"}|${level}`;
    if (alerted[key]) continue;
    pending.push({ winTag, bucket, pctInt, level, key });
  }
  if (!pending.length) return;
  pending.sort((a, b) => (a.level === b.level ? a.pctInt - b.pctInt : a.level === "crit" ? -1 : 1));
  const pick = pending[0];
  gwaMarkAlerted(pick.key);
  const heading = pick.level === "crit" ? gwaT("usageAlertCrit") : gwaT("usageAlertTitle");
  const eta = gwaFormatResetEta(pick.bucket.resetAt);
  const runway = gwaFormatRunway(pick.bucket.runway);
  const bits = [`${gwaT("usageAlertRem")} ${pick.pctInt}%`];
  if (runway) bits.push(runway);
  if (eta) bits.push(`${gwaT("usageResetIn")} ${eta}`);
  gwaShowUsageAlert({
    level: pick.level,
    title: `${heading} · ${gwaPoolShortName(active)} (${pick.winTag})`,
    detail: bits.join(" · "),
  });
}
