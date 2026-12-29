function gwaEsc(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function gwaInline(line) {
  const codes = [];
  let s = String(line || "").replace(/`([^`]+)`/g, (_, c) => {
    const i = codes.length;
    codes.push(`<code>${gwaEsc(c)}</code>`);
    return `\u0001C${i}\u0001`;
  });
  const links = [];
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, href) => {
    const i = links.length;
    links.push(`<a href="${gwaEsc(href)}" target="_blank" rel="noopener noreferrer" style="color:#8ab4f8;text-decoration:underline">${gwaEsc(label)}</a>`);
    return `\u0001L${i}\u0001`;
  });
  s = gwaEsc(s)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
  s = s.replace(/\u0001L(\d+)\u0001/g, (_, i) => links[Number(i)] || "");
  s = s.replace(/\u0001C(\d+)\u0001/g, (_, i) => codes[Number(i)] || "");
  return s;
}

function gwaRenderMarkdown(md) {
  const src = String(md || "").replace(/\r\n/g, "\n");
  const blocks = [];
  const prepared = src.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, _lang, code) => {
    const i = blocks.length;
    const clean = code.replace(/\n$/, "");
    blocks.push(
      `<div class="gwa-code-wrap"><button type="button" class="gwa-copy-code">Копировать</button><pre><code>${gwaEsc(clean)}</code></pre></div>`
    );
    return `\u0000B${i}\u0000`;
  });

  const lines = prepared.split("\n");
  const out = [];
  let listTag = null;
  const closeList = () => { if (listTag) { out.push(`</${listTag}>`); listTag = null; } };
  const isSep = (l) => /^\s*\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/.test(l || "");
  const splitRow = (l) => {
    let t = String(l || "").trim();
    if (t.startsWith("|")) t = t.slice(1);
    if (t.endsWith("|")) t = t.slice(0, -1);
    return t.split("|").map((c) => c.trim());
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const bm = line.match(/^\u0000B(\d+)\u0000$/);
    if (bm) { closeList(); out.push(blocks[Number(bm[1])]); continue; }
    if (line.includes("|") && i + 1 < lines.length && isSep(lines[i + 1])) {
      closeList();
      const heads = splitRow(line);
      out.push("<table><thead><tr>" + heads.map((h) => `<th>${gwaInline(h)}</th>`).join("") + "</tr></thead><tbody>");
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        out.push("<tr>" + splitRow(lines[i]).map((c) => `<td>${gwaInline(c)}</td>`).join("") + "</tr>");
        i += 1;
      }
      out.push("</tbody></table>");
      i -= 1;
      continue;
    }
    const hm = line.match(/^(#{1,4})\s+(.+)$/);
    if (hm) { closeList(); out.push(`<h${hm[1].length}>${gwaInline(hm[2])}</h${hm[1].length}>`); continue; }
    const ul = line.match(/^\s*[-*]\s+(.+)$/);
    if (ul) {
      if (listTag !== "ul") { closeList(); out.push("<ul>"); listTag = "ul"; }
      out.push(`<li>${gwaInline(ul[1])}</li>`);
      continue;
    }
    const ol = line.match(/^\s*\d+\.\s+(.+)$/);
    if (ol) {
      if (listTag !== "ol") { closeList(); out.push("<ol>"); listTag = "ol"; }
      out.push(`<li>${gwaInline(ol[1])}</li>`);
      continue;
    }
    if (!line.trim()) { closeList(); continue; }
    closeList();
    out.push(`<p>${gwaInline(line)}</p>`);
  }
  closeList();
  return out.join("");
}

function gwaOpenLightbox(src) {
  const old = document.getElementById(LIGHTBOX_ID);
  if (old) old.remove();
  const box = document.createElement("div");
  box.id = LIGHTBOX_ID;
  box.className = "gwa-lightbox";
  const img = document.createElement("img");
  img.src = src;
  box.appendChild(img);
  box.addEventListener("click", () => box.remove());
  document.body.appendChild(box);
}
