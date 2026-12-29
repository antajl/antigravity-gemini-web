---
name: cdp-ui-verify
description: Low-token CDP verification ladder for GeminiWebAddon inside Antigravity and hidden Chrome. Use after UI, CSS, layout, or bridge edits before declaring completion.
---

# CDP UI Verification Protocol

Verify with numbers and DOM probes first — never ask the user for screenshots when CDP can prove the state directly. Use Windows PowerShell 5.1 syntax (`;`, not `&&`).

## Tier 0 — Static Quality Gate & Unit Tests
```powershell
node scripts/check.mjs
node --test scripts/test.mjs
```
All files must stay `< 300` lines with zero syntax errors, zero emojis, and zero legacy references.

## Tier 1 — Live Daemon & Bridge Health
```powershell
node inject.mjs --status
Invoke-RestMethod -Uri 'http://127.0.0.1:18788/health' -TimeoutSec 3
Invoke-RestMethod -Uri 'http://127.0.0.1:18788/status' -TimeoutSec 5
```
Verify both `bridge/server.mjs` and `inject.mjs --watch` are running with `MainWindowHandle = 0`.

## Tier 2 — Numeric DOM & Style Audit
Attach via WebSocket to the Antigravity page listed at `http://127.0.0.1:<DevToolsActivePort>/json/list` and verify:
- Controls count: `.gwa-model-btn` === 1, `.gwa-right-group` === 1, `.gwa-attach-btn` === 1.
- Toggle ON: `[data-testid="model-selector-trigger"]` and `[data-testid="add-context-button"]` have `display: "none"`, `.surface-composer` has `.gwa-composer-active`, placeholder reflects Gemini Web mode.
- Toggle OFF: native controls and original placeholder are cleanly restored.
- Interleaving: every `.gwa-turn` sits directly inside `div.relative.flex.flex-col.gap-y-3` and previous native turn has `.gwa-trim-minh` when needed.

## Tier 3 — End-to-End Bridge Smoke
- `GET /models` returns live models and reasoning levels.
- `POST /chat/stream` emits NDJSON `status`, `delta`, and `done` events.
- `POST /upload` returns a validated `fileName` inside `data/uploads/` and `GET /upload/:file` serves it.
- Clean up any temporary test turns/files/projects after verification.
