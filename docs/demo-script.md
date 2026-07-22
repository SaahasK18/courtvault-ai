# CourtVault AI — Demo Script

A ~5–7 minute walkthrough that shows the full ingest → analyze → explore loop.
It works **with or without** an OpenAI API key: with `AI_ENABLED=false` (the
default in `.env.example`) the app uses a deterministic offline fallback, so the
narration below still applies — the AI text is just a placeholder.

## 0. Prep (before the demo)

```bash
# Terminal 1 — backend
cd backend
source .venv/bin/activate
cp .env.example .env            # for real AI output: set OPENAI_API_KEY + AI_ENABLED=true
uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend
cd frontend
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. Confirm the health indicator shows the backend is
reachable. Have 2–3 sample documents ready (a scouting report PDF, a game plan
DOCX, and a `.txt` or `.md` note). To demo a clean onboarding state, reset first:

```bash
# Optional: wipe local data for a fresh dashboard
rm -f backend/storage/courtvault.db
rm -rf backend/storage/uploads/* backend/storage/generated/*
```

## 1. Dashboard & onboarding (30s)

- Land on the **Dashboard**. With an empty vault, point out the **onboarding
  empty state** that explains the flow: upload → OpenAI extracts & structures →
  review summary & intelligence → search/organize.
- Note the stat tiles and quick links (they populate as documents are added).

## 2. Upload with live progress (60–90s)

- Click **Upload** and **drag-and-drop** your sample files (or click to select
  multiple).
- Call out the supported formats and max size messaging.
- Watch **per-file progress** and the status moving from *uploading* →
  *processing* → *completed*. Mention that a bad or duplicate file would get its
  own result without affecting the others (**partial success**).
- If you re-drop the same file, show the **duplicate** result (content-hash
  dedupe).

## 3. Document detail — the AI output (90s)

Open the scouting report and walk the tabs:

- **Summary** — concise AI summary, key takeaways, and metadata.
- **AI Markdown** — cleaned, structured Markdown (use the copy action). Note raw
  HTML is not executed.
- **Original Text** — the extracted source text (with a warning if extraction
  looked incomplete).
- **Intelligence** — category, tags, and entities: players, teams, coaches,
  competitions, basketball concepts.

> Remind the audience: **AI output is a drafting aid and should be reviewed by a
> human** before it informs real decisions.

## 4. Ask this document (90s)

- Open the **Ask** tab. Point out the **suggested questions** tailored to the
  document's category.
- Ask a grounded question, e.g. *"What defensive weaknesses are identified?"* —
  show the concise **answer** and the **supporting excerpts** pulled from the
  document.
- Ask something the document does **not** cover — show the explicit
  *"not found in this document"* response.
- Mention that answers use **only** this document's text (no outside knowledge)
  and that document contents are treated as **untrusted** (injection attempts in
  the file are ignored).

## 5. Organize & search (60s)

- Create a folder (e.g. "Opponents / Western Conference"), move the document into
  it, and show the **document counts** update.
- **Favorite** the document; open the **Favorites** page.
- Use the global **search** to find the document by a player name or concept from
  its extracted text/entities; show the matching **snippet** and filters.

## 6. Reprocess & delete (30s)

- From the document's overflow menu, show **Download original**, **Reprocess**
  (re-runs AI analysis), and **Delete** (with confirmation) — deletion removes the
  DB record, the original file, and the generated Markdown.

## 7. Wrap-up (30s)

- Return to the **Dashboard** to show updated totals, storage used, status
  counts, and documents-by-category.
- Close by summarizing the value: *upload any basketball document and get a
  searchable, structured, question-answerable knowledge base — with the AI key
  kept server-side and generated output meant for human review.*

## Talking points / FAQ

- **"Does it OCR scanned PDFs?"** No — image-only PDFs without a text layer fail
  extraction with a clear message. OCR is a production evolution item.
- **"Where does my data go?"** Locally into SQLite + the filesystem. When AI is
  enabled, document text is sent to the OpenAI API for analysis (with
  `store=False`, so OpenAI does not retain it).
- **"Is there login?"** No — this is a single-user local prototype with no
  authentication (see [SECURITY.md](../SECURITY.md)).
