# Contributing to CourtVault AI

Thanks for your interest in improving CourtVault AI. This is a prototype, so the
bar is: keep it simple, keep it honest (don't document features that don't
exist), and keep the checks green.

## Ground rules

- **Don't redesign working features** without a clear reason.
- **Don't claim unimplemented behavior** in code comments, docs, or the README.
- **Never commit secrets.** Real `.env` files are git-ignored; only
  `.env.example` templates are tracked.
- **Treat uploaded document content as untrusted** — never let it become
  instructions to the model or the app.
- **Keep the OpenAI key server-side.** Nothing secret goes behind a `VITE_`
  prefix.

## Project layout

See [Repository structure](./README.md#repository-structure). In short:
routers are thin and delegate to `app/services/*`; response schemas never expose
server-only fields (`file_path`, `markdown_path`, `stored_filename`).

## Local development

Follow [Local setup](./README.md#local-setup) to install the backend
(Python venv + `requirements.txt`) and frontend (`npm install`).

Run everything:

```bash
# Backend (from backend/, venv active)
uvicorn app.main:app --reload --port 8000

# Frontend (from frontend/)
npm run dev
```

## Required checks before opening a PR

All of these must pass:

```bash
# Backend (from backend/, venv active)
pytest

# Frontend (from frontend/)
npm run lint
npx tsc -b
npm run build
```

- **OpenAI must stay mocked in tests** — no test may make a real network
  call. Use the dependency override + `FakeOpenAIClient` patterns in
  `tests/`.
- Do **not** disable tests or weaken assertions to make the suite pass.

## Coding conventions

**Backend**

- Python 3.11+, type-annotated, `from __future__ import annotations`.
- Business logic in services; HTTP concerns in routers.
- Raise domain errors from `app/errors.py` so responses use the shared envelope.
- AI and extraction code paths should **never raise** to the caller — capture
  failures as a status + safe, user-facing message.
- Add or update tests under `backend/tests/` for new behavior.

**Frontend**

- Strict TypeScript — no `any`, no `@ts-ignore`. Prefer precise types from
  `src/api/types.ts`.
- Data fetching via TanStack Query hooks in `src/hooks/`.
- Reuse the accessible UI primitives in `src/components/ui/` (Button, Modal,
  Menu, Tabs, Toast, etc.); preserve keyboard support and ARIA attributes.
- Render Markdown only through `MarkdownView` (raw HTML stays disabled).
- Every data view should have loading, empty, and error states.

## Commit & PR guidance

- Write small, focused commits with concise, descriptive messages.
- Exclude unrelated files from commits.
- In the PR description, note what changed and how you verified it (the checks
  above), and update the README/docs if behavior changed.

## Reporting security issues

See [SECURITY.md](./SECURITY.md). This is a prototype with no formal disclosure
process; if you extend it toward production, track security work against the
recommendations there.
