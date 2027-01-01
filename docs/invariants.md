# Verified DOM Invariants & Runtime Contracts

Last verified: 2026-12-29 against Google Antigravity desktop (Electron) and `gemini.google.com` (`lang="ru"`).

## 1. Antigravity Renderer DOM

| Element | Selector | Notes |
| :--- | :--- | :--- |
| Composer box | `.surface-composer` | Gets `.gwa-composer-active` and `.gwa-drag-over` |
| Input field | `.surface-composer [contenteditable="true"], .surface-composer textarea` | Placeholder `<p>` contains `Ask anything, @ to mention, / for actions` |
| Add Context (`+`) | `[data-testid="add-context-button"]` | Hidden when Gemini Web mode is ON; replaced by `.gwa-attach-btn` |
| Native model picker | `[data-testid="model-selector-trigger"]` | Hidden when ON; `.gwa-agy-badge` prepended when OFF |
| Native model icon | `[data-testid="model-selector-icon"]` | Always hidden via CSS (`display: none !important`) |
| Native model label | `[data-testid="model-selector-trigger-label"]` | Source of `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` (`10.2857px`, `400`, `28px`) |
| Permissions trigger | `[data-testid="permissions-selector-trigger"]` | Dimmed and `pointer-events: none` in Gemini Web mode |
| Conversation viewport | `[data-testid="autoscroll-viewport"]` | Scroll container for messages |
| Native turn list | `div.relative.flex.flex-col.gap-y-3` | Direct children are native turns; `.gwa-turn` nodes interleave here |
| Native turn headings | `h5` (`You said`), `h6` (`Agent said`) | Skip nodes inside `.gwa-turn` when extracting context |
| Latest turn spacer | `div.flex.items-start` with `min-height: calc(75cqh - 50px)` | Apply `.gwa-trim-minh` when immediately followed by `.gwa-turn` |
| Project header names | `[data-testid="project-header-name"], [data-testid="project-header-label"]` | Matched against `document.title` to resolve active project name |
| Native user bubble | `.agy-user-bubble` | `bg-card`, `color: rgb(248, 248, 242)`, `fontSize: 12px`, `padding: 8px 12px`, `borderRadius: 20px` |

## 2. Gemini Web DOM (`gemini.google.com`)

| Element | Selector | Notes |
| :--- | :--- | :--- |
| Input textbox | `[contenteditable="true"][role="textbox"]`, `rich-textarea .ql-editor[contenteditable="true"]` | Focus before `Ctrl+A`, `Backspace`, `Input.insertText` |
| Send button | `gem-icon-button.send-button button`, `button[aria-label*="Отправить" i]`, `button[data-test-id="send-button"]` | Synthetic `.click()` fails in hidden window; always use trusted CDP mouse events |
| Stop button | `button[aria-label*="Остановить" i]`, `button[aria-label*="Стоп" i]`, `button[aria-label*="Stop" i]` | Required for Russian UI detection |
| Mode menu trigger | `button[data-test-id="bard-mode-menu-button"]` | Opens model list (`Авто`, `Helium`, `Neon`, `Carbon`) |
| Reasoning submenu trigger | Menu item matching `/уровень рассуждений|reasoning|thinking level/i` | Hover to open submenu (`Низкий`, `Средний`, `Высокий`); absent in `Авто` mode |
| File input (docs/all) | `input.hidden-file-input[accept*=".txt"]` | Set via CDP `DOM.setFileInputFiles` |
| File input (media) | `input.hidden-file-input[accept*="image/*"]` | Set via CDP `DOM.setFileInputFiles` |
| Attachment chip | `gem-attachment`, `uploader-file-preview` | Loading state: `.gem-attachment-content.loading` |
| Clear attachment button | `gem-icon-button.gem-attachment-close-button button`, `button[aria-label^="close " i]` | Clear stale chips before uploading/sending |
| Chat actions button | `button[aria-label*="меню действий с чатом" i]` | Top bar button to open chat actions menu |
| Rename menu item | `[data-test-id="rename-button"]` | Opens rename dialog |
| Rename dialog input | `[role="dialog"] input[type="text"], mat-dialog-container input[type="text"]` | `aria-label="Изменить название чата"` |
| Rename confirm button | `[role="dialog"] button` matching `/^(изменить|переименовать|сохранить|rename|save)$/i` | Disabled until value changes |
| Response content | `message-content .markdown`, `message-content`, `.model-response-text` | Strip leading `Ответ Gemini` / `Gemini said` |
| Generated image | `model-response img` (`complete && naturalWidth >= 150 && naturalHeight >= 150`) | `fetch(blob:...)` blocked by CSP; extract via offscreen `<canvas>` `toDataURL('image/jpeg', 0.92)` |

