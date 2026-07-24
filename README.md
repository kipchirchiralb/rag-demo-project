# RAG Demo — Express + React + Gemini (free API)

A minimal, fully working Retrieval-Augmented Generation (RAG) app:

- **Backend**: Node/Express. Chunks pasted text, embeds each chunk with Gemini's
  `gemini-embedding-001` model, stores vectors in memory, and answers questions by
  retrieving the most similar chunks (cosine similarity) and feeding them to
  `gemini-3.1-flash-lite` as grounding context.
- **Frontend**: React (Vite). Lets you add text to the knowledge base and ask
  questions, showing the retrieved chunks and their similarity scores alongside
  the generated answer.

```
rag-demo/
  backend/
    server.js        # Express routes: /api/documents, /api/query
    gemini.js         # Calls Gemini embedContent + generateContent REST endpoints
    vectorStore.js     # In-memory chunking + cosine similarity search
    .env.example
    package.json
  frontend/
    src/App.jsx        # UI: knowledge base panel + query panel + pipeline trace
    src/App.css
    src/index.css
    package.json
    vite.config.js     # Proxies /api to the backend during dev
```

## 1. Get a free Gemini API key

Go to https://aistudio.google.com/apikey and create a key (Google AI Studio's
free tier is generous enough for this demo).

## 2. Set up the backend

```bash
cd backend
npm install
cp .env.example .env
# edit .env and paste your GEMINI_API_KEY
npm start
```

The server runs on `http://localhost:3001`.

## 3. Set up the frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## 4. Try it out

1. Paste a chunk of text into the "Knowledge base" panel (an article, some
   notes, documentation, anything) and click **Add to knowledge base**. You can
   add several separate pieces of text — each gets chunked and embedded
   independently.
2. Type a question in the "Ask a question" panel that relates to what you
   pasted, and click **Ask**.
3. The app will:
   - Embed your question with Gemini (`RETRIEVAL_QUERY` task type)
   - Run cosine similarity search against the stored chunk embeddings
     (`RETRIEVAL_DOCUMENT` task type) to find the top 4 most relevant chunks
   - Build a prompt containing only those chunks as context
   - Ask `gemini-1.5-flash` to answer using only that context, citing
     `[Source N]` where relevant
4. The UI shows the generated answer plus the exact retrieved chunks and their
   similarity scores, so you can see *why* the model answered the way it did.

Try asking something the pasted text doesn't cover — the prompt instructs
Gemini to say it doesn't have enough information rather than guessing, which
is a core point of RAG (grounding answers in retrieved evidence).

## How this maps to "real" RAG

This demo intentionally keeps things simple so the mechanics are visible:

| This demo | Production equivalent |
|---|---|
| In-memory array + cosine similarity (`vectorStore.js`) | Pinecone, Chroma, pgvector, Weaviate, Qdrant, etc. |
| Fixed-size character chunking with overlap | Semantic/structural chunking (by heading, sentence, token count) |
| Chunks re-embedded on every server restart (nothing persisted) | Persisted vector DB with incremental indexing |
| Single free-tier Gemini key, sequential embedding calls | Batched embedding calls, rate limiting, retries |

The retrieval → augmentation → generation flow itself, however, is the same
pattern used in production RAG systems.

## Notes

- Gemini's free tier has rate limits; if you add a lot of text at once the
  sequential embedding calls in `embedBatch` may take a few seconds or hit a
  rate limit — that's expected for a demo.
- The vector store is in-memory only, so it resets whenever the backend
  restarts.
# rag-demo
