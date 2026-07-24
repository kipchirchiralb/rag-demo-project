// gemini.js
// Thin wrapper around Google's Gemini REST API (free tier via AI Studio API key).
// Docs: https://ai.google.dev/gemini-api/docs

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || "text-embedding-004";
const GENERATION_MODEL = process.env.GENERATION_MODEL || "gemini-1.5-flash";

function getApiKey() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY is not set. Copy backend/.env.example to backend/.env and add your key."
    );
  }
  return key;
}

/**
 * Embed a single piece of text into a vector using Gemini's embedding model.
 * taskType helps Gemini optimize the embedding for how it will be used:
 *  - "RETRIEVAL_DOCUMENT" for chunks you are storing
 *  - "RETRIEVAL_QUERY" for the user's question at search time
 */
export async function embedText(text, taskType = "RETRIEVAL_DOCUMENT") {
  const apiKey = getApiKey();
  const url = `${GEMINI_BASE}/models/${EMBEDDING_MODEL}:embedContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: { parts: [{ text }] },
      taskType,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini embedContent failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data.embedding.values; // array of floats
}

/**
 * Embed many texts (sequential to keep it simple and stay within free-tier rate limits).
 */
export async function embedBatch(texts, taskType = "RETRIEVAL_DOCUMENT") {
  const vectors = [];
  for (const text of texts) {
    vectors.push(await embedText(text, taskType));
  }
  return vectors;
}

/**
 * Ask Gemini to generate an answer, given a prompt that already contains
 * the retrieved context (this is the "Generation" half of RAG).
 */
export async function generateAnswer(prompt) {
  const apiKey = getApiKey();
  const url = `${GEMINI_BASE}/models/${GENERATION_MODEL}:generateContent?key=${apiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 1024,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini generateContent failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
  return text;
}
