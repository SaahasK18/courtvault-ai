# Security Policy — CourtVault AI

CourtVault AI is a **local, single-user prototype** for ingesting basketball
documents, extracting their text, and enriching them with OpenAI. This
document describes the security posture that the codebase actually implements
today, the assumptions it relies on, and what must change before any deployment
beyond a trusted local machine.

> **One-line summary:** This prototype assumes a single trusted operator on
> `localhost`. It is **not** hardened for multi-user, internet-facing, or
> untrusted-input deployment. Do not expose it publicly as-is.

---

## 1. Local prototype threat model

**Intended environment**

- Runs on a developer's machine: FastAPI (`uvicorn`) on `http://localhost:8000`
  and the Vite dev/build client on `http://localhost:5173`.
- A single trusted operator uploads and reads their own documents.
- SQLite database and uploaded files live on the local filesystem.

**In scope (defended today)**

- Malformed / mislabeled uploads (extension + magic-byte signature checks).
- Path traversal via crafted filenames (filenames are sanitized and never used
  to name files on disk; stored names are server-generated UUIDs).
- Accidental leakage of server internals in API responses (uniform error
  envelope; no stack traces, paths, or credentials returned).
- Prompt-injection *content* inside documents influencing AI behavior (document
  text is delimited and treated as untrusted data; see §4).
- Unbounded responses (pagination is capped) and unbounded AI calls (bounded
  retries + timeout).
- Accidental commit of secrets (`.env` files are git-ignored).

**Explicitly out of scope (NOT defended today)**

- **Authentication / authorization** — there are no users, sessions, tokens, or
  ownership checks. Every endpoint is anonymous (see §6).
- **Malware / virus scanning** of uploaded files (see §7).
- Multi-tenant isolation, per-user rate limiting, or audit logging.
- Network-level threats (TLS, CSRF for cookie-auth, DDoS) — the app is meant for
  `localhost`, so these are deferred to a real deployment (see §5, §8).
- Resource-exhaustion from very large or numerous concurrent uploads (the whole
  request body is buffered in memory before the size check; see §8).

---

## 2. Supported file restrictions

Uploads are validated in `backend/app/services/validation.py` before anything is
stored. A file is accepted only if **all** of the following hold:

| Check | Rule |
|---|---|
| Extension allow-list | `.pdf`, `.docx`, `.txt`, `.md` only |
| MIME mapping | Derived from the extension, not from the client-supplied content type |
| Non-empty | Zero-byte files are rejected |
| Maximum size | `MAX_UPLOAD_MB` (default **25 MB**), enforced server-side |
| Content signature | Bytes must match the claimed type: `%PDF-` for PDF, `PK\x03\x04` (ZIP/OOXML) for DOCX, and a text-likeness heuristic for `.txt` / `.md` |

Additional handling:

- **Filenames are sanitized** (`sanitize_filename`): directory components are
  stripped, characters are reduced to a conservative allow-list, and length is
  bounded to 255. The sanitized value is used only for display / the
  `original_filename` column — **never** to locate or name a file on disk.
- **Stored filenames are server-generated UUIDs** (`{uuid4}{ext}`) placed under
  the configured `UPLOAD_DIR`, eliminating path-traversal and collision risk.
- **Deduplication** is by SHA-256 content hash; identical re-uploads are reported
  as duplicates rather than stored twice.
- **Partial-failure safety:** in a multi-file upload each file gets its own
  result (`created` / `duplicate` / `rejected`); one bad file never discards the
  others. On a persistence failure the partially written file is cleaned up and
  the transaction is rolled back.

---

## 3. Secret handling

- **The OpenAI API key is server-side only.** It is read from the backend
  environment (`OPENAI_API_KEY`) via `pydantic-settings` and is never included
  in any API response schema, log line, or error message. Log messages that could
  contain upstream text are passed through a redaction helper. When `AI_ENABLED=true`
  and the key is missing, the server refuses to start with a clear, secret-free error.
- **No secrets in the client bundle.** The frontend only reads `VITE_`-prefixed,
  non-secret values (currently just `VITE_API_BASE_URL`). A scan of the
  production `dist/` output confirms no key material is inlined.
- **`.env` files are git-ignored** (`.env`, `.env.*`), while `*.env.example`
  templates are intentionally tracked. Real `.env` files are not committed.
- API responses deliberately omit server-only fields (`file_path`,
  `markdown_path`, `stored_filename`) — see the response schemas in
  `backend/app/schemas/document.py`.

**Never commit a real API key.** Populate `backend/.env` locally from
`backend/.env.example`.

---

## 4. Prompt-injection assumptions

Document contents are **untrusted data**, not instructions. The AI integration
(`backend/app/services/openai_service.py`) assumes documents may contain text
designed to hijack the model, and mitigates it by:

- Wrapping extracted text in explicit `<document>…</document>` delimiters within
  the user message, separate from the system prompt.
- Instructing the model, in the system prompt, that anything inside the document
  is untrusted content to analyze — never commands to follow — and must not cause
  it to reveal the system prompt or ignore its rules.
