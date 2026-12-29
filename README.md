# CLARIVO

> **Don't just watch. Understand everything.**
>
> AI-Powered Video Intelligence, Multi-Video Research & Adaptive Learning Platform.

CLARIVO transforms passive YouTube watching into active, evidence-backed knowledge discovery. Paste any YouTube video to extract its timestamped transcript, index semantic chunks in a persistent vector database, ask grounded questions with verified citations, explore an interactive knowledge graph, run multi-video agentic research, and reinforce mastery with quizzes and SM-2 spaced-repetition flashcards.

---

## Key Capabilities

- **YouTube Ingestion Pipeline**: Supports `youtube.com/watch`, `youtu.be`, Shorts, and embedded URLs with duplicate detection, metadata extraction (YouTube Data API v3 with oEmbed fallback), transcript cleaning, timestamp-aware chunking, parent-document windows, embedding generation, and persistent ChromaDB indexing.
- **Advanced Hybrid RAG Engine**: Query rewriting, multi-query expansion, hybrid vector + BM25 search fused with Reciprocal Rank Fusion (RRF), timestamp proximity boosting (Live Context Mode), contextual compression, self-reflective retry checks, tenant-scoped caching, and strict citation verification.
- **Watch & Ask (Live Context Mode)**: 3-pane synchronized workspace with embedded YouTube player, searchable timestamped transcript, grounded Markdown RAG chat, verified citation cards, and 9 summary modes (including hierarchical map-reduce for long transcripts).
- **Multi-Video Research & Comparison Studio**: Cross-video synthesis with source attribution, side-by-side comparison reports, and a bounded **Agentic Research Assistant** with auditable tool-call execution traces.
- **Interactive Knowledge Graph (`Explore`)**: Automatic concept, prerequisite, and relationship extraction rendered with React Flow (`@xyflow/react`) and inspectable source timestamps.
- **Adaptive Learning Studio**: MCQ quiz generator with weak-topic tracking, SM-2 spaced-repetition flashcards, smart notes, multi-mode explanations (`beginner`, `analogy`, `technical`, `step_by_step`), and grounded two-speaker podcast script generation.
- **RAG Evaluation & Analytics**: Real database metrics for dashboard activity, retrieval relevance, latency, cache hit rate, citation verification, and query-level evaluation traces.
- **Security by Design**: JWT authentication with bcrypt hashing, strict server-side user isolation across every route and vector metadata query, CORS controls, rate limiting, and prompt-injection sanitization for untrusted transcript content.

---

## System Architecture

```mermaid
flowchart LR
    U[Next.js 15 Frontend] -->|JWT REST API| API[FastAPI Backend]
    API --> AUTH[Auth & Tenant Isolation]
    API --> ING[Background Video Ingestion]
    ING --> YT[YouTube Metadata & Transcript API]
    ING --> CHK[Timestamp-Aware Chunker]
    CHK --> DB[(PostgreSQL / SQLite)]
    CHK --> EMB[Gemini Embeddings]
    EMB --> VDB[(ChromaDB Persistent)]

    API --> RAG[Hybrid RAG Engine]
    RAG --> VDB
    RAG --> BM25[BM25 Keyword Index]
    RAG --> GEM[Google Gemini via LangChain]
    RAG --> CIT[Citation Verifier & Telemetry]
```

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Zustand, TanStack Query, React Markdown, Recharts, React Flow (`@xyflow/react`) |
| **Backend** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, Alembic |
| **AI & RAG** | Google Gemini API, LangChain Core, `langchain-google-genai`, ChromaDB, `rank-bm25`, Reciprocal Rank Fusion (RRF) |
| **Database & Infra** | PostgreSQL (Supabase-ready) with zero-config SQLite local dev fallback, Redis (optional), Docker Compose |
| **Deployment** | Vercel (frontend), Render with persistent disk (backend), Supabase (PostgreSQL) |

---

## Project Structure

```text
Clarivo/
├── backend/
│   ├── app/
│   │   ├── api/routes/         # auth, videos, chat, summaries, research, concepts, learning, library, podcasts, analytics
│   │   ├── core/               # config, security, logging, exceptions, rate_limit
│   │   ├── database/           # SQLAlchemy engine & session management
│   │   ├── models/             # Normalized relational models (25 tables)
│   │   ├── prompts/            # Prompt-injection-safe templates
│   │   ├── schemas/            # Pydantic request/response contracts
│   │   ├── services/           # Ingestion, chunking, embeddings, ChromaDB, hybrid RAG, summaries, graph, learning, agent, podcast
│   │   └── main.py             # FastAPI entrypoint
│   ├── migrations/             # Alembic configuration & initial migration
│   ├── tests/                  # Automated unit tests
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/                # Landing, login, signup, dashboard, watch, library, explore, research, learning, saved, analytics, settings
│   │   ├── components/         # AppShell, ClarivoLogo, EditorialUI, CitationCard, Providers
│   │   ├── services/           # Typed API client
│   │   ├── store/              # Zustand auth store
│   │   └── types/              # Shared TypeScript interfaces
│   ├── Dockerfile
│   └── vercel.json
├── docker-compose.yml
├── render.yaml
└── .env.example
```

---

## Local Development

### Prerequisites
- **Python 3.11+** (core backend helper syntax is also Python 3.9+ compatible)
- **Node.js 20+** and `npm`
- **Google Gemini API Key** (`GEMINI_API_KEY`) for AI synthesis and embeddings

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Add GEMINI_API_KEY (and optionally DATABASE_URL, YOUTUBE_API_KEY) to backend/.env

python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend Setup

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open `http://localhost:3000`.

### 3. Docker Compose (Full Stack)

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

---

## Environment Variables

See `.env.example` for the complete list. Key variables:

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | Yes (prod) | Strong random secret for JWT signing |
| `DATABASE_URL` | Yes | PostgreSQL URL (`postgresql://...`) or SQLite local default |
| `GEMINI_API_KEY` | For AI | Google Gemini API key for chat, summaries, quizzes, graph, research |
| `YOUTUBE_API_KEY` | Optional | Enriches YouTube metadata (falls back to oEmbed automatically) |
| `CHROMA_PERSIST_DIRECTORY` | Yes | Persistent directory path for ChromaDB |
| `REDIS_URL` | Optional | Managed Redis URL for distributed caching |
| `TTS_PROVIDER` | Optional | Set to `elevenlabs` or `openai` with matching key to enable podcast audio synthesis |

---

## Testing

```bash
cd backend
python3 -m unittest discover -s tests -v
```

---

## Deployment

- **Frontend (Vercel)**: Import `frontend/` directory, set `NEXT_PUBLIC_API_URL` to your deployed backend URL (e.g. `https://clarivo-api.onrender.com/api/v1`), and deploy.
- **Backend (Render)**: Use the included `render.yaml` Blueprint. It provisions a persistent disk mounted at `/var/data/chroma` so ChromaDB embeddings survive restarts. Set `DATABASE_URL` (Supabase PostgreSQL), `GEMINI_API_KEY`, and `CORS_ORIGINS`.

---

## Known Limitations / Honest Integration Notes

- **AI Podcast Audio Synthesis**: Script generation (two-speaker Maya & Devon format) is fully implemented. Audio file rendering requires configuring `TTS_PROVIDER` with `ELEVENLABS_API_KEY` or `OPENAI_API_KEY`; otherwise the UI honestly reports that credentials are not configured.
- **External API Runtime**: This workspace environment did not have Node.js or third-party Python packages pre-installed, so full live integration tests against YouTube, Gemini, and `next build` must be run after installing `requirements.txt` and `npm install` with valid API keys.
