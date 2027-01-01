# AGENTS.md — GeminiWebAddon Entry Point & Invariant Router

> Standalone Gemini Web bridge and composer addon for Google Antigravity and Devin Desktop. Zero external npm dependencies. Zero edits to `app.asar`.

## SSOT Module Map

| Layer | Path | Responsibility |
| :--- | :--- | :--- |
| **Root** | `package.json`, `.gitignore`, `README.md`, `README.ru.md`, `LICENSE` | Metadata, exclusions, bilingual docs, MIT license |
| **Root** | `install.ps1`, `uninstall.ps1` | One-command Windows installer and clean uninstaller |
| **Root** | `inject.mjs` | Bundles `ui/*` + `ui/hosts/<host>.js` + SVG icons and injects via Antigravity & Devin CDP |
| **Root** | `context-hook.mjs` | `PreInvocation` hook injecting recent Gemini Web turns into Antigravity |
| **Root** | `launch-app.vbs`, `launch-devin.vbs`, `start-silent.vbs`, `start.bat` | Windowless Windows launchers (`bridge/server.mjs` + `inject.mjs --watch` + host apps) |
| **Bridge** | `bridge/config.mjs` | Paths, `GWA_DATA_DIR` override, ports (`18788` / `19333`), Chrome discovery |
| **Bridge** | `bridge/store.mjs` | Atomic persistence for `history.json`, `state.json`, and `projects.json` |
| **Bridge** | `bridge/cdp.mjs` | Pure-Node WebSocket CDP client, real clicks, keys, `DOM.setFileInputFiles` |
| **Bridge** | `bridge/gemini-dom.mjs` | Verified JS DOM expressions for `gemini.google.com` (RU + EN) |
| **Bridge** | `bridge/gemini-actions.mjs` | Models, reasoning, uploads, project thread switching, chat auto-rename |
| **Bridge** | `bridge/gemini.mjs` | `GeminiSession` orchestration, streaming poll loop, `<canvas>` image capture |
| **Bridge** | `bridge/enhancer.mjs` | Prompt Enhancer instruction builder, reply cleaner, dedicated `special:enhancer` thread |
| **Bridge** | `bridge/usage.mjs` | `agy usage` TSV parser, cached quota fetcher, shared history/runway/bucket helpers |
| **Bridge** | `bridge/usage-devin.mjs` | Read-only `node:sqlite` Devin `state.vscdb` reader + `app.devin.ai` daily/weekly quota fetcher |
| **Bridge** | `bridge/cleanup.mjs` | Auto-cleanup pruning for `data/media/` and `data/uploads/` (age + total MB cap) |
| **Bridge** | `bridge/server.mjs` | Local HTTP API on `127.0.0.1:18788` (NDJSON `/chat/stream`, `/enhance`, `/usage`, `/cleanup`, `/upload`, `/media/`) |
| **Bridge** | `bridge/win_ctl.ps1` | Win32 Show/Hide/Find helper for hidden Chrome window |
| **UI** | `ui/styles.css`, `ui/usage.css`, `ui/responsive.css` | Theme-adaptive CSS tokens, composer guard, Enhancer/usage styles, corner alert & container queries |
| **UI** | `ui/hosts/antigravity.js`, `ui/hosts/devin.js` | Host adapters (`GWA_HOST`): composer selectors, Lexical/Slate editing, quota window labels, context |
| **UI** | `ui/i18n.js` | Automatic RU/EN localization from system language (`navigator.languages`) |
| **UI** | `ui/state.js` | Constants, inline SVG icons, shared state, `gwaApi`, `gwaStreamChat`, project info |
| **UI** | `ui/markdown.js` | Safe Markdown renderer (XSS-escaped) and image lightbox |
| **UI** | `ui/context.js` | Host conversation ID, native turn anchors, recent context extraction |
| **UI** | `ui/attachments.js` | File picker, `Ctrl+V` paste, drag-and-drop staging via `POST /upload` |
| **UI** | `ui/menu.js` | Model selector popover and side-by-side reasoning submenu with hover-bridge |
| **UI** | `ui/thread.js` | Interleaved `.gwa-turn` cards, live timer, streaming updates, retry/delete |
| **UI** | `ui/enhancer.js` | Enhancer button action, 15s Undo restore, Lexical `PASTE_COMMAND` replacement, toast feedback |
| **UI** | `ui/usage.js`, `ui/usage-popover.js` | Native right-side 5h/7d quota rings, detail popover with runway/pace, corner low-quota alerts |
| **UI** | `ui/second-opinion.js` | Quiet `Check in Gemini` button on native Antigravity replies for independent review |
| **UI** | `ui/toolbar.js` | Toolbar mounting, native control swap, placeholder guard, clean teardown |
| **UI** | `ui/boot.js` | Key/click/observer wiring and startup sequence |
| **Scripts** | `scripts/check.mjs`, `scripts/test.mjs`, `scripts/test-devin.mjs` | Syntax, `< 300` lines, zero-emoji, zero-legacy-ref gate and unit tests (Agy + Devin) |
| **Docs** | `docs/invariants.md` | Verified Antigravity and `gemini.google.com` DOM selectors and contracts |

