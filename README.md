# GeminiWebAddon v2

Standalone Gemini Web bridge and native-styled composer addon for Google Antigravity.

## Features

- Project-bound Gemini Web chats (`projects.json`) with automatic chat renaming to the active Antigravity project name.
- Model and reasoning level (`Низкий` / `Средний` / `Высокий`) switching synced on startup and applied before sending.
- Live NDJSON streaming (`POST /chat/stream`) with per-second status timer and incremental Markdown rendering.
- File and image attachments via `+`, `Ctrl+V` clipboard paste, or drag-and-drop (`POST /upload` + `DOM.setFileInputFiles`).
- Native Antigravity-styled interleaved `.gwa-turn` messages with `Копировать`, `Повторить`, `Удалить`, and `Стоп`.
- Generated image extraction via `<canvas>` (bypasses `blob:` CSP restrictions) served from `GET /media/:file`.
- Composer mode guard (blue subtle ring and Russian placeholder when Gemini Web mode is active).
- Bidirectional context sync (`ui/context.js` for Antigravity -> Gemini Web, `context-hook.mjs` for Gemini Web -> Antigravity).

## Quick Commands

```powershell
node scripts/check.mjs
node --test scripts/test.mjs
node inject.mjs --status
node inject.mjs --force
node inject.mjs --remove
```

Launch Antigravity with the addon silently using `launch-app.vbs` (or `start.bat`). Press `Alt+G` or click `Открыть в браузере` to show/hide the background Chrome window.
