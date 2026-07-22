# CourtVault AI — Architecture

This document expands on the high-level diagrams in the
[README](../README.md#architecture) and describes how the pieces fit together.

## Overview

CourtVault AI is a two-tier local application:

- A **React SPA** (Vite) that talks to the backend exclusively over the `/api`
  HTTP+JSON surface using Axios and caches results with TanStack Query.
- A **FastAPI backend** that validates requests in thin routers, runs business
  logic in services, persists to **SQLite** via SQLAlchemy 2, stores files on the
  **local filesystem**, and calls **OpenAI** for analysis and Q&A using
  a server-side key.

There is no message broker, no external cache, and no object store — this is a
deliberate prototype simplification (see [Design choices](../README.md#design-choices)).

## Component diagram

```mermaid
flowchart TB
    subgraph FE["Frontend (React + Vite)"]
        Pages["Pages: Dashboard, Documents, Detail, Favorites"]
        Hooks["TanStack Query hooks"]
        Client["Axios client (lib/env → VITE_API_BASE_URL)"]
        Pages --> Hooks --> Client
    end

    subgraph BE["Backend (FastAPI app factory)"]
        direction TB
        MW["CORS middleware + exception handlers"]
        subgraph Routers
            RD["documents"]
            RF["folders"]
            RS["search"]
            RT["stats"]
            RH["health"]
        end
        subgraph Services
            SU["uploads"]
            SE["extraction"]
            SA["ai_processing"]
            SV["validation"]
            SD["documents"]
            SF["folders"]
            SS["search"]
            ST["stats"]
            SQ["document_qa"]
            SR["rate_limit"]
            SC["openai_service"]
        end
        MW --> Routers --> Services
    end

    subgraph DATA["Local storage"]
        DB[("SQLite: documents, folders")]
        UP["storage/uploads/ (originals)"]
        GEN["storage/generated/ (markdown)"]
    end

    OAI["OpenAI Responses API"]

    Client -->|HTTP JSON| MW
    SD --> DB
    SF --> DB
    SS --> DB
    ST --> DB
    SU --> DB
    SU --> UP
    SA --> GEN
    SC -->|server-side key| OAI
    SA --> SC
    SQ --> SC
```

## Enrichment data flow

The end-to-end path for turning an uploaded file into structured, persisted
analysis. The OpenAI key is read only by the backend (`openai_service`); the
React client never receives it and only ever sees the validated result over
`/api`.

```mermaid
flowchart LR
    A["React + TypeScript<br/>(upload / detail)"]
    B["FastAPI<br/>routers → services"]
    C["Text extraction<br/>(PyMuPDF · python-docx · decode)"]
    D["OpenAI Responses API<br/>(responses.parse, server-side key)"]
    E["Pydantic validation<br/>(AIDocumentAnalysis / AIDocumentAnswer)"]
    F[("SQLite +<br/>local file storage")]

    A -->|"HTTP JSON /api"| B
    B --> C
    C -->|"bounded, <document>-delimited text"| D
    D -->|"schema-constrained structured output"| E
    E -->|"persist validated result"| F
    F -->|"response schema (no server paths / key)"| B
    B -->|"JSON"| A
```

> When `AI_ENABLED=false`, step **D** is skipped entirely and a deterministic
> offline fallback produces the analysis, so the same pipeline runs without a
> key or network access.

## Request lifecycle

1. The SPA issues a request through the Axios client (20s timeout) to `/api/...`.
2. FastAPI resolves dependencies (`get_db`, `get_settings`,
   `get_openai_service`, and — for `/ask` — the rate-limit dependency).
3. The router validates path/query/body via Pydantic and delegates to a service.
4. The service performs its work (DB queries, filesystem I/O, AI calls) and
   returns plain data or a domain error.
5. The router maps the result to a response schema; domain errors and unexpected
   exceptions are rendered by the shared exception handlers into the uniform
   envelope.

## Data model (essentials)

- **Document** — identity (`original_filename`, server-only `stored_filename` /
  `file_path` / `markdown_path`), `mime_type`, `extension`, `size_bytes`,
  `file_hash` (SHA-256, indexed), `folder_id`, extracted/generated content
  (`extracted_text`, `summary`, `markdown_content`), AI metadata stored as JSON
  strings (`tags_json`, `entities_json`, `key_takeaways_json`, `category`),
  processing lifecycle (`processing_status`, `processing_error`), `is_favorite`,
  and timestamps. IDs are string UUIDs.
- **Folder** — `id`, `name`, nullable `parent_id` (self-referential), timestamps.
  Deleting a folder is only allowed when it has no documents and no subfolders;
  a document's `folder_id` is `SET NULL` if its folder is removed.

Response schemas in `app/schemas/` deliberately **omit** all server-only paths.

## Processing pipeline

Text extraction and AI analysis are designed to **never raise** to the caller:

- **Extraction** (`services/extraction.py`) — PyMuPDF for PDF, python-docx for
  DOCX, direct UTF-8 decode for TXT/MD, then whitespace normalization. Empty
  results (e.g. an image-only PDF) raise `ExtractionError`, which the upload flow
  records as `failed` with a safe message while preserving the original file.
- **AI analysis** (`services/openai_service.py` + `services/ai_processing.py`)
  — bounds text via `MAX_EXTRACTION_CHARS`, calls OpenAI (`AsyncOpenAI` +
  Responses API `responses.parse`) with a system prompt + `<document>`-delimited
  untrusted text, requests schema-constrained structured output using the
  Pydantic models, applies bounded retries for transient errors only, and
  validates the parsed result through Pydantic before persisting. A deterministic
  offline fallback runs when `AI_ENABLED=false`.
- **Reprocess** re-extracts text if missing (from the preserved original) and
  re-runs analysis.

See the sequence diagram in the
[README](../README.md#upload--ai-processing-sequence).

## Error handling

All errors flow through `app/errors.py`:

- `AppError` subclasses (`NotFoundError`, `ConflictError`, `BadRequestError`) and
  factory helpers (`document_not_found`, `ai_request_failed`, `rate_limited`, …)
  produce stable machine `code`s.
- Handlers render `{ "error": { code, message, details } }` and guarantee no
  stack traces, paths, or credentials reach the client. Unexpected exceptions
  become a generic `INTERNAL_ERROR` (logged server-side only).

## Testing strategy

- `backend/tests/` uses an isolated temp SQLite DB and temp storage dirs
  configured **before** app import (`conftest.py`).
- **OpenAI is always mocked** — either via the `AI_ENABLED=false` offline fallback
  or a `FakeOpenAIClient` injected through `app.dependency_overrides`. No test makes
  a real network call.
- Coverage spans CRUD, folder rules, search/filter/pagination, upload validation
  and dedupe, deletion cleanup, stats, the AI pipeline, and the grounded ask
  endpoint (grounded/unsupported/missing/empty/failed/injection/rate-limit).
