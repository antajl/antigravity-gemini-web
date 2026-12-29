function gwaEnsureFileInput() {
  let inp = document.getElementById(FILE_INPUT_ID);
  if (inp) return inp;
  inp = document.createElement("input");
  inp.id = FILE_INPUT_ID;
  inp.type = "file";
  inp.multiple = true;
  inp.style.display = "none";
  inp.addEventListener("change", () => {
    if (inp.files && inp.files.length) gwaStageFiles(inp.files);
    inp.value = "";
  });
  document.body.appendChild(inp);
  return inp;
}

function gwaOpenFilePicker() {
  gwaEnsureFileInput().click();
}

function gwaReadFileBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || "");
      const comma = s.indexOf(",");
      resolve(comma >= 0 ? s.slice(comma + 1) : s);
    };
    r.onerror = () => reject(new Error(`${gwaT("fileReadError")}: ${file.name}`));
    r.readAsDataURL(file);
  });
}

async function gwaStageFiles(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length) return;
  for (const file of files) {
    const tempId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const placeholder = { tempId, name: file.name || "file", mime: file.type || "application/octet-stream", isImage: /^image\//i.test(file.type || ""), uploading: true, previewUrl: "" };
    gwaState.stagedAttachments.push(placeholder);
    gwaRenderAttachmentStrip();
    try {
      const b64 = await gwaReadFileBase64(file);
      const data = await gwaApi("POST", "/upload", { name: placeholder.name, mime: placeholder.mime, b64 });
      const idx = gwaState.stagedAttachments.indexOf(placeholder);
      if (idx >= 0) gwaState.stagedAttachments[idx] = { ...data.attachment, uploading: false };
    } catch (err) {
      const idx = gwaState.stagedAttachments.indexOf(placeholder);
      if (idx >= 0) gwaState.stagedAttachments.splice(idx, 1);
      console.error("[gwa] upload failed:", err?.message || err);
    }
    gwaRenderAttachmentStrip();
  }
}

function gwaClearStagedAttachments() {
  gwaState.stagedAttachments = [];
  gwaRenderAttachmentStrip();
}

function gwaRenderAttachmentStrip() {
  const comp = document.querySelector(".surface-composer");
  if (!comp) return;
  const old = comp.querySelector(".gwa-attach-strip");
  if (!gwaState.active || !gwaState.stagedAttachments.length) {
    if (old) old.remove();
    return;
  }
  let strip = old;
  if (!strip) {
    strip = document.createElement("div");
    strip.className = "gwa-attach-strip";
    const inner = comp.firstElementChild || comp;
    inner.insertBefore(strip, inner.firstChild);
  }
  strip.innerHTML = "";
  for (let i = 0; i < gwaState.stagedAttachments.length; i += 1) {
    const att = gwaState.stagedAttachments[i];
    const chip = document.createElement("div");
    chip.className = "gwa-attach-chip";
    chip.title = att.name || "";

    if (att.isImage && att.previewUrl) {
      const thumb = document.createElement("img");
      thumb.className = "gwa-attach-thumb";
      thumb.src = att.previewUrl;
      thumb.alt = "";
      chip.appendChild(thumb);
    } else {
      const icon = document.createElement("span");
      icon.style.display = "inline-flex";
      icon.innerHTML = FILE_SVG;
      chip.appendChild(icon);
    }

    const name = document.createElement("span");
    name.className = "gwa-attach-name";
    name.textContent = att.uploading ? `${att.name}…` : att.name;
    chip.appendChild(name);

    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "gwa-chip-rm";
    rm.title = gwaT("removeAttachTitle");
    rm.innerHTML = CLOSE_SVG;
    rm.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const idx = gwaState.stagedAttachments.indexOf(att);
      if (idx >= 0) gwaState.stagedAttachments.splice(idx, 1);
      gwaRenderAttachmentStrip();
    });
    chip.appendChild(rm);
    strip.appendChild(chip);
  }
}

function gwaOnPaste(e) {
  if (!gwaState.active) return;
  const comp = document.querySelector(".surface-composer");
  if (!comp || !comp.contains(e.target)) return;
  const items = Array.from(e.clipboardData?.items || []);
  const files = [];
  for (const it of items) {
    if (it.kind === "file") {
      const f = it.getAsFile();
      if (f) {
        if (/^image\//i.test(f.type) && (!f.name || f.name === "image.png")) {
          const ext = (f.type.split("/")[1] || "png").replace("jpeg", "jpg");
          files.push(new File([f], `screenshot_${Date.now()}.${ext}`, { type: f.type }));
        } else {
          files.push(f);
        }
      }
    }
  }
  if (files.length) {
    e.preventDefault();
    e.stopPropagation();
    gwaStageFiles(files);
  }
}

function gwaOnDragOver(e) {
  if (!gwaState.active) return;
  const comp = document.querySelector(".surface-composer");
  if (!comp || !comp.contains(e.target)) return;
  if (!e.dataTransfer?.types?.includes("Files")) return;
  e.preventDefault();
  comp.classList.add("gwa-drag-over");
}

function gwaOnDragLeave(e) {
  const comp = document.querySelector(".surface-composer");
  if (comp && (!e.relatedTarget || !comp.contains(e.relatedTarget))) {
    comp.classList.remove("gwa-drag-over");
  }
}

function gwaOnDrop(e) {
  const comp = document.querySelector(".surface-composer");
  if (comp) comp.classList.remove("gwa-drag-over");
  if (!gwaState.active || !comp || !comp.contains(e.target)) return;
  const files = e.dataTransfer?.files;
  if (files && files.length) {
    e.preventDefault();
    e.stopPropagation();
    gwaStageFiles(files);
  }
}
