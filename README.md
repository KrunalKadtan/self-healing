# Self-Healing Expense & Budget Calculator

A single-page React Expense & Budget Calculator with a built-in self-healing loop. Users can capture an annotated screenshot of a UI or calculation bug, send it to an Express backend queue, watch live status (`Waiting → Working → Verifying → Fixed / Not Fixed`), and automatically reload the fixed page—with Git commit history and one-click Undo.

## Architecture

- **`client/`** — React 18 + Vite 5 SPA (2-column layout):
  - Left column: Expense & Budget Calculator (`src/App.jsx`, `src/App.css`, `src/utils/budget.js`) with `localStorage` persistence.
  - Bug Reporter (`src/utils/screenshot.js`, `src/components/BugReportModal.jsx`) using `html2canvas` + an HTML5 drawing canvas.
  - Right column: Sticky Self-Healing Agent Log (`src/components/ReportStatusBar.jsx`) with internal scroll, idle-stop polling (polls `GET /api/reports` every 2s only while a report is `waiting`/`working`/`verifying`), deferred reload while the modal is open, and **Undo Last Fix**.
- **`server/`** — Node + Express backend (`dotenv` loads root `.env` on startup):
  - File-backed persistent FIFO queue & report store (`server/data/reports/`, `server/data/screenshots/`, `server/data/queue.json`, `server/data/usage.json`, `server/data/logs/`), with startup recovery for orphaned `waiting` reports.
  - Env-configurable headless agent runner (`server/services/agentRunner.js`) supporting `agy`, `claude`, and `custom` CLIs.
  - Rate-limit & quota guardrails (`server/routes/reports.js`): max `5` reports per 30 minutes, max queue depth `5`, max `12` runs/day, and max `500,000` tokens/day.
  - Verification gate (`server/services/verifier.js`): enforces `client/src/` path scoping, protected-file blocks (including `budget.test.js` and reporter UI), diff size budget, unsafe-pattern scan, `npm run build`, and `node --test`.
  - Git integration (`server/services/gitService.js`): commits each verified fix and uses `git revert --no-edit` (with `--abort` on conflict) for Undo.

## Prerequisites

- **Node.js** 18+ (tested with `node --test` built-in test runner)
- **Git** initialized in the repo root (already configured)
- **Antigravity CLI (`agy`)** installed and authenticated locally (`agy --help` / `agy` login)

## How to Run Locally

1. Install dependencies (if not already installed):
   ```bash
   npm --prefix client install
   npm --prefix server install
   ```
2. Start the backend server (Terminal 1):
   ```bash
   npm run dev:server
   ```
   Listens on `http://localhost:3001`.
3. Start the frontend dev server (Terminal 2):
   ```bash
   npm run dev:client
   ```
   Open `http://localhost:5173` (Vite proxies `/api/*` to `http://localhost:3001`).
4. Run client unit tests and production build:
   ```bash
   node --test client/src/utils/budget.test.js
   npm run build:client
   ```

## Agent, Model, Timing & Cost

- **Agent:** Google Antigravity CLI (`agy`) invoked headlessly from Node (`agy -p ... --mode accept-edits --no-server --sandbox --disable-slash-commands --print-timeout 90s --output-format json --add-dir ...`).
- **Custom Provider / Overrides (Optional):** Copy [`.env.example`](.env.example) to `.env` (gitignored; loaded by `dotenv` on server startup) to override `AGENT_PROVIDER` (`agy`, `claude`, or `custom`), `AGENT_MODEL`, `AGENT_TIMEOUT_SECONDS`, `AGENT_CUSTOM_CMD`/`AGENT_CUSTOM_ARGS`, or rate/daily quota caps without editing code.
- **Model:** Gemini 4 Hydrogen (Medium) via the authenticated Antigravity account.
- **Time per fix:** Observed runs took **~12–26 seconds** for typical visual and logic fixes (capped at a **90s** CLI timeout / **105s** Node process timeout).
- **Cost & Token Usage:** `agy` runs against your authenticated Antigravity plan quota rather than a per-call API key, so there is **\$0 direct API billing** per fix. Observed token usage from `server/data/logs/` ranged from **~27k to ~64k total tokens** per run (including screenshot + source context + thinking tokens).

## Related Docs

- [Decisions, Known Problems & Unfinished Items](docs/decisions.md)
- [AI Log](docs/ai-log.md)
- [Demo Video Prompts & Narration Script](docs/video-prompts.md)
- [Full Conversation Export (Sanitized)](docs/chat-export.md)
- [Demo Video](https://drive.google.com/file/d/1HhzORi364DTE5a37ozbdUOFG3yJzs741/view?usp=sharing)