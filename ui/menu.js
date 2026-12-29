function gwaCancelSubmenuClose() {
  if (gwaState.submenuCloseTimer) {
    clearTimeout(gwaState.submenuCloseTimer);
    gwaState.submenuCloseTimer = null;
  }
}

function gwaScheduleSubmenuClose() {
  gwaCancelSubmenuClose();
  gwaState.submenuCloseTimer = setTimeout(() => {
    gwaCloseSubmenu();
  }, 170);
}

function gwaCloseSubmenu() {
  gwaCancelSubmenuClose();
  const old = document.getElementById(SUBMENU_ID);
  if (old) old.remove();
  document.querySelectorAll(".gwa-menu-item.gwa-hovered").forEach((el) => el.classList.remove("gwa-hovered"));
}

function gwaCloseMenu() {
  gwaCloseSubmenu();
  const old = document.getElementById(MENU_ID);
  if (old) old.remove();
}

async function gwaRefreshModels() {
  try {
    const data = await gwaApi("GET", "/models");
    if (Array.isArray(data.models) && data.models.length) {
      gwaState.models = data.models;
      const checked = gwaState.models.find((m) => m.checked);
      if (!gwaState.selectedModel && checked) gwaState.selectedModel = checked.name;
    }
    if (Array.isArray(data.reasoning) && data.reasoning.length) {
      gwaState.reasoningOptions = data.reasoning;
      const rChecked = gwaState.reasoningOptions.find((r) => r.checked);
      if (!gwaState.selectedReasoning && rChecked) gwaState.selectedReasoning = rChecked.name;
    }
    gwaUpdateToolbarLabels();
  } catch {}
}

function gwaIsAutoModel(m) {
  return /^(авто|auto)$/i.test(String(m?.name || m?.id || "").trim());
}

function gwaOpenEffortSubmenu(rowEl, modelObj, menuRect) {
  gwaCloseSubmenu();
  if (!gwaState.reasoningOptions.length || gwaIsAutoModel(modelObj)) return;
  rowEl.classList.add("gwa-hovered");

  const sub = document.createElement("div");
  sub.id = SUBMENU_ID;
  sub.className = "gwa-submenu";
  sub.addEventListener("mouseenter", gwaCancelSubmenuClose);
  sub.addEventListener("mouseleave", gwaScheduleSubmenuClose);

  const hdr = document.createElement("div");
  hdr.className = "gwa-menu-header";
  hdr.textContent = gwaT("reasoningHeader");
  sub.appendChild(hdr);

  const isActiveModel = gwaState.selectedModel
    ? modelObj.name.toLowerCase() === gwaState.selectedModel.toLowerCase()
    : Boolean(modelObj.checked);

  for (const r of gwaState.reasoningOptions) {
    const isSel = isActiveModel && (gwaState.selectedReasoning
      ? r.name.toLowerCase() === gwaState.selectedReasoning.toLowerCase()
      : Boolean(r.checked));
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "gwa-menu-item";
    btn.title = r.desc || "";
    btn.innerHTML = `<span class="gwa-menu-name">${gwaEsc(r.name)}</span>${isSel ? CHECK_SVG : ""}`;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      gwaCloseMenu();
      gwaState.selectedModel = modelObj.name;
      gwaState.selectedReasoning = r.name;
      try {
        localStorage.setItem(MODEL_KEY, gwaState.selectedModel);
        localStorage.setItem(REASON_KEY, gwaState.selectedReasoning);
      } catch {}
      gwaUpdateToolbarLabels();
      gwaApi("POST", "/model", { name: modelObj.name })
        .then(() => gwaApi("POST", "/reasoning", { name: r.name }))
        .catch(() => {});
    });
    sub.appendChild(btn);
  }

  document.body.appendChild(sub);
  const rr = rowEl.getBoundingClientRect();
  const sr = sub.getBoundingClientRect();
  const rightSpace = window.innerWidth - menuRect.right - 12;
  const left = rightSpace >= sr.width ? menuRect.right + 6 : Math.max(8, menuRect.left - sr.width - 6);
  const top = Math.max(8, Math.min(window.innerHeight - sr.height - 8, rr.top - 8));
  sub.style.left = `${left}px`;
  sub.style.top = `${top}px`;
}

async function gwaOpenModelMenu(anchor) {
  if (document.getElementById(MENU_ID)) {
    gwaCloseMenu();
    return;
  }
  if (!gwaState.models.length || !gwaState.reasoningOptions.length) await gwaRefreshModels();
  const list = gwaState.models.length
    ? gwaState.models
    : [{ id: "auto", name: gwaState.selectedModel || gwaT("autoLabel"), desc: gwaT("fallbackHint"), checked: true }];

  const menu = document.createElement("div");
  menu.id = MENU_ID;
  menu.className = "gwa-menu";

  const hdr = document.createElement("div");
  hdr.className = "gwa-menu-header";
  hdr.innerHTML = `<span>${gwaEsc(gwaT("modelHeader"))}</span>`;
  const refBtn = document.createElement("button");
  refBtn.type = "button";
  refBtn.className = "gwa-menu-refresh";
  refBtn.title = gwaT("refreshModels");
  refBtn.innerHTML = REFRESH_SVG;
  refBtn.addEventListener("click", async (e) => {
    e.stopPropagation();
    await gwaRefreshModels();
    gwaCloseMenu();
    gwaOpenModelMenu(anchor);
  });
  hdr.appendChild(refBtn);
  menu.appendChild(hdr);

  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();

  for (const m of list) {
    const isSel = gwaState.selectedModel
      ? m.name.toLowerCase() === gwaState.selectedModel.toLowerCase()
      : Boolean(m.checked);
    const showEffort = gwaState.reasoningOptions.length > 0 && !gwaIsAutoModel(m);
    const item = document.createElement("button");
    item.type = "button";
    item.className = "gwa-menu-item" + (isSel ? " gwa-selected" : "");
    item.title = m.desc || "";
    const eff = showEffort && gwaState.selectedReasoning
      ? `<span class="gwa-menu-effort">${gwaEsc(gwaState.selectedReasoning)}</span>`
      : "";
    const tail = showEffort ? ARROW_RIGHT_SVG : (isSel ? CHECK_SVG : "");
    item.innerHTML = `<span class="gwa-menu-row-left">${GEMINI_SVG}<span class="gwa-menu-name"><span>${gwaEsc(m.name)}</span>${eff}</span></span>${tail}`;
    item.addEventListener("mouseenter", () => {
      gwaCancelSubmenuClose();
      if (showEffort) gwaOpenEffortSubmenu(item, m, menu.getBoundingClientRect());
      else gwaCloseSubmenu();
    });
    item.addEventListener("mouseleave", gwaScheduleSubmenuClose);
    item.addEventListener("click", () => {
      gwaCloseMenu();
      gwaState.selectedModel = m.name;
      try { localStorage.setItem(MODEL_KEY, gwaState.selectedModel); } catch {}
      gwaUpdateToolbarLabels();
      gwaApi("POST", "/model", { name: m.name }).catch(() => {});
    });
    menu.appendChild(item);
  }

  const mr = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - mr.width - 8, r.left))}px`;
  menu.style.top = `${Math.max(8, r.top - mr.height - 6)}px`;
}