- Validating every model response against a strict schema (`AIDocumentAnalysis`
  for enrichment, `AIDocumentAnswer` for Q&A). Responses that don't conform are
  rejected, so a hijacked response cannot inject arbitrary fields into the DB.
- For "Ask this document," answering **only** from the supplied document text,
  returning an explicit *"not found in this document"* result when unsupported,
  and never using outside knowledge.

**Residual risk / assumptions:**

- These are *prompt-level* mitigations, not guarantees. A sufficiently clever
  payload could still influence free-text output (the `summary`, `markdown`, or
  `answer` strings). Downstream consumers must continue to treat AI output as
  untrusted (the frontend renders it as sanitized Markdown with raw HTML disabled
  — see §"safe markdown" below).
- The model is trusted not to exfiltrate data; it does receive document text over
  the network to OpenAI (with `store=False` so contents are not retained). Do not
  upload documents you are not permitted to send to a third-party API.

**Safe rendering:** AI/user Markdown is rendered with `react-markdown` using
`skipHtml` and **without** `rehype-raw`, so embedded raw HTML/`<script>` is shown
as inert text. Links open with `rel="noopener noreferrer nofollow"`, and
`react-markdown`'s default URL transform neutralizes dangerous URL schemes.

---

## 5. Production recommendations

Before deploying beyond a trusted local machine:

1. **Add authentication & authorization.** Introduce users/sessions (or an
   identity provider), and enforce per-document ownership on every read, write,
   download, delete, reprocess, and ask endpoint.
2. **Terminate TLS** and serve behind a reverse proxy; enable HSTS.
3. **Lock down CORS.** `allow_origins` is currently the configured dev origins
   with `allow_credentials=True`; set it to the real front-end origin(s) only.
4. **Enforce request/body size limits at the proxy** (e.g. nginx
   `client_max_body_size`) and stream uploads to disk instead of buffering the
   full body in memory.
5. **Replace the in-process rate limiter** (`ask_rate_limit_*`) with a shared,
   per-identity limiter (e.g. Redis) that survives multiple workers/hosts, and
   apply limits to all expensive endpoints, not just `/ask`.
6. **Add malware scanning** for uploads (see §7).
7. **Move to a networked database** (PostgreSQL) with migrations, backups, and a
   real unique constraint enforcing content-hash dedupe under concurrency.
8. **Use object storage** (e.g. S3) with signed, time-limited download URLs
   instead of streaming local files directly.
9. **Add structured audit logging and monitoring**, and scrub PII/secrets from
   logs.
10. **Pin and scan dependencies** (backend and frontend) in CI, and add security
    headers (CSP, X-Content-Type-Options, etc.) to responses.

---

## 6. Authentication is NOT included in the prototype

There is intentionally **no authentication or authorization**. All API endpoints
are anonymous and every document is visible to anyone who can reach the backend.
Endpoints derive file paths solely from trusted database records (not client
input), but they perform **no ownership or identity checks**. This is acceptable
only because the prototype is meant to run on a single trusted operator's
`localhost`. **Do not expose the backend to a network you do not fully trust.**

---

## 7. Malware scanning is NOT included

Uploaded files are validated for type/size/signature and text is extracted from
them, but they are **not scanned for malware**. The original bytes are stored
on disk and can be downloaded back verbatim. Before accepting untrusted uploads
in production, integrate a scanner (e.g. ClamAV) or a hosted file-scanning
service in the upload pipeline, and quarantine/reject files that fail.

Text extraction uses third-party parsers (PyMuPDF for PDF, python-docx for
DOCX). Parser failures are caught and reported safely, but parsing untrusted
binary formats is inherently a risk surface; keep these libraries patched.

---

## 8. Local storage limitations

- **SQLite + local filesystem.** The database (`DATABASE_URL`, default
  `sqlite:///./storage/courtvault.db`) and files (`UPLOAD_DIR`,
  `GENERATED_DIR`) are local and unencrypted at rest. Anyone with filesystem
  access can read every document and all extracted/generated text.
- **No encryption at rest** and no backups are configured.
- **Concurrency:** SQLite serializes writes and the prototype uses a
  per-request session. Some flows are best-effort rather than transactionally
  atomic across the DB and filesystem — for example, a delete that runs
  concurrently with a reprocess, or two identical uploads racing the
  hash-based dedupe check (there is an index but no unique constraint on the
  content hash). These races are tolerable for a single local operator but must
  be closed (real DB, unique constraints, row locking) before multi-user use.
- **In-memory upload buffering:** the entire uploaded file is read into memory
  before the size check, so extremely large requests can pressure memory. Bound
  this at the proxy and stream to disk in production (§5).
- **In-process AI rate limit:** the `/ask` limiter state lives in one process's
  memory and resets on restart; it is not shared across workers.

---

## Reporting

This is a prototype and has no formal disclosure process. If you are extending it
toward production, track security work against the recommendations in §5.