## Core Invariants

1. **File budget (`< 300` lines):** Every `.mjs`, `.js`, `.css`, and `.ps1` file in `bridge/`, `ui/`, `scripts/`, and root MUST stay strictly under 300 lines.
2. **ZERO emojis in code, UI, logs, and commits:** Use crisp inline Lucide-style SVGs (`stroke-width="1.75"`) or local assets in `ui/icons/`.
3. **Stdlib-only Node.js:** Zero `npm install`, zero runtime third-party packages. Use built-in `http`, `fs`, `path`, `crypto`, `WebSocket`, and `fetch`.
4. **Localhost-only trust boundary:** Bind strictly to `127.0.0.1` (`18788` bridge, `19333` Chrome CDP). Never accept raw filesystem paths from HTTP clients — serve and resolve files strictly inside `UPLOADS_DIR` / `MEDIA_DIR` with `path.basename` + regex validation.
5. **Never touch `app.asar` or `data/chrome-profile`:** The addon attaches solely via CDP (`DevToolsActivePort`). User session data lives in `data/` and is excluded by `.gitignore`.
6. **Dual-daemon reload rule:** Node caches ESM modules and `inject.mjs --watch` caches the compiled UI bundle at startup. After ANY edit to `bridge/*` or `ui/*`, restart both hidden processes via `start-silent.vbs` and run `node inject.mjs --force`.
7. **Zero legacy coupling:** Keep GeminiWebAddon fully standalone with zero references to deprecated third-party theme engines or tunnels.

## Verification Commands (PowerShell 5.1: use `;`, not `&&`)

```powershell
node scripts/check.mjs           # Syntax, < 300 lines, zero-emoji, zero-legacy-ref gate
node --test scripts/test.mjs scripts/test-devin.mjs  # Unit tests (core, Agy + Devin usage, bundles)
node inject.mjs --status         # Live bridge health + Antigravity CDP status
node inject.mjs --force          # Re-inject compiled UI bundle into open window
node inject.mjs --remove         # Cleanly tear down UI and restore native controls
```

## Local Skills (`.agents/skills/`)

| Skill | When to use | Path |
| :--- | :--- | :--- |
| `cdp-ui-verify` | After any `ui/*` or layout edit before reporting done | `.agents/skills/cdp-ui-verify/SKILL.md` |
| `secret-leak-scanner` | Before committing or sharing diffs | `.agents/skills/secret-leak-scanner/SKILL.md` |
| `gemini-dom-maintenance` | When `gemini.google.com` or Antigravity updates break selectors | `.agents/skills/gemini-dom-maintenance/SKILL.md` |
