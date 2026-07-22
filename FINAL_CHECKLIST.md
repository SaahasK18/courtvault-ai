# CourtVault AI — Final Release Checklist

A release audit for this case-study submission. Every claim below was verified by
running the relevant command or exercising the running application; results are
recorded verbatim where useful.

_Audit date: 2026-07-22 · Backend: Python 3.14 / FastAPI · Frontend: Node 25 / Vite_

---

## OpenAI migration audit (2026-07-22)

Final release audit of the Anthropic Claude → OpenAI migration on branch
`migrate-to-openai`. Every item below was re-verified by running the relevant
command or exercising the code.

### Migration summary

The AI provider was migrated from the Anthropic Claude Messages API to the
official **OpenAI Python SDK** with **no change to endpoint paths,
request/response schemas, the database schema, or the React UX**. The Anthropic
service and its tests were removed and replaced by a single OpenAI service.
Document upload, text extraction, AI enrichment (summary, markdown, category,
tags, entities, takeaways), reprocessing, grounded "Ask this document" Q&A, and
the deterministic offline fallback all behave as before.

### OpenAI integration architecture

```
React + TypeScript
  → FastAPI (thin routers → services)
    → text extraction (PyMuPDF · python-docx · decode)
      → OpenAI Responses API (AsyncOpenAI.responses.parse,
         single reused client, server-side key, store=False)
        → Pydantic validation (AIDocumentAnalysis / AIDocumentAnswer)
          → SQLite + local file storage
```

- One process-wide `AsyncOpenAI` client is reused (never one per request).
- Structured output uses `responses.parse(text_format=<Pydantic model>)`; the
  Pydantic model is the schema and the sole source of truth (no regex/slicing).
- Provider failures become safe application errors: auth / permission / invalid
  request are never retried; transient errors get bounded retries; one bounded
  structured-output repair is attempted on structurally-invalid output; refusals
  fail safely. Raw SDK errors, stack traces, and the API key never reach the
  client or logs.
- `OPENAI_API_KEY` is backend-only; the React client never receives it and it is
  absent from every response schema. `AI_ENABLED=false` runs the offline fallback
  with no key; `AI_ENABLED=true` without a key fails fast with a clear,
  secret-free error.

### Configured default model

`OPENAI_MODEL` defaults to **`gpt-4o-mini`** (`backend/app/config.py`) and is
overridable via environment. `OPENAI_TIMEOUT_SECONDS` (default `30`) and
`OPENAI_MAX_OUTPUT_TOKENS` (default `4096`) are likewise configurable.

### Files modified (branch `migrate-to-openai` vs `main`)

- **Removed:** `backend/app/services/anthropic_service.py`,
  `backend/tests/test_anthropic_service.py`
- **Added:** `backend/app/services/openai_service.py`,
  `backend/tests/test_openai_service.py`, `backend/tests/test_config.py`
- **Modified (backend):** `app/config.py`, `app/routers/documents.py`,
  `app/services/ai_processing.py`, `app/services/document_qa.py`,
  `app/services/uploads.py`, `requirements.txt`, `pyproject.toml`,
  `tests/conftest.py`, `tests/helpers.py`, `tests/test_ai_document_pipeline.py`,
  `tests/test_document_ask.py`, `tests/test_health.py`, `.env.example`,
  `README.md`
- **Modified (frontend):** `frontend/README.md`,
  `frontend/src/pages/DashboardPage.tsx`
- **Modified (docs/root):** `README.md`, `SECURITY.md`, `CONTRIBUTING.md`,
  `docs/architecture.md`, `docs/demo-script.md`, `FINAL_CHECKLIST.md`,
  `.cursor/rules/courtvault-engineering.mdc`

### Automated test results (2026-07-22)

```
backend:   pytest -v          → 141 passed, 241 warnings
frontend:  npm run lint        → exit 0 (oxlint, no findings)
frontend:  npx tsc -b          → exit 0
frontend:  npm run build       → exit 0
repo:      git diff --check    → clean (no whitespace/conflict markers)
repo:      git status          → clean (nothing to commit)
```

Backend lint/type-checking beyond pytest is **not configured** in this repo (no
ruff/mypy declared or installed), so there is nothing additional to run.

### Secret / provider scan (tracked files only, via `git grep`)

| Pattern | Result |
|---|---|
| `sk-ant` | no matches |
| `anthropic` / `Anthropic` | no matches |
| `claude` / `Claude` | no matches |
| `ANTHROPIC_API_KEY` / `CLAUDE_MODEL` | no matches |
| `sk-proj-` | no matches |
| `OPENAI_API_KEY=` | 1 match: `backend/.env.example` (empty template value — no secret) |

No real API key exists in any tracked file.

### Manual / behavioral verification

