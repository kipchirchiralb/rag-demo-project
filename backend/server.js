// server.js
// Express backend that demonstrates Retrieval-Augmented Generation (RAG):
//   1. INGEST:  text -> chunks -> embeddings -> stored in a vector store
//   2. RETRIEVE: question -> embedding -> cosine similarity search -> top-k chunks
//   3. GENERATE: top-k chunks + question -> prompt -> Gemini -> grounded answer

import "dotenv/config";
import express from "express";
import cors from "cors";
import { embedText, embedBatch, generateAnswer } from "./gemini.js";
import {
  chunkText,
  addChunk,
  getAllDocuments,
  clearStore,
  similaritySearch,
  storeSize,
} from "./vectorStore.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));

// ---------- Ingestion ----------
// POST /api/documents  { text, source? }
// Chunks the text, embeds each chunk, and adds it to the vector store.
app.post("/api/documents", async (req, res) => {
  try {
    const { text, source } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ error: "text is required" });
    }

    const chunks = chunkText(text);
    if (chunks.length === 0) {
      return res.status(400).json({ error: "No usable text found after chunking" });
    }

    const vectors = await embedBatch(chunks, "RETRIEVAL_DOCUMENT");

    const added = chunks.map((chunkTextValue, i) =>
      addChunk(chunkTextValue, vectors[i], source || "pasted-text")
    );

    res.json({
      message: `Added ${added.length} chunk(s) to the knowledge base`,
      chunks: added.map(({ id, text, source }) => ({ id, text, source })),
      totalChunksInStore: storeSize(),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/documents - list everything currently stored (for the UI)
app.get("/api/documents", (_req, res) => {
  res.json({ documents: getAllDocuments(), totalChunksInStore: storeSize() });
});

// DELETE /api/documents - clear the knowledge base
app.delete("/api/documents", (_req, res) => {
  clearStore();
  res.json({ message: "Knowledge base cleared" });
});

// ---------- Retrieval + Generation ----------
// POST /api/query  { question, k? }
app.post("/api/query", async (req, res) => {
  try {
    const { question, k = 4 } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({ error: "question is required" });
    }
    if (storeSize() === 0) {
      return res.status(400).json({ error: "Knowledge base is empty. Add some documents first." });
    }

    // 1. Embed the question (note: RETRIEVAL_QUERY task type, distinct from
    //    RETRIEVAL_DOCUMENT used when embedding stored chunks).
    const queryVector = await embedText(question, "RETRIEVAL_QUERY");

    // 2. Retrieve the most relevant chunks from the vector store.
    const topChunks = similaritySearch(queryVector, k);

    // 3. Build a grounded prompt and ask Gemini to answer using only that context.
    const context = topChunks
      .map((c, i) => `[Source ${i + 1}] ${c.text}`)
      .join("\n\n");

    const prompt = `You are a helpful assistant answering questions using ONLY the context provided below.
If the answer is not contained in the context, say you don't have enough information — do not make things up.
Cite sources inline using [Source N] notation where relevant.

Context:
${context}

Question: ${question}

Answer:`;

    const answer = await generateAnswer(prompt);

    res.json({ answer, sources: topChunks, prompt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", chunksInStore: storeSize() });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`RAG demo backend listening on http://localhost:${PORT}`);
});
