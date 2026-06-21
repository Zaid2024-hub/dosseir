# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Product vision

Dossier is a relationship compatibility tool. Core insight: most compatibility quizzes ask people what they *value* (abstract, easily faked/aspirational); this app asks scenario-based questions that reveal *actual behavior* instead.

Two modes:
- **Solo** — self-reflection: short self-discovery questions → honest behavioral observations → then describe who they're looking for → 20 calibrated scenarios → self-reflection report
- **Duo** — two people answer independently → red/green flag comparison report

Aesthetic: "case file" / dossier framing — navy, brass, serif. NOT a typical bright dating app.

## Decisions log

**2026-06-19 — Solo mode now starts with self-discovery before "describe who you're looking for"**
Previously, solo mode began immediately at the description step (same as duo). The self-discovery step (10 behavioral questions → Claude-generated profile observations) was added before it so the user has a moment of honest self-reflection before articulating what they're looking for. This keeps the solo flow grounded in actual behavior rather than aspirational self-description. The observations are shown to the user but are *not* passed forward into question generation — they're for reflection only.

**2026-06-19 — Duo mode kept unchanged**
Duo mode skips self-discovery entirely. The self-discovery step is solo-specific because in duo mode the point is comparison between two people, not self-reflection. Adding it to duo would lengthen the flow without adding signal to the compatibility report.

**2026-06-19 — Report prompt tone overhaul + `conversation_starter` field**
Both solo and duo report prompts were rewritten for tone: no character verdicts, flags framed as observations about the dynamic between two answers rather than judgments of either person. A new `conversation_starter` field was added to `red_flags` and `green_flags` (duo) and `watch_for` (solo) — one plain-language question the people can actually ask each other or themselves. Rendered in `report.js` via `.flag-starter` / `.flag-starter-label` CSS. Green flag label: "Build on it:"; red flag / watch_for label: "Ask:".

**Current known issues (as of 2026-06-19)**
- None identified this session. App appears fully functional end-to-end.

## Dev commands

```bash
# Install dependencies
npm install

# Start (production)
npm start

# Start with file-watch restart
npm run dev
```

Copy `.env.example` to `.env` and set `ANTHROPIC_API_KEY` before running. No build step — vanilla JS served as static files.

## Architecture

### Request lifecycle

1. Browser hits a static HTML page (`public/*.html`)
2. Page JS calls a REST endpoint (`/api/cases/...` or `/api/self-discovery`)
3. Express route handler reads/writes SQLite via `db/database.js`, then calls `services/claude.js` when AI output is needed
4. AI response is stored in the DB; the client polls or redirects to pick it up

### Database

Uses **sql.js** (SQLite compiled to WASM), not better-sqlite3. `db/database.js` exposes a shim that mirrors the better-sqlite3 surface (`.prepare().run/get/all()`, `.transaction()`). The database file is `dossier.db` in the project root; it is read into memory on startup and written back to disk after every mutating operation. Schema is applied idempotently at startup from `db/schema.sql`.

Three tables: `cases` (one row per assessment, holds mode/description/status/report JSON), `questions` (20 rows per case, options stored as JSON string), `answers` (one row per person per question).

### Case state machine

`cases.status`: `open` → `awaiting_b` → `complete`

- Solo: A submits → status goes directly to `complete`, report generated immediately
- Duo: A submits → `awaiting_b`; B submits → `complete`, report generated

Report JSON is written into `cases.report_content` as a single blob; the report page polls `GET /api/cases/:code/report` until `ready: true`.

### AI calls (`services/claude.js`)

Three functions, all calling `claude-sonnet-4-6`:
- `generateQuestions` — called at case creation, returns 20 scenario questions as JSON
- `generateReport` — called when status transitions to `complete`, writes duo or solo report JSON
- `generateProfile` — called during solo self-discovery step, returns 5–6 behavioral observations

All three parse the raw text response with a `/{[\s\S]*}/` regex to extract JSON, so no structured-output API features are in use.

### Frontend flow

**Setup** (`setup.html` / `public/js/setup.js`):
- Duo: mode → describe → refine → POST `/api/cases` → redirect to `questions.html?role=A`
- Solo: mode → 10 self-discovery questions → POST `/api/self-discovery` (profile observations shown) → describe → refine → POST `/api/cases` → redirect to `questions.html?role=A`

**Questions** (`questions.html` / `public/js/questions.js`): Loads case from `sessionStorage` (set by setup) or fetches fresh. On submit, POSTs to `/api/cases/:code/answers/:role`. If `reportReady`, goes to `report.html`; otherwise `waiting.html`.

**Waiting** (`waiting.html`): Polls `GET /api/cases/:code` every 5 s; redirects to report when `status === 'complete'`.

**Report** (`report.html` / `public/js/report.js`): Polls `GET /api/cases/:code/report` with retries until ready, then renders duo or solo layout from the stored JSON blob.
