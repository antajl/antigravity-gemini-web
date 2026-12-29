import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "gwa-test-"));
process.env.GWA_DATA_DIR = tmpDataDir;

const store = await import("../bridge/store.mjs");
const { buildBundle } = await import("../inject.mjs");

test.after(() => {
  try { fs.rmSync(tmpDataDir, { recursive: true, force: true }); } catch {}
});

test("markdown renders headings, code, tables, and escapes XSS", () => {
  const mdCode = fs.readFileSync(path.join(ROOT, "ui", "markdown.js"), "utf8");
  const ctx = vm.createContext({ LIGHTBOX_ID: "gwa-lightbox", gwaT: (k) => k });
  vm.runInContext(mdCode, ctx);

  const html = ctx.gwaRenderMarkdown(
    "# Заголовок\n\n**жирный** и *курсив* и `code`\n\n<script>alert(1)</script>\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n```js\nconst x = 1;\n```"
  );
  assert.match(html, /<h1>Заголовок<\/h1>/);
  assert.match(html, /<strong>жирный<\/strong>/);
  assert.match(html, /<em>курсив<\/em>/);
  assert.match(html, /<code>code<\/code>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /<table><thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead>/);
  assert.match(html, /class="gwa-copy-code"/);
});

test("store upsertTurn preserves index and anchor on retry, deleteTurn removes cleanly", () => {
  const convId = "conv-123";
  store.upsertTurn(convId, { id: 100, user: "one", reply: "r1", afterHostCount: 1, afterHostSnippet: "anchor-1" });
  store.upsertTurn(convId, { id: 200, user: "two", reply: "r2", afterHostCount: 2, afterHostSnippet: "anchor-2" });

  const replaced = store.upsertTurn(
    convId,
    { id: 999, user: "one", reply: "r1-retry", afterHostCount: 99, afterHostSnippet: "wrong" },
    100
  );
  assert.equal(replaced.id, 100);
  assert.equal(replaced.afterHostCount, 1);
  assert.equal(replaced.afterHostSnippet, "anchor-1");

  const list = store.loadHistory()[convId];
  assert.equal(list.length, 2);
  assert.equal(list[0].reply, "r1-retry");
  assert.equal(list[1].id, 200);

  assert.deepEqual(store.deleteTurn(convId, 100), { removed: true });
  assert.deepEqual(store.deleteTurn(convId, 100), { removed: false });
  assert.equal(store.loadHistory()[convId].length, 1);
});

test("store project chat registry binds projectId, name, and fallback convId", () => {
  assert.equal(store.makeProjectKey({ projectId: "abc", projectName: "Demo", convId: "c1" }), "proj:abc");
  assert.equal(store.makeProjectKey({ projectId: "", projectName: "My Project", convId: "c1" }), "name:my project");
  assert.equal(store.makeProjectKey({ projectId: "", projectName: "", convId: "c1" }), "conv:c1");

  const key = store.makeProjectKey({ projectId: "p-1" });
  store.setProjectChat(key, { projectName: "Personal", geminiUrl: "https://gemini.google.com/app/xyz123" });
  assert.equal(store.getProjectChat(key).geminiUrl, "https://gemini.google.com/app/xyz123");
  store.setProjectChat(key, { renamedTo: "Personal" });
  assert.equal(store.getProjectChat(key).renamedTo, "Personal");
  assert.equal(store.getProjectChat(key).geminiUrl, "https://gemini.google.com/app/xyz123");
  store.clearProjectChat(key);
  assert.equal(store.getProjectChat(key), null);
});

test("i18n selects Russian or English from navigator.languages", () => {
  const i18nCode = fs.readFileSync(path.join(ROOT, "ui", "i18n.js"), "utf8");
  const ruCtx = vm.createContext({ navigator: { languages: ["ru-RU", "en-US"], language: "ru-RU" }, document: { documentElement: { lang: "en" } } });
  vm.runInContext(i18nCode, ruCtx);
  assert.equal(ruCtx.gwaT("contextBtn"), "Контекст");
  assert.equal(ruCtx.gwaT("browserBtn"), "Открыть в браузере");

  const enCtx = vm.createContext({ navigator: { languages: ["en-US"], language: "en-US" }, document: { documentElement: { lang: "en" } } });
  vm.runInContext(i18nCode, enCtx);
  assert.equal(enCtx.gwaT("contextBtn"), "Context");
  assert.equal(enCtx.gwaT("browserBtn"), "Open in browser");
});

test("anchor matching strips relative timestamps and never falls back to wrong newer index", () => {
  const ctxCode = fs.readFileSync(path.join(ROOT, "ui", "context.js"), "utf8");
  const ctx = vm.createContext({ THREAD_ID: "gwa-thread", location: { pathname: "/c/test" }, document: {} });
  vm.runInContext(ctxCode, ctx);

  const kids = [
    { tagName: "H1", innerText: "Conversation Log" },
    { tagName: "DIV", innerText: "Agent said old reply 12m ago" },
    { tagName: "DIV", innerText: "You said newer message 2m ago" },
  ];

  // Relative timestamp drift (4m ago -> 12m ago) still matches the real anchor
  const matched = ctx.gwaMatchAnchor(
    { afterHostCount: 2, afterHostSnippet: "Agent said old reply 4m ago" },
    kids
  );
  assert.equal(matched, kids[1]);

  // Truncated/reloaded window: snippet not found MUST return null (top), NOT kids[2]
  const missed = ctx.gwaMatchAnchor(
    { afterHostCount: 3, afterHostSnippet: "You said scrolled out earlier message 4m ago" },
    kids
  );
  assert.equal(missed, null);
  assert.equal(ctx.gwaFindTopInsertionRef({}, kids), kids[1]);
});

test("UI bundle compiles cleanly without syntax errors", () => {
  const bundle = buildBundle();
  assert.ok(bundle.length > 5000);
  assert.doesNotThrow(() => new vm.Script(bundle, { filename: "gwa-bundle.js" }));
});
