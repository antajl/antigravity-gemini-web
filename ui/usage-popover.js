let gwaAlertTimer = null;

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

  const fastBadge = isFast ? `<span class="gwa-usage-fast-tag">${gwaEsc(gwaT("usagePaceFast"))}</span>` : "";
  const runwayHtml = runway ? `<span class="gwa-usage-runway">${gwaEsc(runway)}</span>` : "";
  const etaHtml = eta ? `<span class="gwa-usage-eta">${gwaEsc(eta)}</span>` : "";
  const rowCls = "gwa-usage-row" + (isFast ? " gwa-usage-row-fast" : "");

  return `<div class="${rowCls}" title="${gwaEsc(titleParts.join(" · "))}">` +
    `<div class="gwa-usage-row-top"><span class="gwa-usage-label">${gwaEsc(label)}${fastBadge}</span>` +
    `<span class="gwa-usage-meta"><strong>${pctInt}%</strong>${runwayHtml}${etaHtml}</span></div>` +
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
    const stamp = new Date(gwaState.usage.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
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
    ["5h", `5${gwaT("hourUnit")}`, active.fiveHour],
    ["wk", `7${gwaT("dayUnit")}`, active.weekly],
  ];

  for (const [winKey, winTag, bucket] of candidates) {
    if (!bucket || !Number.isFinite(bucket.pct)) continue;
    const pctInt = Math.round(bucket.pct);
    const level = pctInt <= 10 ? "crit" : pctInt <= 20 ? "warn" : "";
    if (!level) continue;
    const key = `${active.name}|${winKey}|${bucket.resetAt || "none"}|${level}`;
    if (alerted[key]) continue;

    gwaMarkAlerted(key);
    const heading = level === "crit" ? gwaT("usageAlertCrit") : gwaT("usageAlertTitle");
    const eta = gwaFormatResetEta(bucket.resetAt);
    const runway = gwaFormatRunway(bucket.runway);
    const bits = [`${gwaT("usageAlertRem")} ${pctInt}%`];
    if (runway) bits.push(runway);
    if (eta) bits.push(`${gwaT("usageResetIn")} ${eta}`);
    gwaShowUsageAlert({
      level,
      title: `${heading} · ${gwaPoolShortName(active)} (${winTag})`,
      detail: bits.join(" · "),
    });
    break;
  }
}
