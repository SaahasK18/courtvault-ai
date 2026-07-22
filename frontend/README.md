# CourtVault AI — Frontend

React + TypeScript + Vite single-page app for the CourtVault AI vault. It talks
to the backend only over the `/api` HTTP surface; the OpenAI key stays on the
server and never reaches the browser.

See the [root README](../README.md) for the full product overview, architecture
diagrams, and end-to-end setup.

## Stack

- React 19 + TypeScript (strict) · Vite
- Tailwind CSS v4
- TanStack Query · React Router · Axios
- react-dropzone · react-markdown + remark-gfm · lucide-react
- oxlint

## Setup

```bash
npm install
cp .env.example .env      # VITE_API_BASE_URL defaults to http://localhost:8000
```

## Scripts

```bash
npm run dev       # start the Vite dev server (http://localhost:5173)
npm run build     # tsc -b && vite production build
npm run preview   # preview the production build
npm run lint      # oxlint
npx tsc -b        # strict TypeScript type-check
```

## Environment variables

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Base URL of the backend API |

Only non-secret, `VITE_`-prefixed values belong here — Vite inlines them into
the client bundle, so never put API keys or tokens in this file.

## Structure

```
src/
├── api/           Axios client + typed endpoint wrappers
├── components/    UI primitives (ui/), documents/, folders/, shell/
├── hooks/         TanStack Query hooks
├── lib/           env, query client, formatting helpers
└── pages/         Dashboard, Documents, DocumentDetail, Favorites, NotFound
```
