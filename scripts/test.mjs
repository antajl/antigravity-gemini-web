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
const { parseAgyUsage, updateUsageHistory, computeRunway, computeBurnBuckets } = await import("../bridge/usage.mjs");
const { pruneDirectories } = await import("../bridge/cleanup.mjs");
const { buildEnhancerPrompt, cleanEnhancedReply, pickFastEnhancerSettings } = await import("../bridge/enhancer.mjs");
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

test("draft conversation IDs are excluded from persisted history and adopted cleanly", () => {
  assert.equal(store.isDraftConvId("default"), true);
  assert.equal(store.isDraftConvId("draft:proj-1"), true);
  assert.equal(store.isDraftConvId("4ac49ad1-9e47-4691-bcdc-1a9de277c587"), false);

  store.saveHistory({
    default: [{ id: 1, user: "stale", reply: "r" }],
    "draft:abc": [{ id: 2, user: "tmp", reply: "r" }],
    "conv-real-1": [{ id: 3, user: "ok", reply: "r" }],
  });
  const loaded = store.loadHistory();
  assert.equal("default" in loaded, false);
  assert.equal("draft:abc" in loaded, false);
  assert.equal(loaded["conv-real-1"].length, 1);

  const adopted = store.adoptDraftTurns("conv-new-1", [
    { id: 10, user: "draft-q", reply: "draft-a", pending: false, afterHostCount: 0, afterHostSnippet: "" },
    { id: 11, user: "still-running", reply: "", pending: true },
  ]);
  assert.equal(adopted.length, 1);
  assert.equal(adopted[0].id, 10);
  assert.equal(store.loadHistory()["conv-new-1"].length, 1);
});

test("parseAgyUsage parses pools, clamps percentages, and handles empty reset", () => {
  const sample = [
    "Gemini Models\tWeekly Limit Remaining\t56%\t2027-01-02T21:53:09Z",
    "Gemini Models\tFive Hour Limit Remaining\t86%\t2026-12-29T22:36:32Z",
    "Claude and GPT models\tWeekly Limit Remaining\t120%\t2027-01-02T18:40:20Z",
    "Claude and GPT models\tFive Hour Limit Remaining\t100%\t",
    "malformed line",
  ].join("\n");
  const groups = parseAgyUsage(sample);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].family, "gemini");
  assert.equal(groups[0].fiveHour.pct, 86);
  assert.equal(groups[0].weekly.pct, 56);
  assert.equal(groups[1].family, "claude");
  assert.equal(groups[1].weekly.pct, 100);
  assert.equal(groups[1].fiveHour.pct, 100);
  assert.equal(groups[1].fiveHour.resetAt, "");
});

test("enhancer prompt builder and reply cleaner handle fences and preambles", () => {
  const prompt = buildEnhancerPrompt({
    text: "сделай кнопку синей",
    context: "[Пользователь]: Посмотри на тулбар",
    projectName: "GeminiWebAddon",
  });
  assert.match(prompt, /\[Project\]: GeminiWebAddon/);
  assert.match(prompt, /\[Recent context\]:/);
  assert.match(prompt, /\[User draft\]:\s*сделай кнопку синей/);

  assert.equal(
    cleanEnhancedReply("```markdown\nУлучшенный промпт: Измени цвет кнопки.\nВторая строка.\n```"),
    "Измени цвет кнопки.\nВторая строка."
  );
  assert.equal(cleanEnhancedReply('"Improved prompt: Refactor ui/toolbar.js"'), "Improved prompt: Refactor ui/toolbar.js");
  assert.equal(cleanEnhancedReply("Improved prompt: Refactor ui/toolbar.js"), "Refactor ui/toolbar.js");
  const fast = pickFastEnhancerSettings({ cachedModels: [{ name: "Helium" }, { name: "Carbon" }], cachedReasoning: [{ name: "Низкий" }, { name: "Высокий" }] });
  assert.deepEqual(fast, { model: "Helium", reasoning: "Низкий" });
});

test("i18n includes enhancer and usage keys in RU and EN", () => {
  const i18nCode = fs.readFileSync(path.join(ROOT, "ui", "i18n.js"), "utf8");
  const ruCtx = vm.createContext({ navigator: { languages: ["ru-RU"], language: "ru-RU" }, document: { documentElement: { lang: "en" } } });
  vm.runInContext(i18nCode, ruCtx);
  assert.equal(ruCtx.gwaT("enhanceBtn"), "Enhancer");
  assert.equal(ruCtx.gwaT("usage5h"), "5ч");
  assert.equal(ruCtx.gwaT("usageWk"), "Нед");

  const enCtx = vm.createContext({ navigator: { languages: ["en-US"], language: "en-US" }, document: { documentElement: { lang: "en" } } });
  vm.runInContext(i18nCode, enCtx);
  assert.equal(enCtx.gwaT("usage5h"), "5h");
  assert.equal(enCtx.gwaT("usageWk"), "Wk");
  assert.equal(enCtx.gwaT("undoBtn"), "Undo");
  assert.equal(enCtx.gwaT("usageAlertTitle"), "Low quota");
});

