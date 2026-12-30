<div align="center">

# antigravity-gemini-web

**Use Gemini Web directly inside Google Antigravity — without touching `app.asar` or installing npm packages.**

[![Release](https://img.shields.io/github/v/release/antajl/antigravity-gemini-web?style=flat-square)](https://github.com/antajl/antigravity-gemini-web/releases/latest)
[![Platform](https://img.shields.io/badge/platform-Windows-0078D6?style=flat-square)](README.md#requirements)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?style=flat-square)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-blue?style=flat-square)](package.json)
[![License](https://img.shields.io/github/license/antajl/antigravity-gemini-web?style=flat-square)](LICENSE)

**English** · [Русский](README.ru.md)

[Quick Start](#quick-start) · [Features](#features) · [How It Works](#how-it-works) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting) · [Uninstall](#uninstall)

</div>

---

A standalone, zero-dependency addon that adds a native-styled **Gemini web** mode to Google Antigravity's chat composer. It drives your own signed-in `gemini.google.com` session inside a hidden Chrome window over local CDP (`127.0.0.1`), streams answers inline between Antigravity messages, attaches files and screenshots, and extracts generated images right into the thread.

> **Disclaimer:** This is an unofficial community tool, not affiliated with or endorsed by Google. It automates your local browser session via Chrome DevTools Protocol strictly on `127.0.0.1`. No telemetry, no external servers, no changes to `app.asar`.

## Screenshots

<p align="center">
  <img src="docs/screenshots/en/composer-gemini.png" alt="Composer in Gemini Web mode with Enhancer, Context, and Browser controls" width="680" />
</p>

<p align="center">
  <img src="docs/screenshots/en/quota-popover.png" alt="5h and 7d quota popover with weekly-first order, burn bars, and weekday/time labels" width="360" />
</p>

<p align="center">
  <img src="docs/screenshots/en/alert-warn.png" alt="Low quota warning corner alert" width="320" />
  &nbsp;
  <img src="docs/screenshots/en/alert-crit.png" alt="Critical quota corner alert" width="320" />
</p>

## Why This Exists

- **Zero dependencies & tiny footprint:** Pure Node.js standard library (`http`, `fs`, `path`, built-in `WebSocket` and `fetch`). Every source file stays under 300 lines.
- **No `app.asar` patching:** Attaches to Antigravity strictly through `--remote-debugging-port=0`, so app updates never wipe the addon.
- **No terminal windows:** Runs completely hidden via `wscript.exe` (`start-silent.vbs` / `launch-app.vbs`).
- **Native feel:** Reuses Antigravity's typography, dark surfaces, side-by-side reasoning submenu, and exact message spacing.

## Requirements

| Requirement | Details |
| :--- | :--- |
| **OS** | Windows 10 / 11 (`win_ctl.ps1`, `.vbs` launchers) |
| **Node.js** | **22.0.0 or newer** (for global `WebSocket` and `fetch`) |
| **Host App** | Google Antigravity desktop app (`%LOCALAPPDATA%\Programs\antigravity\Antigravity.exe`) |
| **Browser** | Google Chrome (or Edge / Brave; override with `GWA_CHROME_PATH`) |
| **UI Language** | Automatically follows system language (**English** and **Russian**); `gemini.google.com` selectors support both RU and EN |

## Quick Start

### 1. Download or clone

Download the zip from [Releases](https://github.com/antajl/antigravity-gemini-web/releases/latest) and extract it to any folder you like (for example, `C:\Tools\antigravity-gemini-web`), or clone with Git. Do not move the folder after running `install.ps1` (otherwise re-run it).

```powershell
git clone https://github.com/antajl/antigravity-gemini-web.git
cd antigravity-gemini-web
```

### 2. Run the installer

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

`install.ps1` verifies Node.js 22+, creates the **`Antigravity (Gemini Web)`** Desktop shortcut, adds silent autostart (`GeminiWebAddon.lnk` in Startup), registers the `PreInvocation` context hook in `%USERPROFILE%\.gemini\config\hooks.json` (keeping any existing hooks), and starts the hidden bridge and UI watcher.

Optional flags:

- `-SkipStartup` — do not add to Windows Startup.
- `-SkipHook` — skip bidirectional context hook registration.
- `-SkipStart` — do not start background processes right away.

### 3. Sign in once

1. Close Antigravity if it was started without CDP, then launch **`Antigravity (Gemini Web)`** from the Desktop.
2. Click **`Gemini web`** in the composer toolbar.
3. Click **`Open in browser`** (or press **`Alt+G`**), sign in to Google on `https://gemini.google.com` once in the dedicated Chrome profile (`data/chrome-profile/`), and press **`Alt+G`** again to hide Chrome.

## Features

| Feature | Status | Details |
| :--- | :---: | :--- |
| **Inline interleaved chat** | Stable | Renders `.gwa-turn` blocks directly inside Antigravity's message list anchored to their exact chronological position |
| **Project-bound chats** | Stable | Maps each Antigravity project to its own `gemini.google.com/app/...` URL in `data/projects.json` and auto-renames the chat to the project name |
| **Models & reasoning effort** | Stable | Reads live models (`Auto`, `Helium`, `Neon`, `Carbon`) and side-by-side reasoning levels (`Low`, `Medium`, `High`) from `gemini.google.com` |
| **NDJSON streaming** | Stable | Live status (`preparing`, `uploading`, `thinking`, `streaming`, `renaming`), elapsed-second timer, and incremental Markdown rendering |
| **Files & screenshots** | Stable | Attach via `+`, `Ctrl+V` clipboard paste, or drag-and-drop (`POST /upload` + `DOM.setFileInputFiles`) |
| **Generated images** | Stable | Extracts images via offscreen `<canvas>` (bypasses `blob:` CSP), saves to `data/media/`, and displays inline with lightbox zoom |
| **Prompt Enhancer** | Stable | One-click `Enhancer` button rewrites your draft prompt using recent context and project name in a dedicated `special:enhancer` Gemini Web thread (`POST /enhance`), replacing Lexical input natively via `PASTE_COMMAND` |
| **5h / 7d Quota Rings** | Stable | Native borderless circular SVG quota rings (`5h` / `7d`) on the right side of the composer footer powered by `agy.exe usage` (`GET /usage`, 30s cache) with a detailed popover showing weekly-first bars, burn-rate slots with empty future squares, runway, pace ticks, and full-border corner alerts (`<=25%` warn / `<=10%` crit) |
| **Check in Gemini** | Stable | Quiet `Check in Gemini` button under each native Antigravity reply sends it to Gemini Web for an independent bug/risk review anchored right below that reply (`ui/second-opinion.js`) |
| **To Antigravity** | Stable | One-click button on Gemini Web replies inserts the text into the Antigravity composer and switches back from Gemini Web mode |
| **Bidirectional context** | Stable | Sends recent Antigravity turns to Gemini Web (`Context` toggle) and syncs Gemini Web turns back via `context-hook.mjs` |
| **Turn actions** | Stable | `Stop` while generating, plus `Copy`, `Retry` (in-place retry), and `Delete` |
| **Composer mode guard** | Stable | Hides native model selector and `+` button, highlights the composer border, and swaps the placeholder when Gemini Web mode is on |
| **Adaptive theme** | Stable | Automatically follows Antigravity dark/light theme using Gemini Web palette tokens (`#a8c7fa` dark / `#0b57d0` light) and host CSS variables |
| **Auto language (EN/RU)** | Stable | Detects system locale via `navigator.languages` and switches every label, tooltip, and status message |
| **Media auto-cleanup** | Stable | Automatically prunes files in `data/media/` and `data/uploads/` older than `GWA_MEDIA_MAX_AGE_DAYS` (14d) or above `GWA_MEDIA_MAX_MB` (200 MB) every 6h (`POST /cleanup`) |

## How It Works

```text
Antigravity Window (--remote-debugging-port=0)
  ^                                   |
  | inject.mjs --watch (CDP)          | HTTP / NDJSON (127.0.0.1:18788)
  |                                   v
ui/* (compiled IIFE)         bridge/server.mjs
                                      |
                                      | CDP (127.0.0.1:19333)
                                      v
                        Hidden Chrome (data/chrome-profile)
                             https://gemini.google.com
```

Everything binds strictly to `127.0.0.1`. Uploaded files and generated images are served only through validated basenames inside `data/uploads/` and `data/media/`.

## Project Structure

```text
bridge/       Local HTTP API, CDP transport, DOM expressions, Chrome session manager
ui/           Modular composer UI (state, markdown, context, attachments, menu, thread, toolbar, boot)
ui/icons/     Local brand SVG icons (no external requests at runtime)
scripts/      Quality gate (check.mjs) and offline unit tests (test.mjs)
docs/         Verified DOM invariants and interactive mini HTML presentation (presentation.html)
.agents/      Project-local agent skills (cdp-ui-verify, secret-leak-scanner, gemini-dom-maintenance)
inject.mjs    Compiles ui/* and injects into Antigravity over CDP
context-hook.mjs  PreInvocation hook syncing Gemini Web turns back into Antigravity
install.ps1   One-command Windows installer
uninstall.ps1 Clean removal script (keeps data/ unless -PurgeData is passed)
```

## Configuration

| Environment Variable | Default | Purpose |
| :--- | :--- | :--- |
| `GWA_PORT` | `18788` | Local bridge HTTP port |
| `GWA_CHROME_PORT` | `19333` | Hidden Chrome CDP port |
| `GWA_CHROME_PATH` | auto-detect | Custom path to Chrome, Edge, or Brave executable |
| `GWA_DATA_DIR` | `./data` | Custom directory for profile, history, uploads, and media |
| `GWA_MEDIA_MAX_AGE_DAYS` | `14` | Auto-cleanup max file age in days for `data/media/` and `data/uploads/` |
| `GWA_MEDIA_MAX_MB` | `200` | Auto-cleanup combined size cap (MB), oldest files pruned first |

### Useful Commands

```powershell
node inject.mjs --status         # Check bridge health and Antigravity CDP attachment
node inject.mjs --force          # Re-inject UI bundle into open Antigravity window
node inject.mjs --remove         # Temporarily remove UI and restore native controls
node scripts/check.mjs           # Syntax, < 300-line budget, zero-emoji, and leak checks
node --test scripts/test.mjs     # Run offline unit tests
```

## Troubleshooting

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `Gemini web` button does not appear | Antigravity was launched without `--remote-debugging-port=0` | Close Antigravity and start via **`Antigravity (Gemini Web)`** on Desktop |
| "Sign in to Google" message | First run or expired session in the dedicated Chrome profile | Press **`Alt+G`**, sign in at `gemini.google.com`, press **`Alt+G`** to hide |
| Empty model list | Hidden Chrome is still loading on cold start | Click the refresh icon in the model menu after a few seconds |
| Edits to `bridge/*` or `ui/*` do not apply | Daemons cache ESM modules and compiled UI bundle at startup | Restart both node processes via `start-silent.vbs` and run `node inject.mjs --force` |
| CAPTCHA or verification prompt | Google challenged the browser session | Press **`Alt+G`** and complete verification manually in the Chrome window |

## Uninstall

```powershell
powershell -ExecutionPolicy Bypass -File .\uninstall.ps1
```

Pass `-PurgeData` to also delete `data/` (Chrome profile, chat history, uploads, and saved images).

## License

Released under the [MIT License](LICENSE).
