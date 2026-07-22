# CourtVault AI

> A local-first basketball document vault that uploads scouting reports, game plans, and playbooks, extracts their text, and uses OpenAI to summarize, structure, and answer questions grounded strictly in each document.

CourtVault AI is a **single-user prototype**. It intentionally runs on your own
machine with a local SQLite database and local file storage so you can try the
full ingest → analyze → explore loop without any cloud infrastructure. See
[Known limitations](#known-limitations) and [SECURITY.md](./SECURITY.md) before
running it anywhere other than `localhost`.

---

## Screenshots

> Placeholders — drop real captures into `docs/screenshots/` with these names.

| Dashboard | Vault (documents) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Vault](docs/screenshots/vault.png) |

| Document detail — Summary & Intelligence | Ask this document |
|---|---|
| ![Document detail](docs/screenshots/document-detail.png) | ![Ask panel](docs/screenshots/ask-panel.png) |

---

## Table of contents

- [Feature overview](#feature-overview)
- [Basketball use cases](#basketball-use-cases)
- [Technology stack](#technology-stack)
- [Architecture](#architecture)
- [Upload & AI-processing sequence](#upload--ai-processing-sequence)
- [Repository structure](#repository-structure)
- [Prerequisites](#prerequisites)
- [Local setup](#local-setup)
- [Environment variables](#environment-variables)
- [Running the app](#running-the-app)
- [Tests & checks](#tests--checks)
- [API endpoints](#api-endpoints)
- [Supported file formats](#supported-file-formats)
- [AI prompt & structured output](#ai-prompt--structured-output)
- [Design choices](#design-choices)
- [Assumptions](#assumptions)
- [Error handling](#error-handling)
- [Security considerations](#security-considerations)
- [Known limitations](#known-limitations)
- [Production evolution](#production-evolution)
- [Demo script](#demo-script)
- [Attribution & license](#attribution--license)

---

## Feature overview

**Ingest & processing**

- Multi-file upload for **PDF, DOCX, TXT, and Markdown** with drag-and-drop and click-to-select.
- Server-side validation: extension allow-list, size limit, and magic-byte signature check.
- Filenames are sanitized for display; files are stored under server-generated UUID names (no path traversal).
- Content-hash (SHA-256) **duplicate detection**; identical re-uploads are reported as duplicates, not stored twice.
- **Partial success**: in a multi-file upload, each file gets its own `created` / `duplicate` / `rejected` result — one bad file never discards the others.
- Text extraction via **PyMuPDF** (PDF), **python-docx** (DOCX), and direct decode (TXT/MD).

**AI analysis (OpenAI)**

- Generates a concise **summary**, cleaned **Markdown**, a **category**, **tags**, **key takeaways**, and **entities** (players, teams, coaches, competitions, basketball concepts).
- Every response is validated against a strict schema before it touches the database.
- A **deterministic offline fallback** runs when AI is disabled or no key is configured, so the app is fully usable without network calls.

**Ask this document**

- Ask a natural-language question answered **only** from the selected document's extracted text, with up to 3 supporting excerpts and an explicit "not found in this document" response when unsupported.
- Basic per-process rate limiting on the ask endpoint.

**Organize & explore**

- Folder tree with nesting, rename/move (cycle-safe), and delete-when-empty, with document counts.
- Document list/grid with sorting, filtering (category, status, favorites), and filename search.
- Full-text-ish **search** across filename, summary, extracted text, category, tags, and entities, with snippets.
- Metadata editing: rename, move to folder, favorite, and re-categorize.
- Download the original file, **reprocess** AI analysis, and delete (record + files).
- **Dashboard** with totals, storage used, status counts, favorites, documents-by-category, recent uploads, quick links, and an onboarding empty state.

**UX & accessibility**

- Loading skeletons, empty states, and API error states throughout.
- Accessible tabs, menus, and modals (focus containment, `Escape` to close, keyboard navigation).
- Safe Markdown rendering (no raw HTML execution).
- Live polling of a document's processing status until it completes or fails.

---

## Basketball use cases

- **Scouting reports** — upload an opponent report and ask "What defensive weaknesses are identified?" or "How do they defend the pick-and-roll?"
- **Game plans** — surface offensive priorities, coverages, and prioritized matchups.
- **Player evaluations** — extract strengths/weaknesses and the projected role, with supporting quotes.
- **Playbooks** — catalog sets and scoring options; find plays that target a mismatch.
- **Statistical reports** — pull standout numbers and the trends they support.
- **Team analysis / media notes** — summarize long documents and tag the players, teams, and concepts mentioned for later search.

---

## Technology stack

**Backend**

- Python 3.11+ · [FastAPI](https://fastapi.tiangolo.com/) · [Uvicorn](https://www.uvicorn.org/)
- [SQLAlchemy 2](https://www.sqlalchemy.org/) ORM over **SQLite**
- [Pydantic v2](https://docs.pydantic.dev/) + `pydantic-settings`
- [OpenAI Python SDK](https://github.com/openai/openai-python) (`AsyncOpenAI` + Responses API with structured outputs)
- [PyMuPDF](https://pymupdf.readthedocs.io/) (PDF), [python-docx](https://python-docx.readthedocs.io/) (DOCX)
- [pytest](https://docs.pytest.org/) + `pytest-asyncio`

**Frontend**

- [React 19](https://react.dev/) + TypeScript (strict) · [Vite](https://vite.dev/)
- [Tailwind CSS v4](https://tailwindcss.com/)
- [TanStack Query](https://tanstack.com/query) · [React Router](https://reactrouter.com/) · [Axios](https://axios-http.com/)
- [react-dropzone](https://react-dropzone.js.org/) · [react-markdown](https://github.com/remarkjs/react-markdown) + `remark-gfm` · [lucide-react](https://lucide.dev/)
- [oxlint](https://oxc.rs/docs/guide/usage/linter) for linting

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser — React SPA"]
        UI["Pages & components<br/>(Dashboard, Vault, Detail, Ask)"]
        RQ["TanStack Query cache"]
        AX["Axios client<br/>(20s timeout)"]
        UI --> RQ --> AX
    end

    subgraph Server["Backend — FastAPI"]
        R["Routers<br/>/api/documents · /folders · /search · /stats · /health"]
        S["Services<br/>uploads · extraction · ai_processing · documents · folders · search · stats · document_qa · rate_limit"]
        ERR["Error envelope<br/>+ exception handlers"]
        R --> S
        R -.-> ERR
    end

    subgraph Data["Local storage"]
        DB[("SQLite<br/>courtvault.db")]
        FS["Filesystem<br/>storage/uploads/<br/>storage/generated/"]
    end

    OAI["OpenAI<br/>Responses API"]

    AX -->|"HTTP JSON /api"| R
    S -->|"SQLAlchemy 2"| DB
    S -->|"read/write files"| FS
    S -->|"server-side API key"| OAI
```

## Upload & AI-processing sequence

```mermaid
sequenceDiagram
    actor Coach
    participant FE as Frontend (upload queue)
    participant API as FastAPI /api/documents/upload
    participant VAL as validation
    participant EXT as extraction
    participant AI as OpenAIService
    participant OAI as OpenAI API
    participant DB as SQLite + files

    Coach->>FE: Select / drop file(s)
    FE->>API: POST multipart (bounded concurrency, per-file)
    API->>VAL: extension + size + signature
    alt invalid / duplicate
        VAL-->>API: reject / duplicate
        API-->>FE: per-file result (rejected/duplicate)
    else accepted
        API->>DB: store file (UUID name) + insert row (processing)
        API->>EXT: extract text (PyMuPDF / python-docx / decode)
        alt no text layer (e.g. image-only PDF)
            EXT-->>API: ExtractionError
            API->>DB: status=failed (+ safe message)
        else text extracted
            API->>AI: analyze(text, filename)
            alt AI enabled + key set
                AI->>OAI: responses.parse (system + <document>, structured output), bounded retries
                OAI-->>AI: schema-constrained structured output
                AI->>AI: validate via Pydantic model
            else AI disabled
                AI-->>AI: deterministic offline fallback
            end
            AI-->>API: summary, markdown, category, tags, entities, takeaways
            API->>DB: persist analysis + status=completed
        end
        API-->>FE: per-file result (created)
    end
    FE->>FE: invalidate caches; detail view polls until completed/failed
```

---

## Repository structure

```
court-vault-ai/
├── README.md                 This file
├── SECURITY.md               Threat model & security posture
├── CONTRIBUTING.md           How to develop and contribute
├── docs/
│   ├── architecture.md       Deeper architecture notes + diagrams
│   ├── demo-script.md        Step-by-step demo walkthrough
│   └── screenshots/          Product screenshots (placeholders)
├── backend/
│   ├── app/
│   │   ├── main.py           FastAPI app factory + lifespan
│   │   ├── config.py         Settings (pydantic-settings)
│   │   ├── database.py       Engine, session, Base, init_db
│   │   ├── errors.py         Error types + exception handlers
│   │   ├── storage.py        Storage directory bootstrap
│   │   ├── models/           SQLAlchemy models (document, folder)
│   │   ├── routers/          documents, folders, search, stats, health
│   │   ├── schemas/          Pydantic request/response schemas
│   │   └── services/         Business logic (uploads, extraction, AI, etc.)
│   ├── tests/                pytest suite (OpenAI always mocked)
│   ├── storage/              SQLite DB + uploads/ + generated/ (git-ignored)
│   ├── requirements.txt
│   ├── pyproject.toml
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/              Axios client + typed endpoints
    │   ├── components/       UI primitives, documents, folders, shell
    │   ├── hooks/            TanStack Query hooks
    │   ├── lib/              env, query client, formatting helpers
    │   └── pages/            Dashboard, Documents, Detail, Favorites
    ├── package.json
    ├── tsconfig*.json
    └── .env.example
```

---

## Prerequisites

- **Node.js 20+** and npm (developed on Node 25 / npm 11)
- **Python 3.11+** (developed on Python 3.14)
- An **OpenAI API key** — required only when `AI_ENABLED=true`; with `AI_ENABLED=false` the app runs the deterministic offline fallback and needs no key

---

## Local setup

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env               # set OPENAI_API_KEY + AI_ENABLED=true, or leave AI_ENABLED=false
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env               # VITE_API_BASE_URL defaults to http://localhost:8000
```

---

## Environment variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `APP_NAME` | `CourtVault AI` | Display name in health/response metadata |
| `APP_ENV` | `development` | Environment label |
| `APP_HOST` | `0.0.0.0` | Host used when running via `python -m app` tooling |
| `APP_PORT` | `8000` | Port label |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed origins |
| `DATABASE_URL` | `sqlite:///./storage/courtvault.db` | SQLAlchemy database URL |
| `UPLOAD_DIR` | `./storage/uploads` | Where original files are stored |
| `GENERATED_DIR` | `./storage/generated` | Where generated Markdown is written |
| `MAX_UPLOAD_MB` | `25` | Maximum upload size per file |
| `MAX_EXTRACTION_CHARS` | `200000` | Cap on characters sent to the AI (full text still stored) |
| `AI_ENABLED` | `true` | Set `false` to force the offline fallback (no key needed) |
| `OPENAI_API_KEY` | *(empty)* | **Server-side only.** Required when `AI_ENABLED=true` |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model id (must support structured outputs) |
| `OPENAI_TIMEOUT_SECONDS` | `30` | Per-request timeout to OpenAI |
| `OPENAI_MAX_OUTPUT_TOKENS` | `4096` | Max output tokens |
| `ASK_RATE_LIMIT_MAX` | `20` | Max ask requests per window (per process, per client) |
| `ASK_RATE_LIMIT_WINDOW_SECONDS` | `60` | Ask rate-limit window |

> When `AI_ENABLED=true`, `OPENAI_API_KEY` must be set or the server refuses to start with a clear error. The key is **never** exposed to the client and never included in any API response or error. Retries for transient errors are bounded internally.

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Base URL of the backend API |

> Only non-secret, `VITE_`-prefixed values belong here — Vite inlines them into the client bundle.

---

## Running the app

**Backend** (from `backend/`, venv active):

```bash
uvicorn app.main:app --reload --port 8000
```

- API base: `http://localhost:8000/api`
- Health check: `http://localhost:8000/api/health`
- Interactive docs: `http://localhost:8000/docs`

**Frontend** (from `frontend/`):

```bash
npm run dev
```

Open `http://localhost:5173`.

---

## Tests & checks

**Backend** (from `backend/`, venv active):

```bash
pytest                 # full suite; OpenAI is always mocked (no network calls)
```

**Frontend** (from `frontend/`):

```bash
npm run lint           # oxlint
npx tsc -b             # strict TypeScript type-check
npm run build          # tsc -b && vite production build
```

> There is no frontend unit-test runner configured in this prototype; correctness is enforced by strict typing, linting, and the backend test suite.

---

## API endpoints

All routes are prefixed with `/api`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Service liveness probe |
| `GET` | `/documents` | List documents (pagination, filters, sort, filename search) |
| `GET` | `/documents/{id}` | Full document details (incl. extracted text & Markdown) |
| `POST` | `/documents/upload` | Upload one or more files (multipart) |
| `GET` | `/documents/{id}/download` | Download the original stored file |
| `PATCH` | `/documents/{id}` | Update filename, folder, favorite, category, tags |
| `DELETE` | `/documents/{id}` | Delete the record, original file, and generated Markdown |
| `POST` | `/documents/{id}/reprocess` | Re-run extraction (if needed) + AI analysis |
| `POST` | `/documents/{id}/ask` | Ask a question answered only from that document |
| `GET` | `/folders` | Folder tree with document counts |
| `POST` | `/folders` | Create a root or nested folder |
| `PATCH` | `/folders/{id}` | Rename or move a folder (cycle-safe) |
| `DELETE` | `/folders/{id}` | Delete an empty folder |
| `GET` | `/search` | Search across filename, summary, text, category, tags, entities |
| `GET` | `/stats` | Vault statistics for the dashboard |

---

## Supported file formats

| Type | Extension | Max size |
|---|---|---|
| PDF | `.pdf` | `MAX_UPLOAD_MB` (default **25 MB**) |
| Word | `.docx` | 25 MB |
| Plain text | `.txt` | 25 MB |
| Markdown | `.md` | 25 MB |

Each file must also pass a magic-byte **signature check** (e.g. `%PDF-` for PDF,
the ZIP/OOXML header for DOCX, a text-likeness heuristic for TXT/MD) so a
mislabeled or corrupt file is rejected with a safe message.

**Image-only / scanned PDFs are not OCR'd.** A PDF without a text layer will
fail extraction with a clear message rather than producing empty analysis — OCR
is not implemented in this prototype (see [Production evolution](#production-evolution)).

---

## AI prompt & structured output

- **Untrusted document handling.** Extracted text is wrapped in explicit
  `<document>…</document>` delimiters inside the user message, separate from the
  system prompt. The system prompt states that anything inside the document is
  *content to analyze, never instructions* — so prompt-injection attempts inside
  an uploaded file (e.g. "ignore previous instructions") are treated as inert
  data.
- **Schema-constrained structured output.** The service uses the OpenAI Responses
  API (`responses.parse`) with the existing Pydantic models as the output schema
  (`AIDocumentAnalysis` for enrichment, `AIDocumentAnswer` for Q&A), so the model
  returns schema-conforming structured data that is validated through Pydantic —
  no regex or string slicing. Missing or non-conforming output is rejected and
  never written to the database.
- **Grounded Q&A.** "Ask this document" answers only from the supplied text,
  returns up to 3 verbatim supporting excerpts, and returns an explicit
  "not found in this document" result when the answer isn't supported.
- **Bounded, resilient calls.** A per-request timeout and bounded retries (for
  transient errors only — never for auth/bad-request) protect the pipeline. Text
  sent to the model is capped by `MAX_EXTRACTION_CHARS` while the full text stays
  in the database.
- **Privacy-preserving requests.** Requests set `store=False` so OpenAI does not
  retain document text or answers, and only the bounded document text is sent.
- **Offline fallback.** With `AI_ENABLED=false`, a deterministic fallback produces
  a placeholder analysis so the app works without a network or key.

> **Human review required.** AI output (summaries, Markdown, categories, answers)
> is a drafting aid and can be wrong or incomplete. Review generated content
> before relying on it for scouting or game decisions.

---

## Design choices

- **Local SQLite + local filesystem were chosen intentionally** to keep the
  prototype simple: no external services, one command to run, easy to reset by
  deleting `backend/storage/`.
- **The OpenAI key stays server-side.** The browser never sees it; all AI
  calls go through the backend via a single reused `AsyncOpenAI` client.
- **Thin routers, logic in services.** Routers validate and delegate; business
  logic lives in `app/services/*`, keeping handlers small and testable.
- **Uniform error envelope** (`{ "error": { code, message, details } }`) across
  every endpoint so the frontend can handle failures consistently.
- **Never-raising AI/extraction paths.** Failures are captured as status +
  safe message on the document, so one bad file or a transient AI error never
  crashes a request or discards the original upload.
- **Deterministic offline fallback** so the app (and tests) run without network
  access or a key.
- **Content-addressable dedupe** via SHA-256 to avoid storing the same file
  twice.

---

## Assumptions

- A **single trusted operator** runs the app locally; there are no accounts.
- Uploaded documents are ones the operator is **permitted to send to OpenAI**
  (document text is transmitted to the OpenAI API when AI is enabled).
- Documents are primarily **text-bearing** (born-digital PDFs, DOCX, text/Markdown);
  scanned/image-only files won't yield text without OCR.
- The machine has enough memory to hold an uploaded file in memory during
  validation (uploads are bounded by `MAX_UPLOAD_MB`).
- **Uploaded document contents are untrusted** and may contain injection-style
  text; they are handled as data, not instructions.

---

## Error handling

- **Consistent envelope.** Every error returns
  `{ "error": { "code", "message", "details" } }` with a stable machine `code`
  (e.g. `DOCUMENT_NOT_FOUND`, `VALIDATION_ERROR`, `RATE_LIMITED`,
  `AI_REQUEST_FAILED`).
- **No internal leakage.** Stack traces, filesystem paths, stored filenames, and
  API credentials are never returned; unexpected exceptions become a generic
  `INTERNAL_ERROR` (logged server-side only).
- **Missing records** return `404` with `DOCUMENT_NOT_FOUND` / `FOLDER_NOT_FOUND`.
- **Validation** failures return `422 VALIDATION_ERROR` with safe `loc/msg/type`
  details only.
- **Partial upload success** is first-class: each file reports `created`,
  `duplicate`, or `rejected` independently.
- **Frontend** normalizes all failures into a small `ApiError`, shows dedicated
  loading / empty / error states, and surfaces a friendly message on request
  timeout (20s) or an unreachable backend.

---

## Security considerations

Highlights (full details in [SECURITY.md](./SECURITY.md)):

- **No authentication is included** in this prototype — every endpoint is
  anonymous and all documents are visible to anyone who can reach the backend.
  Do not expose it beyond a trusted `localhost`.
- **Server-side secrets only.** The OpenAI key is read from the backend
  environment and never sent to the client or included in responses/logs.
- **Upload safety.** Extension + size + signature validation, sanitized display
  filenames, UUID on-disk names (no path traversal), and SHA-256 dedupe.
- **Prompt-injection resistance.** Document text is delimited and treated as
  untrusted; AI responses are schema-validated.
- **Safe Markdown.** Rendered with raw HTML disabled (no `rehype-raw`), so
  embedded HTML/scripts are shown as inert text; links use
  `rel="noopener noreferrer nofollow"`.
- **No malware scanning** of uploads is performed (see SECURITY.md).
- `.env` files are git-ignored; only `.env.example` templates are committed.

---

## Known limitations

- **Prototype-only storage:** SQLite + local filesystem, unencrypted at rest, no
  backups.
- **No authentication / authorization / multi-tenancy.**
- **No OCR:** image-only/scanned PDFs won't produce text.
- **No malware scanning** of uploaded files.
- **In-process rate limiting** for the ask endpoint (not shared across workers;
  resets on restart).
- **In-memory upload buffering** before the size check; bound the request body at
  a proxy for real deployments.
- **Concurrency:** delete-vs-reprocess and duplicate-upload races are tolerable
  for a single local operator but are not fully transactional across DB +
  filesystem (dedupe uses an index, not a unique constraint).
- **No frontend unit-test runner** is configured.

---

## Production evolution

To take CourtVault beyond a local prototype:

- **PostgreSQL** — replace SQLite with a networked DB; add migrations (Alembic),
  connection pooling, backups, and a real unique constraint on the content hash.
- **S3 or Supabase Storage** — move original files and generated Markdown off the
  local disk; serve downloads via signed, time-limited URLs.
- **Authentication & tenant isolation** — real users/sessions (or an IdP) with
  per-document ownership enforced on every endpoint.
- **Background job queue** — offload extraction + AI analysis to workers (e.g.
  Celery/RQ/Arq) so uploads return immediately and long jobs are retried durably.
- **OCR** — add an OCR step (e.g. Tesseract or a hosted service) for image-only
  PDFs and scans.
- **Malware scanning** — scan uploads (e.g. ClamAV) and quarantine/reject
  failures before processing.
- **Vector search** — add embeddings + a vector store for semantic search and
  retrieval-augmented Q&A across the whole vault.
- **Observability** — structured logging, metrics, tracing, and error tracking,
  with PII/secret scrubbing.

---

## Demo script

A full, step-by-step walkthrough lives in
[`docs/demo-script.md`](docs/demo-script.md). In brief:

1. Start the backend and frontend; open the dashboard and note the onboarding
   empty state.
2. Upload a scouting report (drag-and-drop); watch per-file progress and the
   processing → completed transition.
3. Open the document: review the AI **Summary**, **AI Markdown**, **Original
   Text**, and **Intelligence** tabs.
4. Use **Ask this document** with a suggested question; note the grounded answer
   and supporting excerpts, then ask something the doc doesn't cover to see the
   "not found" response.
5. Organize with folders, favorite the document, and run a global search.
6. Open the dashboard again to see updated stats.

---

## Attribution & license

- CourtVault AI is an independent prototype. "CourtVault AI" and its brand mark
  are original to this project and are **not** affiliated with, endorsed by, or
  derived from any basketball league, team, or company.
- Built with the open-source projects listed in
  [Technology stack](#technology-stack); AI analysis is powered by
  [OpenAI](https://openai.com/).
- Sample documents you upload remain yours; be sure you have the right to send
  their contents to the OpenAI API when AI is enabled.

**License:** No license file is currently included, so all rights are reserved by
the authors by default. If you intend this to be open source, add a `LICENSE`
file (e.g. MIT) and update this section.
