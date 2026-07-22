# CourtVault AI — Backend

FastAPI service that stores basketball documents, extracts text, and calls
OpenAI to power the assistant. Secrets never leave this process.

## Layout

```
backend/
├── app/
│   ├── main.py              FastAPI app factory + startup
│   ├── config.py            Pydantic settings (loads .env)
│   ├── database.py          SQLAlchemy 2 engine, Session, Base
│   ├── models/              SQLAlchemy ORM models
│   ├── schemas/             Pydantic request/response schemas
│   ├── routers/             Thin HTTP routers
│   └── services/            Business logic
├── storage/
│   ├── uploads/             Original uploaded documents (gitignored)
│   └── generated/           AI/service outputs (gitignored)
├── tests/
├── requirements.txt
└── .env.example
```

## Run

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

## Test

```bash
pytest
```
