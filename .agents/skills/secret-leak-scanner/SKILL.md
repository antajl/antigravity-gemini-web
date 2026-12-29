---
name: secret-leak-scanner
description: Checks GeminiWebAddon files and git diffs for accidental leaks of cookies, browser profiles, tokens, .env files, or local chat history before committing.
---

# Secret Leak Scanner (`GeminiWebAddon`)

Protects the GeminiWebAddon repository from committing Chrome cookies, personal chat history, or credentials.

## High-Risk Targets
| Target | Pattern | Expected Location |
| :--- | :--- | :--- |
| Chrome profile & cookies | `data/chrome-profile/`, `Cookies`, `Login Data` | Ignored by `.gitignore` |
| Chat history & uploads | `data/history.json`, `data/uploads/`, `data/media/` | Ignored by `.gitignore` |
| Environment & keys | `.env*`, `*.pem`, `*.key`, `*.ppk` | Outside repository |
| Hardcoded tokens | `ghp_`, `api_key`, `bearer`, `AIza` | Never in source files |

## Pre-Commit Check (PowerShell 5.1)
```powershell
git status --short | Select-String -Pattern "(data/|\.env|\.pem|\.key|\.ppk|Cookies|history\.json)"
git diff --cached | Select-String -Pattern "(?i)(ghp_|api[_-]?key|secret|bearer|private.key|AIza)"
```
If any match appears, exclude via `.gitignore` and unstage immediately (`git reset HEAD <file>`).
