// vectorStore.js
// A tiny in-memory vector store. In a production RAG system you'd swap this
// for something like Pinecone, Chroma, pgvector, Weaviate, etc. The logic
// (chunk -> embed -> store -> cosine similarity search) stays the same.

let store = []; // [{ id, text, source, vector }]
let nextId = 1;

/**
 * Split a long piece of text into overlapping chunks.
 * Overlap helps avoid losing context that straddles a chunk boundary.
 */
export function chunkText(text, chunkSize = 500, overlap = 80) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const chunks = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(start + chunkSize, cleaned.length);
    chunks.push(cleaned.slice(start, end).trim());
    if (end === cleaned.length) break;
    start = end - overlap;
  }
  return chunks.filter(Boolean);
}

export function addChunk(text, vector, source) {
  const item = { id: nextId++, text, vector, source };
  store.push(item);
  return item;
}

export function getAllDocuments() {
  // Don't send raw vectors to the frontend, just metadata.
  return store.map(({ id, text, source }) => ({ id, text, source }));
}

export function clearStore() {
  store = [];
  nextId = 1;
}

function cosineSimilarity(a, b) {
  let dot = 0,
    normA = 0,
    normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Retrieval step: find the top-k most similar chunks to the query vector.
 */
export function similaritySearch(queryVector, k = 4) {
  const scored = store.map((item) => ({
    ...item,
    score: cosineSimilarity(queryVector, item.vector),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k).map(({ id, text, source, score }) => ({
    id,
    text,
    source,
    score: Number(score.toFixed(4)),
  }));
}

export function storeSize() {
  return store.length;
}