test("pruneDirectories removes expired and over-cap files oldest-first", () => {
  const dir = fs.mkdtempSync(path.join(tmpDataDir, "clean-"));
  const now = Date.now();
  const makeFile = (name, size, ageMs) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, Buffer.alloc(size, 65));
    const t = new Date(now - ageMs);
    fs.utimesSync(p, t, t);
    return p;
  };
  const old = makeFile("old.jpg", 100, 20 * 86400000);
  const older = makeFile("older.jpg", 60, 2 * 86400000);
  const newer = makeFile("newer.jpg", 60, 1 * 86400000);
  const dot = makeFile(".keep", 10, 30 * 86400000);

  const res = pruneDirectories([dir], { maxAgeMs: 14 * 86400000, maxBytes: 100, now });
  assert.equal(fs.existsSync(old), false);
  assert.equal(fs.existsSync(older), false);
  assert.equal(fs.existsSync(newer), true);
  assert.equal(fs.existsSync(dot), true);
  assert.equal(res.removed, 2);
  assert.equal(res.freedBytes, 160);
});

test("updateUsageHistory and computeRunway track drops and reset on new cycle", () => {
  const t0 = 1_700_000_000_000;
  const g1 = [{ name: "Gemini Models", fiveHour: { pct: 80, resetAt: "r1" }, weekly: null }];
  let st = updateUsageHistory({}, g1, t0);
  assert.equal(st.changed, true);

  // Tiny noise <= 0.05 ignored
  st = updateUsageHistory(st.history, [{ name: "Gemini Models", fiveHour: { pct: 79.98, resetAt: "r1" }, weekly: null }], t0 + 600000);
  assert.equal(st.changed, false);

  // Real drop after 1 hour: 80 -> 60 (20%/h => runway 3h)
  st = updateUsageHistory(st.history, [{ name: "Gemini Models", fiveHour: { pct: 60, resetAt: "r1" }, weekly: null }], t0 + 3600000);
  assert.equal(st.changed, true);
  const rw = computeRunway(st.history["Gemini Models:fiveHour"], 60);
  assert.equal(rw.hours, 3);
  assert.equal(rw.ratePerHour, 20);

  // New reset cycle clears history even if pct jumps up
  st = updateUsageHistory(st.history, [{ name: "Gemini Models", fiveHour: { pct: 100, resetAt: "2027-01-01T00:00:00Z" }, weekly: null }], t0 + 7200000);
  assert.equal(st.changed, true);
  assert.equal(st.history["Gemini Models:fiveHour"].length, 1);
  assert.equal(computeRunway(st.history["Gemini Models:fiveHour"], 100), null);

  // Account switch with shifted resetAt clears history even if pct is lower
  st = updateUsageHistory(st.history, [{ name: "Gemini Models", fiveHour: { pct: 40, resetAt: "2027-01-02T05:00:00Z" }, weekly: null }], t0 + 9000000);
  assert.equal(st.changed, true);
  assert.equal(st.history["Gemini Models:fiveHour"].length, 1);
  assert.equal(st.history["Gemini Models:fiveHour"][0].pct, 40);
});

test("computeBurnBuckets splits active window into elapsed bars and future empty slots", () => {
  const dayMs = 86400000;
  const start = 1_700_000_000_000;
  const resetIso = new Date(start + 7 * dayMs).toISOString();
  const now = start + 3.5 * dayMs; // inside day 4 (index 3); days 5..7 (indices 4..6) are future
  const entries = [
    { ts: start + 0.2 * dayMs, pct: 100, resetAt: resetIso },
    { ts: start + 0.8 * dayMs, pct: 88, resetAt: resetIso }, // -12% on day 1 (idx 0)
    { ts: start + 2.5 * dayMs, pct: 70, resetAt: resetIso }, // -18% on day 3 (idx 2)
  ];
  const slots = computeBurnBuckets(entries, resetIso, 7 * dayMs, 7, now);
  assert.equal(slots.length, 7);
  assert.equal(slots[0].spent, 12);
  assert.equal(slots[0].isFuture, false);
  assert.equal(slots[2].spent, 18);
  assert.equal(slots[3].isFuture, false);
  assert.equal(slots[4].isFuture, true);
  assert.equal(slots[6].isFuture, true);
});

test("second-opinion prompt builder wraps reply text cleanly", () => {
  const code = fs.readFileSync(path.join(ROOT, "ui", "second-opinion.js"), "utf8");
  const ctx = vm.createContext({ gwaT: (k) => (k === "checkPromptPrefix" ? "Review this:" : k) });
  vm.runInContext(code, ctx);
  assert.equal(ctx.gwaBuildSecondOpinionPrompt("   "), "");
  assert.equal(ctx.gwaBuildSecondOpinionPrompt("Plan step 1"), "Review this:\n\n---\nPlan step 1");
});

test("UI bundle compiles cleanly without syntax errors", () => {
  const bundle = buildBundle("antigravity");
  assert.ok(bundle.length > 5000);
  assert.doesNotThrow(() => new vm.Script(bundle, { filename: "gwa-bundle-antigravity.js" }));
});