## 3. Session Learnings & Guardrails

- Hidden Chrome `fetch(blob:...)` fails under CSP -> always extract generated images via offscreen `<canvas>` `drawImage` + `toDataURL('image/jpeg', 0.92)` (`bridge/gemini-dom.mjs`).
- Gemini Web `<gem-icon-button class="send-button">` ignores synthetic `.click()` in an unfocused hidden window -> send trusted CDP `Input.dispatchMouseEvent` with `Emulation.setFocusEmulationEnabled` (`bridge/gemini.mjs`).
- Latest native Antigravity turn has `min-height: calc(75cqh - 50px)` -> toggle `.gwa-trim-minh` on any native turn immediately followed by `.gwa-turn` (`ui/thread.js`, `ui/styles.css`).
- Native model selector's immediate parent is `display: block` -> walk up to the nearest `display: flex; flex-direction: row` ancestor before inserting toolbar controls (`ui/toolbar.js`).
- Immediate parent of `[data-testid="voice-start-button"]` is a solid white `<span>` pill -> never mount addon buttons inside it.
- File uploads over CDP -> call `DOM.setFileInputFiles` directly on `input.hidden-file-input[accept*="image/*"]` / `[accept*=".txt"]`, clear stale chips first, and poll until `.gem-attachment-content.loading` disappears (`bridge/gemini-actions.mjs`).
- Chat auto-rename -> use `Input.insertText` inside `[role="dialog"] input[type="text"]` so Angular enables the confirm button (`bridge/gemini-actions.mjs`).
- Test isolation -> respect `GWA_DATA_DIR` env override so unit tests never touch real user `data/` (`bridge/config.mjs`, `scripts/test.mjs`).
- Antigravity `document.documentElement.lang` is `"en"` even on Russian Windows -> detect system UI language from `navigator.languages[0] || navigator.language` (`ui/i18n.js`).
- Antigravity leaves `--popover` unset -> drive surfaces from `--gwa-*` tokens (`:root[data-gwa-theme="dark|light"]`) synced via `body` theme classes and background luminance fallback, paired with Gemini Web accents (`#a8c7fa` dark / `#0b57d0` light) (`ui/styles.css`, `ui/toolbar.js`).
- Observing `attributes: ["class", "style"]` with `subtree: true` on `document.body` while mutating classes/styles and placeholder `textContent` triggers an infinite `MutationObserver` freeze -> split theme observer (`subtree: false`, `class` only), use `childList`-only DOM observer with `requestAnimationFrame` coalescing + `gwaIsMutating` guard, and swap placeholder via pure CSS `.gwa-ph-swap::before` (`ui/boot.js`, `ui/toolbar.js`, `ui/styles.css`).
- Antigravity renders clickable file links as inline `<button>` elements inside `p/li/td/th` and timestamps as standalone `<span>` nodes -> unwrap inline `<button>` text to backticks before stripping UI action buttons, and remove timestamp spans before trimming trailing `(\d+[smhd]\s+ago|just now)` (`ui/context.js`).
- Reloaded/compacted Antigravity chats render only a sliding window of recent turns -> strip relative timestamps from anchor snippets, never fall back to `afterHostCount` when `afterHostSnippet` is present and misses, and place unmatched older turns at the top below leading `H1-H6` headings (`ui/context.js`, `ui/thread.js`).
- Windows zeroes `Process.MainWindowHandle` after `ShowWindow(SW_HIDE)` -> enumerate top-level unowned `Chrome_WidgetWin_1` windows via Win32 `EnumWindows` by PID across `chrome.exe`, `brave.exe`, and `msedge.exe` (`bridge/win_ctl.ps1`).
- Antigravity's composer is a Lexical editor (`data-lexical-editor="true"`, `parseEditorState` stripped, `CLEAR_EDITOR_COMMAND` unhandled) -> clear via `SELECT_ALL_COMMAND` + `REMOVE_TEXT_COMMAND` on `inp.__lexicalEditor` (`ui/toolbar.js`).
- Reloading history while a turn is running wipes in-memory `pending` turns, and `POST /stop` alone leaves a hung NDJSON fetch open -> preserve `pending` turns in `gwaLoadHistory()`, update `.gwa-waiting` live, and cancel streams with `AbortController` (`ui/state.js`, `ui/thread.js`).
- Reading `clone.innerText` on a detached DOM clone strips block line breaks and glues paragraphs together, while Tailwind preflight hides list bullets -> serialize live Gemini Web DOM directly to Markdown (`bridge/gemini-dom.mjs`) and set `list-style: disc|decimal` on `.gwa-md ul|ol` (`ui/styles.css`).
- Stuck `stopBtn` / stale `<pending-response>` can hang text replies up to `timeoutMs`, while image generation (`Nano Banana 3`) holds unchanged progress text for 30-90s -> filter out dictation/voice buttons, ignore `<pending-response>` before `lastResp`, apply `stalledDone` (`25s` text / `45s` post-ready img), and never fire `stalledDone` while `isImgProgress` is active (`bridge/gemini-dom.mjs`, `bridge/gemini.mjs`).
- New empty Antigravity chats lack `[data-testid="autoscroll-viewport"]` and share no `/c/<uuid>` -> render them above `.surface-composer` in `#gwa-thread.gwa-newchat-thread` under ephemeral `draft:<projectId|name|global>`, never persist `default`/`draft:*` to `history.json`, clear on navigation, and auto-adopt into a fresh `/c/<uuid>` via `POST /history/adopt` (`bridge/store.mjs`, `bridge/server.mjs`, `ui/context.js`, `ui/thread.js`, `ui/styles.css`).
- Right-side quota pill mounts inside `.agy-composer-footer` immediately before its last child (`div.shrink-0` containing `Turbo`/voice/send) so it stays aligned on the right without overlapping native left controls (`ui/usage.js`, `ui/toolbar.js`).
- Replacing text inside Antigravity's Lexical composer uses `gwaClearInput` followed by `PASTE_COMMAND` (with `DataTransfer` `text/plain`) so multi-line prompts commit cleanly into Lexical state, falling back to `CONTROLLED_TEXT_INSERTION_COMMAND` and `document.execCommand("insertText")` (`ui/enhancer.js`).
- `agy.exe usage` prints the complete TSV quota table immediately but can stay alive until killed -> run it with `spawn` (`stdio: ["ignore", "pipe", "pipe"]`), debounce `250ms` after receiving valid rows, then `kill()` cleanly (`bridge/usage.mjs`).
- Compact right-side quota indicator uses two borderless `24x24` SVG rings (`r=11`, `stroke-dashoffset` draining from 100%, color interpolated green -> amber -> red) prefixed with inline `5ч` / `7д` (`5h` / `7d`) tags so each window is readable at a glance inside the `32px` footer (`ui/usage.js`, `ui/usage.css`).
- Standalone HTML docs (`docs/presentation.html`) should inline PNG screenshots as `data:image/png;base64,...` (isolated previewers drop relative sibling paths), captured via tight 2x CDP clips around the active controls rather than resizing `.surface-composer` (`docs/screenshots/`).
- Narrow composer footer uses `@container input-footer` (native `container-type: inline-size` on `.agy-composer-footer`) plus `overflow: hidden` on its first child to progressively collapse `ctx`/`chrome` (`<=780px`), `Enhancer`/`Undo` (`<=600px`), and `Gemini web`/ring tags (`<=460px`) without overlapping `.gwa-usage-pill` (`ui/responsive.css`).
- Quota burn history persists in `data/usage-history.json` (drops `> 0.05`, cycle/account reset whenever `resetAt` shifts by `> 120s`, max 200 points) to compute runway, fast-burn highlights, and burn-bar buckets (`10` x 30m for `5h`, `7` x 1d for `7d`, future slots dashed); popover lists weekly above 5h with weekday/time labels and exact range tooltips, while corner alerts (`<=25%` warn / `<=10%` crit, prioritizing `crit` over `warn`, styled with a full 1px tinted border rather than a thick left stripe) deduplicate per cycle in `localStorage` (`bridge/usage.mjs`, `ui/usage.js`, `ui/usage-popover.js`, `ui/responsive.css`).
- Reply cards include a `To Antigravity` / `В Antigravity` action next to `Copy` that turns off Gemini Web mode, inserts the reply into the Lexical composer via `gwaSetInputText`, and flashes the composer border (`ui/thread.js`).
- `bridge/cleanup.mjs` prunes only regular non-dotfiles in `data/media/` and `data/uploads/` (5s after boot + every 6h + `POST /cleanup`) by age and total byte cap oldest-first, never touching `chrome-profile/` or JSON state files.
- Native Antigravity replies (`Agent said` headings outside `.gwa-turn, #gwa-thread`) receive a single quiet `.gwa-check-row` (`Check in Gemini` / `Проверить в Gemini`) when extracted text is `>= 24` chars; clicking sends a review prompt to Gemini Web anchored directly beneath that native reply (`ui/second-opinion.js`).
- `enhancePrompt` defaults to the fast `Helium` + `Низкий`/`Low` pair via `pickFastEnhancerSettings` (overridable via `GWA_ENHANCER_MODEL` / `GWA_ENHANCER_REASONING`) rather than inheriting a slower chat model, and `ui/boot.js` clears Enhancer Undo on `Enter` / send-button click in both Antigravity and Gemini Web modes (`bridge/enhancer.mjs`, `bridge/server.mjs`, `ui/enhancer.js`, `ui/boot.js`).
- `displayUser` separates the concise label shown in `.gwa-user-bubble` (and `context-hook.mjs`) from the full prompt stored in `turn.user` for `Retry`, and DOM text extractors strip `style, script, noscript` nodes so inline CSS rules never leak into prompts (`ui/second-opinion.js`, `ui/context.js`, `ui/thread.js`, `bridge/server.mjs`, `context-hook.mjs`).
- `runway` stays out of the quota popover row text (kept in the row hover `title`) so it does not visually merge with the reset countdown (`ui/usage-popover.js`).
- Quota popover omits the top `"Antigravity Quotas"` title row and bottom footer, places `updated HH:MM:SS` left of the refresh button on the first pool header row, hides the `active` badge when `groups.length <= 1`, removes the `fast pace` badge, adds a top divider between weekly and short-window rows, and highlights fast-burn `%` red only after `>= 15%` of the window has elapsed (`ui/usage-popover.js`, `ui/usage.js`, `ui/responsive.css`).