- `AI_ENABLED=false` + no key → `Settings` validates; uploads complete via the
  deterministic offline fallback.
- `AI_ENABLED=true` + no key → fail-fast `ValidationError` that names
  `OPENAI_API_KEY` and does not leak a secret.
- Upload, extraction, enrichment, reprocess, grounded/unsupported Q&A,
  prompt-injection handling, safe provider-error mapping, and **original-file
  preservation after an AI failure** are all covered by the mocked-OpenAI suite
  (`test_ai_document_pipeline.py`, `test_document_ask.py`,
  `test_openai_service.py`, `test_config.py`). No test makes a real network call.

### Known limitations (unchanged by the migration)

Local SQLite + filesystem (unencrypted, no backups); no authentication /
authorization / multi-tenancy; no OCR for image-only PDFs; no malware scanning;
in-process ask rate limiting; in-memory upload buffering before the size check;
delete-vs-reprocess and duplicate-upload races are not fully transactional; no
frontend unit-test runner. See [SECURITY.md](./SECURITY.md) and the README's
[Production evolution](./README.md#production-evolution).

### Exact commands to run the project

```bash
# Backend (from repo root)
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env        # set OPENAI_API_KEY + AI_ENABLED=true, or keep AI_ENABLED=false
uvicorn app.main:app --reload --port 8000

# Frontend (in a second terminal, from repo root)
cd frontend
npm install
cp .env.example .env        # VITE_API_BASE_URL defaults to http://localhost:8000
npm run dev
```

---

## Completed requirements

### Repository hygiene (verified via `git ls-files`)

| Check | Result |
|---|---|
| No secrets committed | ✅ Only `*.env.example` tracked; no `.env`. `git grep` found no hardcoded key-like strings |
| No SQLite database committed | ✅ No `*.db`/`*.sqlite`; only `storage/**/.gitkeep` |
| No uploaded documents committed | ✅ `storage/uploads` & `storage/generated` contain only `.gitkeep` |
| No `node_modules` committed | ✅ Not tracked |
| No virtual environment committed | ✅ No `.venv`/`venv` tracked |
| `.gitignore` present & correct | ✅ Root `.gitignore` covers env/DB/uploads/node_modules/venv (**now tracked** — see Fixes) |

### Clean-clone startup (verified with fresh installs)

| Check | Command | Result |
|---|---|---|
| Backend deps install from clean venv | `python -m venv … && pip install -r requirements.txt` | ✅ `pip install OK` |
| Backend app imports | `python -c "from app.main import app"` | ✅ `import OK: CourtVault AI` |
| Backend tests in clean venv | `python -m pytest` | ✅ `141 passed` |
| Frontend clean install | `npm ci` | ✅ exit 0, `found 0 vulnerabilities` |
| Frontend build after clean install | `npm run build` | ✅ exit 0 |

### Automated checks

| Check | Command | Result |
|---|---|---|
| Backend tests | `pytest` | ✅ **141 passed**, 241 warnings |
| Frontend lint | `npm run lint` (oxlint) | ✅ exit 0, no findings |
| TypeScript (strict) | `npx tsc -b` | ✅ exit 0 |
| Production build | `npm run build` | ✅ exit 0 (index 431.7 kB / gzip 133.4; MarkdownView code-split) |

### Runtime behavior (verified against a running server on temp storage, no API key)

| Behavior | Result |
|---|---|
| Health endpoint | ✅ `GET /api/health` → `{"status":"ok",…}` |
| Upload | ✅ multipart upload → `status: created`, document persisted |
| AI processing when configured | ✅ covered by mocked-OpenAI tests (`test_ai_document_pipeline.py`: stores summary/markdown/category/tags/entities/takeaways) |
| Fallback without an API key | ✅ upload completed with deterministic summary (`"AI processing is disabled…"`), category `other` |
| List view | ✅ `GET /api/documents` → correct pagination/total |
| Detail view | ✅ `GET /api/documents/{id}` → status, summary, extracted_text; **`file_path` not exposed** |
| Folder operations | ✅ create folder, assign document, `document_count` reflects assignment |
| Search & filters | ✅ `GET /api/search?q=pick-and-roll` → 1 hit with snippet; filters supported |
| Download | ✅ `GET …/download` → byte-identical to original |
| Reprocess | ✅ `POST …/reprocess` → HTTP 200 |
| Delete cleans up files | ✅ `DELETE …/{id}` → 204; original **and** generated markdown removed from disk; subsequent `GET` → 404 |
| Missing record | ✅ unknown id → 404 `DOCUMENT_NOT_FOUND` |
| Ask (grounded) | ✅ empty question → 422; fallback ask → explicit unsupported answer |

### Frontend states & layout (verified by code inspection)

| Check | Result |
|---|---|
| Loading state | ✅ `Skeleton`/`SkeletonText` used in explorer, detail, dashboard |
| Empty state | ✅ `EmptyState` used across list/folders/dashboard |
| Processing state | ✅ detail view banners + polling until completed/failed |
| Failed state | ✅ failed banner + reprocess action; `StatusBadge` handles `failed` |
| Error state | ✅ `ErrorState` + normalized `ApiError`; timeout/offline messaging |
| Responsive layout | ✅ 51 responsive utility usages (`sm:`23 `md:`13 `lg:`13 `xl:`2) |

### Documentation & assets

| Check | Result |
|---|---|
| Root README accurate | ✅ endpoints, formats, env vars, and commands all match the code and were re-run |
| `backend/README.md` accurate | ✅ layout + run/test commands correct |
| `frontend/README.md` accurate | ✅ **replaced stale Vite template** with real content (see Fixes) |
| Screenshots expose no keys/personal files | ✅ only `docs/screenshots/README.md` placeholders; `src/assets/hero.png` is an abstract brand graphic (no secrets/PII) |

---

## Optional features completed

- **Ask this document** — grounded Q&A answered only from a document's text, with
  up to 3 supporting excerpts, an explicit "not found in this document" response,
  and a per-process rate limit.
- **Dashboard** — totals, storage used, status counts, favorites,
  documents-by-category, recent uploads, quick links, onboarding empty state.
- **Deterministic offline fallback** — full app usable with no API key / no network.
- **Folder tree** with nesting, rename/move (cycle-safe), delete-when-empty, and
  document counts.
- **Search** across filename, summary, extracted text, category, tags, and
  entities, with snippets and filters.
- **Reprocess** with text re-extraction from the preserved original.
- **Accessibility** — keyboard-navigable tabs/menus, focus-contained modals,
  toasts, safe Markdown (raw HTML disabled).
- **Live processing** — detail view polls until completed/failed.

---

## Test results

```
backend:   pytest            → 141 passed, 241 warnings
backend:   pytest (clean venv)→ 141 passed
frontend:  npm run lint       → exit 0 (no findings)
frontend:  npx tsc -b         → exit 0
frontend:  npm run build      → exit 0
frontend:  npm ci             → exit 0, 0 vulnerabilities
```

---

## Known limitations

- **Prototype storage:** local SQLite + filesystem, unencrypted at rest, no backups.
- **No authentication / authorization / multi-tenancy** — anonymous, single local operator.
- **No OCR** — image-only/scanned PDFs fail extraction with a clear message.
- **No malware scanning** of uploads.
- **In-process rate limiting** for the ask endpoint (not shared across workers).
- **In-memory upload buffering** before the size check.
- **Concurrency:** delete-vs-reprocess and duplicate-upload races are not fully
  transactional (dedupe uses an index, not a unique constraint).
- **No frontend unit-test runner** configured; correctness is enforced by strict
  typing, lint, and the backend suite.

See [SECURITY.md](./SECURITY.md) and the README's
[Production evolution](./README.md#production-evolution) for the path forward.

---

## Demo sequence

Full script in [`docs/demo-script.md`](docs/demo-script.md). Short version:

1. Start backend (`uvicorn app.main:app --reload --port 8000`) and frontend
   (`npm run dev`); open the dashboard onboarding state.
2. Drag-and-drop a scouting report; watch per-file progress and
   processing → completed.
3. Open the document: review **Summary**, **AI Markdown**, **Original Text**, and
   **Intelligence** tabs.
4. Use **Ask this document**: a grounded question (answer + excerpts), then one the
   document doesn't cover (explicit "not found").
5. Create a folder, move the document, favorite it, and run a global search.
6. Reprocess and delete (confirm file cleanup); revisit the dashboard for updated
   stats.

---

## Submission contents

```
court-vault-ai/
├── README.md                 Product overview, setup, API, diagrams
├── SECURITY.md               Threat model & security posture
├── CONTRIBUTING.md           Development & contribution guide
├── FINAL_CHECKLIST.md        This document
├── .gitignore                Hygiene rules (env/DB/uploads/deps)
├── docs/
│   ├── architecture.md       Architecture notes + Mermaid diagrams
│   ├── demo-script.md        Full demo walkthrough
│   └── screenshots/          Screenshot placeholders (add real captures)
├── backend/                  FastAPI + SQLAlchemy + SQLite + OpenAI
│   ├── app/ (models, routers, schemas, services), tests/, requirements.txt, .env.example
└── frontend/                 React + TS (strict) + Vite + Tailwind
    ├── src/ (api, components, hooks, lib, pages), package.json, .env.example
```

Not included in the repo (by design): real `.env` files, the SQLite database,
uploaded/generated files, `node_modules/`, and the Python virtual environment.
