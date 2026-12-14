# AnswerDesk: Multilingual RAG Support Assistant

Ask questions about your own manuals, FAQs and policies in **English, Hindi or Marathi** and get answers grounded in those documents.

![AnswerDesk chat screen](docs/screenshot.png)

## Features
- PDF, DOCX, TXT and Markdown ingestion with structure-aware chunking and metadata
- Incremental re-indexing: content hashes mean only changed chunks are embedded again
- Hybrid (dense + keyword) search, reranking and follow-up query rewriting
- Safe "not found" reply when the documents do not cover a question
- Optional source and page citations (`SHOW_SOURCES=true`)
- Streaming answers over Server-Sent Events, with stop, regenerate and copy
- One Pinecone namespace per workspace, JWT sessions, hashed passwords, login lockout

**Stack:** Python, FastAPI, LangChain, Pinecone, SQLite, React, TypeScript, Vite

## Architecture
```mermaid
flowchart LR
  UI[React app] -->|JWT, REST and SSE| API[FastAPI]
  API --> DB[(SQLite: users, chunk IDs)]
  API -->|embed, hybrid search, rerank| PC[(Pinecone)]
  API -->|grounded prompt| LLM[OpenAI-compatible LLM]
```

## Run locally
Needs Python 3.10+, Node.js 18+, a [Pinecone](https://app.pinecone.io) key and an LLM key ([Groq](https://console.groq.com/keys) by default).

Backend (Git Bash on Windows; on Linux or macOS use `source venv/bin/activate`):
```bash
cd backend
python -m venv venv
source venv/Scripts/activate
pip install -r requirements.txt
cp .env.example .env    # add your keys and a JWT_SECRET
uvicorn app.main:app --reload --port 8000
```
Frontend, in a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Open http://localhost:5173, sign up and upload `sample_docs/refund_policy.txt`.

## API
Interactive docs: http://localhost:8000/docs

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Get a token (valid 8 hours) |
| GET, POST | `/api/documents` | List or upload documents |
| DELETE | `/api/documents/{name}` | Remove a document |
| POST | `/api/chat` | Stream an answer |

## Tests
```bash
cd backend
pip install -r requirements-dev.txt
pytest -q
```

## Limitations
- Scanned PDFs need OCR first
- One login per workspace
- Login lockout is held in memory, per server process
- Production use needs HTTPS, request rate limits and closed registration