## 4. Multi-Host Architecture & Devin Desktop

- Shared UI modules delegate host-specific DOM, editor commands, quota window metadata, and forward button labels through `GWA_HOST` (`ui/hosts/antigravity.js`, `ui/hosts/devin.js`); `inject.mjs` compiles one bundle per host (`buildBundle("antigravity" | "devin")`) and watches both `%APPDATA%\Antigravity\DevToolsActivePort` and `%APPDATA%\devin\DevToolsActivePort`.
- Devin Desktop uses a **Slate** editor (`div[role="textbox"][data-slate-editor]`, no Lexical/ProseMirror), footer `div.flex.min-w-0.grow.items-center.justify-between`, `button[aria-label="Send"]`, `2` `input[type="file"]` elements, and `.monaco-workbench.vs-dark` / `.vs` theme classes; `devin.js` prefixes project keys (`devin:<slug>`) and draft IDs (`draft:devin:<slug>`) to prevent collisions with Antigravity.
- Devin quota (`GET /usage?provider=devin`) reads `%APPDATA%\devin\User\globalStorage\state.vscdb` strictly read-only via built-in `node:sqlite` (`DatabaseSync`, zero npm deps), handles `windsurfAuthStatus === null` cleanly (`Devin: not signed in`), extracts unique `org-<32 hex>` IDs from `userStatusProtoBinaryBase64`, queries `https://app.devin.ai/api/<org>/billing/quota/usage` via built-in `fetch`, maps `daily_percentage` (8 x 3h slots) and `weekly_percentage` (7 x 1d slots) to remaining `%`, and persists history separately in `data/usage-history-devin.json`; `apiKey` is never logged or saved (`bridge/usage-devin.mjs`, `bridge/server.mjs`).
- Live Devin message-feed selectors (`findAgentReplyContainers`, `extractRecentContext`) remain stubs pending verification inside a signed-in Devin Agent chat thread (Devin was signed out during initial probe).
