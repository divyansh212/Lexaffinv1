# Lexaffin v2 — AI Legal, Tax & Financial Assistant

Lexaffin is an AI-powered assistant for **legal, tax, financial, and compliance** queries — with a default focus on Indian jurisdiction. This is a full RAG upgrade of the original Lexaffin: it now reads your own documents, persists chats per user, and grounds every answer in retrieved sources.

## What changed from the original Lexaffin

| Original | v2 |
|---|---|
| Hugging Face Inference API + Mistral-7B (manual [INST] templating, single-page) | **HF Router** + Llama-3.3-70B-Instruct (OpenAI-compatible, multi-provider failover) |
| Single-page, stateless chat | **Persistent chats** + per-user history sidebar |
| No documents | **RAG over PDFs / text / URLs / stock tickers** |
| No auth | **Supabase Auth** (email + password) with row-level security |
| No safety on output | Finance/legal-only **guardrail** + auto market-risk **disclaimer** |
| No analysis | Automatic **red-flag forensic analyzer** on every ingested doc |
| Legal + Tax | Now: **Legal + Tax + Financial + Compliance** (broader Indian scope) |

The navy-and-gold visual design, Playfair Display + DM Sans typography, suggestion cards, loading-dot animations, and overall feel are preserved exactly. The chat page now sits inside an optional history sidebar; everything else (auth, ingest) is new but styled to match.

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│  Browser (Next.js — preserves Lexaffin's UI)                 │
│  /, /login, /signup, /chat, /ingest                          │
└─────────────────┬────────────────────────────────────────────┘
                  │  Supabase JWT (Bearer)
                  ▼
┌──────────────────────────────────────────────────────────────┐
│  Next.js API routes (Node runtime)                           │
│  /api/chat          → guardrail → retrieve → HF Router → persist │
│  /api/ingest/*      → forward to worker                      │
│  /api/chats, /api/sources → DB reads                         │
└────┬───────────────────────────────────────┬─────────────────┘
     │ X-Worker-Secret                       │ service-role
     ▼                                       ▼
┌────────────────────────────┐    ┌──────────────────────────┐
│  FastAPI worker (Python)   │    │  Supabase                │
│  • Local BGE embeddings    │    │  • Auth (email/pwd)      │
│  • PDF / URL / ticker      │◀──▶│  • Postgres + pgvector   │
│  • Red-flag analyzer       │    │  • RLS on every table    │
└────────────────────────────┘    └──────────────────────────┘
```

Two services. Two `.env` files. Deploy frontend to **Vercel**, worker to **Fly.io / Railway / Render** — anywhere with Python.

## Project layout

```
lexaffin/
├── frontend/                       # Next.js 14 (App Router)
│   ├── app/
│   │   ├── page.tsx                # Landing (preserved design)
│   │   ├── login/page.tsx          # Sign in
│   │   ├── signup/page.tsx         # Create account
│   │   ├── chat/page.tsx           # Chat UI (preserved + sidebar + citations)
│   │   ├── ingest/page.tsx         # Document ingestion + sources list
│   │   └── api/
│   │       ├── chat/route.ts       # Full RAG pipeline
│   │       ├── chats/[…]           # List / get / delete
│   │       ├── ingest/{pdf,text,url,ticker}/route.ts
│   │       └── sources/[…]
│   ├── lib/
│   │   ├── supabase-browser.ts     # Browser auth client
│   │   ├── supabase-server.ts      # Service-role + JWT verify
│   │   ├── llm.ts                 # HF Router chat client
│   │   ├── worker.ts               # Worker fetch wrapper
│   │   ├── prompts.ts              # System prompt + guardrail
│   │   └── api.ts                  # React-facing API helpers
│   └── ...
├── backend/                        # FastAPI worker
│   └── app/
│       ├── main.py                 # Entry + lifespan (loads BGE)
│       ├── core/                   # config, prompts, auth (shared-secret)
│       ├── db/supabase_client.py
│       ├── services/
│       │   ├── embedder.py         # bge-small-en-v1.5 (local, 384-dim)
│       │   ├── llm.py              # HF Router (red-flag analysis)
│       │   ├── analyzer.py
│       │   └── ingester.py         # chunk + extract + store + analyze
│       ├── routers/worker.py       # /worker/* endpoints
│       └── schemas/api.py
├── supabase/migrations/001_init.sql
├── .env.example                    # for backend
├── frontend/.env.local.example
└── README.md
```

## Setup

### Prerequisites
- Python 3.11+
- Node.js 20+
- Supabase project ([free](https://supabase.com))
- Hugging Face token ([huggingface.co/settings/tokens](https://huggingface.co/settings/tokens)) — Read scope is enough

### 1. Supabase
1. Create a project on supabase.com.
2. SQL editor → paste `supabase/migrations/001_init.sql` → run.
3. Project Settings → API: copy URL, anon key, service-role key.
4. Authentication → Providers → Email: **disable "Confirm email"** for local dev (lets you sign in right after signup).

### 2. Generate a worker secret
```bash
openssl rand -hex 32
```
Use the same value for `WORKER_SECRET` in both `.env` files.

### 3. Backend (FastAPI worker)
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

cp ../.env.example ../.env       # then edit ../.env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

First start downloads `BAAI/bge-small-en-v1.5` (~130 MB) into `~/.cache/huggingface`.

### 4. Frontend (Next.js)
```bash
cd frontend
npm install
cp .env.local.example .env.local   # then edit .env.local
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000), create an account, ingest a doc, ask a question.

## Usage

1. **Sign up** at `/signup` → email + password.
2. **Ingest** at `/ingest`:
   - PDF: drop a contract, 10-K, or filing
   - Text: paste markdown or a clause
   - URL: SEC EDGAR, RBI/SEBI/MCA pages, news articles
   - Ticker: `AAPL`, `INFY.NS`, `RELIANCE.NS`, `TSLA`
3. Watch for the 🚩 red-flag indicator. Expand to see what the analyzer found.
4. **Chat** at `/chat`. Every answer that uses your documents shows a "sources" expander with snippets and similarity scores. Investment/tax-advice answers auto-attach the market-risk disclaimer.

## Configuration

Backend `.env`:

| Variable | Default | Purpose |
|---|---|---|
| `HF_TOKEN` | — | Hugging Face Inference token (required) |
| `HF_MODEL` | `meta-llama/Llama-3.3-70B-Instruct` | Main chat model. Swap for Qwen2.5-72B etc. |
| `EMBED_MODEL_NAME` | `BAAI/bge-small-en-v1.5` | Local embedder |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | 512 / 50 (words) | Chunker tuning |
| `WORKER_SECRET` | — | Shared with Next.js; required |

Frontend `.env.local`:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser auth |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only DB access |
| `HF_TOKEN` / `HF_MODEL` | HF Router chat completions from Next.js |
| `WORKER_URL` / `WORKER_SECRET` | Calls to FastAPI worker |
| `TOP_K_RETRIEVAL` | How many chunks per question (default 5) |

## Deployment

**Frontend → Vercel:**
- Set all `frontend/.env.local` vars as Vercel env vars (mark service-role + worker-secret as server-only)
- `WORKER_URL` must point to your deployed worker (e.g., `https://lexaffin-worker.fly.dev`)

**Worker → Fly.io / Railway / Render:**
- Dockerize or use buildpacks
- Set all backend `.env` vars
- Expose port 8000
- First boot will download the BGE model — give it a 512 MB+ instance

## Security notes

- `SUPABASE_SERVICE_ROLE_KEY` is **server-only**. It's used in Next.js API routes (Node runtime) and the FastAPI worker. Never imported into a "use client" file.
- The worker is **never** called directly by the browser. Next.js mediates every call and attaches `X-Worker-Secret`.
- Every database table has **row-level security**. Even if the service-role key leaked, RLS policies enforce per-user isolation when the anon key is used.
- The chat route verifies the Supabase JWT before doing anything, including reading from the DB.

## Disclaimer

Lexaffin provides general informational guidance, not personalized legal, tax, or financial advice. It is not a substitute for a licensed lawyer, Chartered Accountant, or SEBI-registered advisor. Investments in securities are subject to market risks — read all scheme-related documents carefully.
