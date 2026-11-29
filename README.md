# Growth Command Center (RISA Growth APM assignment, Challenge A: Attendee Growth)

A working analytics dashboard, campaign and task manager, and an embedded AI analyst for a college festival's attendee-growth campaign. Everything on screen and everything the chatbot says is computed live from the loaded dataset plus saved edits. Nothing is hardcoded, so changing the data changes the answers.

## What is in the product

| Tab | Brief requirement | What it does |
|---|---|---|
| Overview | Measure performance | Funnel, targets vs actuals (with the target plan in force on the date), budget, show rate, cost per attendee, pace and projection, registration status, gate check-ins |
| Campaigns | Campaign KPIs | Per-campaign spend, conversions, show rate, cost per registration and attendee, opt-outs, scale/fix/stop signal, detail with weekly trend |
| Diagnose | Diagnose performance | Bottlenecks ranked by people lost versus the portfolio-average conversion, conversion matrix, trends, "what changed" period comparison |
| Decide | Support decisions | Scale / fix / stop signals with evidence and editable thresholds, budget re-allocation planner |
| Manage | Manage execution | Tasks (owner, deadline, priority, status), campaign editing, new campaigns, daily result logging, team workload, activity log |
| Data | Changed data | Browse, edit, add, delete any source record; upload a changed workbook; restore the original at any time |
| Copilot | AI analyst | Answers from live data through tools, shows which data it read, proposes tasks and campaign changes that are saved only after the user confirms, and says when the data cannot answer |

