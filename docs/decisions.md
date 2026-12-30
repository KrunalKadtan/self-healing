# Decisions, Known Problems & Unfinished Items

## Key Decisions (and Rejected Alternatives)

1. **Antigravity CLI (`agy`) vs. Custom LLM API**
   - **Chosen:** Headless `agy -p` with `--output-format json` and `--add-dir` for screenshot access.
   - **Rejected:** Calling a raw LLM HTTP API directly from `server/`.
   - **Why:** Keeps API keys/secrets out of the repository and reuses `agy`'s built-in multimodal image reading and file-editing tools.

2. **`--mode accept-edits --sandbox` without `--dangerously-skip-permissions`**
   - **Chosen:** Auto-approve file edits only, forbid shell commands in the prompt, and let `server/services/verifier.js` run `npm run build` and `node --test`.
   - **Rejected:** Adding `--dangerously-skip-permissions`.
   - **Why:** Least-privilege defense against prompt injection in untrusted bug notes—even if `agy` is tricked, it cannot execute arbitrary shell commands.

3. **`html2canvas` vs. `navigator.mediaDevices.getDisplayMedia()`**
   - **Chosen:** `html2canvas` capturing `document.body` right before opening `BugReportModal`.
   - **Rejected:** Browser screen-sharing (`getDisplayMedia`).
   - **Why:** `getDisplayMedia` prompts the user for tab/window permission on every report; `html2canvas` provides instant 1-click capture of the page DOM.

4. **Backend FIFO Queue (`server/data/`) vs. `localStorage`-only Queue**
   - **Chosen:** File-backed reports + `queue.json` in `server/data/`, with a single-worker loop.
   - **Rejected:** Holding pending reports only in React state or `localStorage`.
   - **Why:** Ensures back-to-back reports are processed one at a time in order and survive browser reloads.

5. **`git revert --no-edit` (with `--abort` on conflict) vs. `git reset --hard`**
   - **Chosen:** `git revert --no-edit <commitHash>` for Undo, plus `git revert --abort` if a newer commit conflicts.
   - **Rejected:** `git reset --hard HEAD~1`.
   - **Why:** Preserves full Git history (including all agent commits) as required, and avoids leaving `REVERT_HEAD` stuck on conflicts.

6. **Protected Files + `client/src/` Scoping + Pre-existing Dirty File Snapshot**
   - **Chosen:** Reject any *new* agent edit outside `client/src/` or to protected files (`package.json`, `BugReportModal.jsx`, `ReportStatusBar.jsx`, `screenshot.js`, `budget.test.js`), short-circuit `queueWorker.js` on `status !== 'fixed'`, and ignore pre-existing dirty files outside `client/` (like `docs/ai-log.md`).
   - **Rejected:** Letting `agy` edit anywhere in the repo, edit unit tests, or reset the whole repo root (`git clean -fd .`).
   - **Why:** Prevents the agent from breaking the bug reporter, server, or unit tests, and prevents `git clean` from wiping `server/` or `docs/`.

7. **Two-Column Sticky Layout & Idle-Stop Polling**
   - **Chosen:** Sticky right-hand `ReportStatusBar` with internal scroll (`overflow-y: auto`) and polling that stops automatically once no report is `waiting`/`working`/`verifying`.
   - **Rejected:** Full-width bottom log list with a permanent `2s` interval.
   - **Why:** Keeps `html2canvas` screenshots compact/readable as the log grows and avoids unnecessary idle requests.

8. **Env-Driven Provider Adapter (`dotenv`) & Quota Guardrails**
   - **Chosen:** `AGENT_PROVIDER` (`agy` / `claude` / `custom`), `AGENT_MODEL`, and `AGENT_TIMEOUT_SECONDS` loaded via `dotenv`, paired with rate/queue/daily caps (`5` per 30 min, max queue `5`, `12` runs/day, `500k` tokens/day) and a bug-only prompt rule.
   - **Rejected:** Hardcoding `agy`, exact-duplicate note blocking, or keyword blacklists.
   - **Why:** Lets users swap CLIs/models via `.env` without editing code, and bounds quota without false-positiving short or paraphrased genuine bug reports.

9. **No `node --watch` on `server/` + Startup `waiting` Recovery**
   - **Chosen:** Run `node index.js` without `--watch` and re-enqueue any orphaned `status: "waiting"` reports missing from `queue.json` in `initStore()`.
   - **Rejected:** `node --watch index.js`.
   - **Why:** `node --watch` restarted the server whenever `server/data/` was written, aborting active jobs; startup recovery prevents crashes from stranding queued reports.

---

## Known Problems

- **90s timeout on deep-thinking CSS runs:** Complex or ambiguous styling reports can spend `15k+` thinking tokens and hit the `90s` `--print-timeout` (returning `Not Fixed` with the partial timeout error).
- **`html2canvas` form control rendering:** `html2canvas` occasionally renders `<input>` and `<select>` text slightly clipped vertically in screenshots compared to the live browser DOM, which can distract visual diagnosis.
- **`localStorage` state predating a fix:** Expenses saved in `localStorage` before a data-shape fix (e.g., an item saved with `quantity: 1` before `handleAddExpense` was fixed) keep their old stored values until reset or re-added.
- **Account-level quota instead of hard dollar cap:** Because `agy` uses the authenticated Antigravity account quota rather than a per-request API key, spending is bounded by `--print-timeout 90s`, single-run-per-report (no auto-retries), and `--sandbox` rather than a CLI dollar flag.

---

## Unfinished / Future Improvements

- **Git branch & pull-request workflow:** Instead of committing verified fixes directly to `main`, create a branch and pull request per fix with the bug note and agent explanation as an audit log, showing a **Pending Review** status until a developer merges it to production.
- **Automated browser E2E verification:** Currently `verifier.js` checks path/security rules, `npm run build`, and `budget.test.js` unit tests; adding a headless Playwright check after UI fixes would catch CSS and DOM layout regressions automatically.
- **Live streaming progress:** Switched from `--output-format stream-json` to `--output-format json` for simplicity; adding `stream-json` or SSE would show step-by-step tool activity during `Working`.
- **Undo conflict UI resolution:** When `git revert` hits a merge conflict against a newer manual commit, the backend aborts cleanly and shows an error; a future version could offer a manual diff preview.
