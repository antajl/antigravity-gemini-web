---
name: gemini-dom-maintenance
description: Procedure for inspecting and repairing broken DOM selectors when gemini.google.com or Antigravity updates change markup or Russian/English labels.
---

# Gemini & Antigravity DOM Maintenance

## When to Use
- Messages get stuck in input box (send selector or focus changed).
- Model or reasoning menu returns empty options.
- File upload chips never finish loading or rename dialog misses confirm button.
- Antigravity interleaving or composer replacement stops matching.

## Procedure
1. **Probe read-only over CDP** (`http://127.0.0.1:19333/json/list` for Gemini Web, `DevToolsActivePort` for Antigravity). Never log cookie values or account tokens.
2. **Confirm both RU and EN labels** for buttons, menus, and dialogs.
3. **Update only the SSOT selector file:**
   - Gemini Web selectors -> `bridge/gemini-dom.mjs`
   - Antigravity selectors -> `ui/context.js`, `ui/toolbar.js`, or `ui/thread.js`
4. **Update `docs/invariants.md`** with the newly verified selector and date.
5. **Run quality gates:** `node scripts/check.mjs` and `node --test scripts/test.mjs`.
6. **Reload BOTH hidden daemons:** Node caches ESM modules and `inject.mjs --watch` caches the compiled bundle. Stop old `GeminiWebAddon` node processes, delete `data/inject.pid`, launch `start-silent.vbs`, and run `node inject.mjs --force`.