The app opens on **Event eve**, the day before the event, because that is when the tool is used to decide: the projection against the goal, which campaigns are struggling, and how much budget is still unspent. **See final results** switches to the last day of data. The **As of** date control at the top is a time machine: every number is computed as of the end of that day, and later outcomes are hidden (as the dataset's read-me requires). Before the event the app shows projections with labelled assumptions; after it, verified actuals.

## Metric definitions (all computed in `src/engine/metrics.js`)

- **Deduplication:** rows repeating a stable ID (`activity_id`, `history_id`, `event_id`, ...) count once. In the original data that removes 26 rows (2 daily marketing, 4 registration history, 20 check-ins).
- **Identified people:** distinct `external` people with `first_seen_at` on or before the date. Internal, staff and test identities are excluded everywhere.
- **Registrations:** distinct external people with a registration created on or before the date.
- **Status:** the latest registration-history version per registration on or before the date.
- **Verified attendee:** a distinct external person with at least one check-in that is both `admitted` and `verified`. Denied, pending and unverified records never count.
- **Show rate:** verified registered attendees / registrations currently confirmed.
- **Attribution:** the campaign recorded on the person's registration. Walk-ins are unattributed. This is single-source attribution; it does not prove incrementality.
- **Cost per attendee:** posted campaign spend (net of credits) / attributed verified attendees.
- **Signals:** a campaign's cost per attendee relative to the portfolio (scale at 0.8x or lower, fix at 1.2x or higher, stop at 2.0x or higher), plus show rate below 60% or opt-out rate above 8% means fix. All thresholds are editable in the Decide tab and are saved.

Checked against an independent pandas implementation (`scripts/reference.py`) on the original data and on a deliberately changed copy: 3,625 identified, 2,800 registered, 2,500 confirmed, 2,050 verified attendees (1,925 registered + 125 walk-ins), spend Rs 2,74,000.

## Nothing is hardcoded

- No campaign names, IDs, dates, targets or totals appear in the code; the only fixed things are the workbook's column names (its schema). `grep` the `src/` folder to check.
- Every card has a "How this is calculated" expander with its formula.
- **Upload new data (.xlsx)** in the top bar (also on the Data tab) replaces the dataset in the browser; every chart, signal and copilot answer recalculates. Sheet names may be the workbook's ("Daily Marketing") or the source names ("campaign_daily"). Extra columns are picked up automatically and become queryable by the copilot; the copilot's list of "what the data cannot answer" is derived from the columns actually present.
- Verified with three workbooks: the original, one with changed spend, registrations, check-ins, targets and a new campaign, and one with renamed sheets plus an added column.

## Assumptions (not in the data, always labelled in the UI)

- Pre-event projection: trailing 14-day pace continues to the event, current confirmed share holds, show rate 75%, zero walk-ins. All editable.
- Planner: attendees respond to spend as `baseline x (new spend / old spend)^0.7`. The elasticity and any venue capacity are user inputs, not observations.

## How the copilot stays grounded

The browser holds the data and exposes tools to the model (`src/engine/tools.js`): `get_overview`, `get_campaign_performance`, `get_time_series`, `query_data` (filter, group, aggregate any table), `describe_data` (fields, meanings, known gaps), `run_scenario`, `calculate` (exact arithmetic), `get_tasks`, and `propose_task`, `propose_task_update`, `propose_campaign_change`. The model must call tools for every number, so answers follow the current data, edits and uploaded files included. The `propose_*` tools only render a confirmation card; nothing is written until the user clicks Confirm. Each answer has a "Data used" expander showing the exact lookups. The server function (`api/chat.js`) is a thin proxy that keeps the API key secret.

## Copilot model and safety checks

The copilot runs on the smallest current Claude model (Haiku) with prompt caching. There are no usage quotas. `lib/limits.js` only rejects requests that would fail or misuse the endpoint: questions over 2,000 characters, conversations too long to send, more than 10 data lookups for one question, and tools that are not this app's. Answers are capped at 2,000 tokens.

## Run it

```bash
npm install
cp .env.example .env        # add GEMINI_API_KEY (free: https://aistudio.google.com/apikey)
npm run build && npm start  # http://localhost:3000
```

### Deploy on Vercel

1. Push this folder to a GitHub repository and import it at vercel.com/new (framework preset: Vite).
2. Add the environment variable `GEMINI_API_KEY` and deploy.
3. Optional, for edits shared across browsers: Vercel project > Storage > add "Upstash for Redis" and redeploy. Without it, edits and tasks persist in each visitor's browser.

## Persistence

Tasks, campaign edits, record edits, thresholds and the activity log are saved on every change: to the shared store when configured (Upstash Redis on Vercel, or a JSON file with `npm start`), and always to the browser as well. An uploaded workbook is kept in that browser's IndexedDB. The original dataset ships with the app and can be restored with one click.

## Tools used

React 18, Vite 6, Chart.js 4, SheetJS (xlsx parsing in the browser), Google Gemini API (free tier, function calling), Vercel (hosting and serverless function), optional Upstash Redis. Built with Claude Code. No template was used; the code in `src/`, `api/` and `lib/` was written for this assignment and verified with the scripts in `scripts/`.

## Testing done

- `scripts/reference.py` vs `scripts/check.mjs`: engine matches an independent pandas calculation on original and modified data.
- `scripts/tools-test.mjs`: every copilot tool, including a query for a field that does not exist (returns a "data cannot answer" error to the model).
- `scripts/e2e.mjs`, `scripts/e2e2.mjs`: browser tests of all tabs, chat to task with confirmation, persistence across reload, workbook upload, record edit, daily result logging, restore original.

## Metric tree and experiments

- **Metric tree (Overview).** The North Star (unique verified attendees) with the inputs that produce it: people identified, identified to registered, registered to confirmed, show rate and walk-ins, all read from the loaded data. A calculator gives the confirmed registrations needed for a target: (target − expected walk-ins) ÷ show rate, what one point of show rate is worth, and a warning when the implied peak day exceeds the venue capacity you enter (capacity is not in the data).
- **Experiments (Manage).** One card per test: hypothesis, primary metric, guardrail and limit, sample size per arm, scale and kill thresholds, decision date and status, saved with the rest of the state. The sample-size helper uses n per arm ≈ 16·p(1−p)/δ² (80% power, 5% significance). The copilot can compute the same and an ICE score through `experiment_math`.

## The copilot acts, shows and speaks

- **Executes a strategy.** Describe a plan in plain words and `propose_plan` turns it into one activation brief: campaigns to create or change, budgets, owned and dated tasks, threshold changes. One Confirm saves everything (`executePlan` in `src/store.jsx`); nothing is written before that. Briefs are kept on the Manage tab.
- **Drives the screen.** `show_in_app` moves an on-screen pointer to a tab, scrolls to the section and highlights the row it is talking about, and can change the as-of date (`src/guide.js`). After a confirmed change the pointer shows where it landed. Any click, key or scroll stops it.
- **Speaks.** With "Voice on" the copilot reads its answers and narrates what the pointer is doing, using the browser's built-in speech synthesis (no key, no cost; `src/voice.js`). Voice is off by default. "Take the guided tour" walks a new user through every tab with captions and voice.

## Security

- Response headers (`vercel.json`): a Content-Security-Policy that only allows this site's own scripts and data, plus `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a strict referrer policy and a locked-down permissions policy. Vercel adds HSTS.
- The model API key lives only in the server function and is never sent to the browser. No secrets are in the repository or its history.
- `/api/chat` refuses cross-site requests, malformed conversations, tools that are not this app's and any system prompt other than this app's, so the key cannot be used as a general chatbot. `/api/state` refuses cross-site writes and anything that is not the app's saved-state shape or is over 2 MB.
- Chatbot output is HTML-escaped before the small markdown renderer runs, so model or data text cannot inject markup.
- Uploaded workbooks are parsed in the visitor's own browser and never sent to the server; uploads are limited to .xlsx/.xls and 25 MB.
- Known and accepted: the `xlsx` package on npm has two published advisories (prototype pollution, ReDoS) that only matter when a user opens a hostile workbook in their own browser. The patched build is distributed outside npm. There is no login, so anyone with the link can use the copilot and, when shared storage is on, edit the shared state.

## Design

The interface borrows the visual language of risalabs.ai as a nod to the brief: black, white and one electric blue, square corners, hairline rules, Geist with Geist Mono uppercase labels. It is a student submission and not a RISA product; no RISA logo or assets are used. An earlier pass followed the unslop design guidance by Damir Sokolovsky (CC BY 4.0).

## Known limitations

- One event edition only, so no year-on-year view. No demographics, city, revenue or venue capacity in the data; the copilot says so rather than guessing.
- Single-source attribution; reach and impressions are anonymous counts and are never treated as people.
- The shared store uses last-write-wins with a version check; it is not built for many simultaneous editors.
- The free Gemini tier is rate limited; the server falls back across models and the chat shows a retry button.
- No login. Anyone with the link can edit, which suits a demo but not production.
