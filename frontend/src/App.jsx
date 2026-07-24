import React, { useEffect, useState } from "react";
import "./App.css";

const STAGES = [
  { key: "ingest", label: "Ingest", group: "retrieve" },
  { key: "embed-doc", label: "Embed", group: "retrieve" },
  { key: "store", label: "Store", group: "retrieve" },
  { key: "embed-query", label: "Embed query", group: "retrieve" },
  { key: "retrieve", label: "Retrieve", group: "retrieve" },
  { key: "augment", label: "Augment prompt", group: "generate" },
  { key: "generate", label: "Generate", group: "generate" },
];

function PipelineTrace({ activeStage }) {
  return (
    <div className="pipeline">
      {STAGES.map((stage, i) => (
        <React.Fragment key={stage.key}>
          <div className={`pipeline-stage ${stage.group} ${activeStage === stage.key ? "active" : ""}`}>
            <div className="pipeline-dot" />
            <div className="pipeline-label">{stage.label}</div>
          </div>
          {i < STAGES.length - 1 && <div className="pipeline-arrow">→</div>}
        </React.Fragment>
      ))}
    </div>
  );
}

export default function App() {
  const [docText, setDocText] = useState("");
  const [documents, setDocuments] = useState([]);
  const [addingDoc, setAddingDoc] = useState(false);
  const [docError, setDocError] = useState(null);

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState(null);
  const [sources, setSources] = useState([]);
  const [asking, setAsking] = useState(false);
  const [queryError, setQueryError] = useState(null);

  const [activeStage, setActiveStage] = useState(null);

  useEffect(() => {
    refreshDocuments();
  }, []);

  async function refreshDocuments() {
    try {
      const res = await fetch("/api/documents");
      const data = await res.json();
      setDocuments(data.documents || []);
    } catch (e) {
      // Backend probably isn't running yet; ignore on initial load.
    }
  }

  async function handleAddDocument() {
    if (!docText.trim()) return;
    setDocError(null);
    setAddingDoc(true);
    setActiveStage("ingest");
    try {
      await tick();
      setActiveStage("embed-doc");
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: docText, source: "pasted-text" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add document");
      setActiveStage("store");
      await tick();
      setDocText("");
      await refreshDocuments();
    } catch (e) {
      setDocError(e.message);
    } finally {
      setAddingDoc(false);
      setActiveStage(null);
    }
  }

  async function handleClear() {
    await fetch("/api/documents", { method: "DELETE" });
    setDocuments([]);
    setAnswer(null);
    setSources([]);
  }

  async function handleAsk() {
    if (!question.trim()) return;
    setQueryError(null);
    setAnswer(null);
    setSources([]);
    setAsking(true);
    try {
      setActiveStage("embed-query");
      await tick();
      setActiveStage("retrieve");
      const res = await fetch("/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });
      setActiveStage("augment");
      await tick();
      setActiveStage("generate");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Query failed");
      setAnswer(data.answer);
      setSources(data.sources || []);
    } catch (e) {
      setQueryError(e.message);
    } finally {
      setAsking(false);
      setActiveStage(null);
    }
  }

  return (
    <div className="app">
      <header className="header">
        <div className="eyebrow">Express · React · Gemini</div>
        <h1 className="title">RAG Demo</h1>
        <p className="subtitle">
          Add source text to the knowledge base, then ask a question. Each answer is
          generated only from the chunks retrieved by similarity search — watch the
          pipeline trace below to see retrieval and generation happen live.
        </p>
        <PipelineTrace activeStage={activeStage} />
      </header>

      <div className="grid">
        {/* Knowledge base panel */}
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              Knowledge base <span className="tag retrieve">store</span>
            </div>
            <div className="count">{documents.length} chunk{documents.length === 1 ? "" : "s"}</div>
          </div>

          <textarea
            rows={6}
            placeholder="Paste any text here — docs, notes, an article. It will be chunked and embedded."
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
          />
          <div className="row">
            <button className="btn primary" onClick={handleAddDocument} disabled={addingDoc || !docText.trim()}>
              {addingDoc ? "Embedding…" : "Add to knowledge base"}
            </button>
            {documents.length > 0 && (
              <button className="btn danger" onClick={handleClear}>Clear all</button>
            )}
          </div>
          {docError && <div className="error-box">{docError}</div>}

          {documents.length === 0 ? (
            <div className="empty-state">No documents yet. Add some text to get started.</div>
          ) : (
            <div className="chunk-list">
              {documents.map((d) => (
                <div className="chunk" key={d.id}>
                  <div className="chunk-meta">
                    <span>chunk #{d.id}</span>
                    <span>{d.source}</span>
                  </div>
                  {d.text.length > 220 ? d.text.slice(0, 220) + "…" : d.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Query panel */}
        <div className="panel">
          <div className="panel-header">
            <div className="panel-title">
              Ask a question <span className="tag generate">generate</span>
            </div>
          </div>

          <div className="row" style={{ marginTop: 0 }}>
            <input
              className="text-input"
              placeholder="What does the knowledge base say about…?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAsk()}
            />
            <button className="btn primary" onClick={handleAsk} disabled={asking || !question.trim()}>
              {asking ? <span className="spinner" /> : "Ask"}
            </button>
          </div>
          {queryError && <div className="error-box">{queryError}</div>}

          {answer && (
            <>
              <div className="answer-box">{answer}</div>
              <div className="sources">
                <div className="sources-title">Retrieved sources (by similarity)</div>
                {sources.map((s, i) => (
                  <div className="source-item" key={s.id}>
                    <div className="source-meta">
                      <span>[Source {i + 1}] chunk #{s.id}</span>
                      <span>similarity {s.score}</span>
                    </div>
                    {s.text}
                    <div className="score-bar-track">
                      <div className="score-bar-fill" style={{ width: `${Math.max(0, s.score) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {!answer && !asking && (
            <div className="hint">
              Answers are grounded only in retrieved chunks — if the knowledge base
              doesn't contain the answer, Gemini is instructed to say so rather than
              guess.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function tick(ms = 350) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
