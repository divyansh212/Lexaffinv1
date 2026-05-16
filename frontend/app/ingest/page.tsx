"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Landmark, ArrowLeft, FileText, Globe, TrendingUp, Type,
  AlertTriangle, Trash2, BookOpen, MessageSquare,
} from "lucide-react";

import { createSupabaseBrowser } from "@/lib/supabase-browser";
import {
  ingestText, ingestUrl, ingestTicker, ingestPdf,
  listSources, deleteSource,
  type IngestResponse, type SourceRow,
} from "@/lib/api";

type Mode = "pdf" | "text" | "url" | "ticker";

const MODES: Array<{ id: Mode; label: string; icon: any; tag: string }> = [
  { id: "pdf",    label: "PDF Upload",    icon: FileText,   tag: "Document" },
  { id: "text",   label: "Text / Markdown", icon: Type,     tag: "Paste" },
  { id: "url",    label: "URL Scrape",    icon: Globe,      tag: "Web" },
  { id: "ticker", label: "Stock Ticker",  icon: TrendingUp, tag: "Market" },
];

export default function IngestPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowser();

  const [authed, setAuthed] = useState<boolean | null>(null);
  const [mode, setMode] = useState<Mode>("pdf");
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<IngestResponse | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) router.push("/login");
      else setAuthed(true);
    });
  }, [supabase, router]);

  useEffect(() => { if (authed) refresh(); }, [authed]);

  async function refresh() {
    try {
      const data = await listSources();
      setSources(data.sources);
    } catch (e) { console.warn(e); }
  }

  async function runIngest(p: Promise<IngestResponse>) {
    setLoading(true); setError(null); setLastResult(null);
    try {
      const r = await p;
      setLastResult(r);
      refresh();
    } catch (e: any) {
      setError(e.message || "Ingestion failed");
    } finally {
      setLoading(false);
    }
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this source and all its chunks?")) return;
    try { await deleteSource(id); refresh(); } catch (e) { console.warn(e); }
  }

  if (authed === null) {
    return <div className="h-screen flex items-center justify-center text-sm" style={{ color: "#7a6e5e", background: "#0a0e1a" }}>Loading…</div>;
  }
  if (!authed) return null;

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#0a0e1a" }}>
      {/* Header */}
      <header className="flex items-center justify-between px-5 md:px-8 py-4 border-b" style={{ borderColor: "rgba(212,168,83,0.15)", background: "#0d1220" }}>
        <Link href="/chat" className="flex items-center gap-2 text-sm hover:text-cream transition-colors" style={{ color: "#7a6e5e" }}>
          <ArrowLeft size={15} />
          <span>Back to chat</span>
        </Link>
        <div className="flex items-center gap-2">
          <Landmark size={16} style={{ color: "#c49a3c" }} strokeWidth={1.5} />
          <span className="text-base tracking-[0.2em]" style={{ fontFamily: "'Playfair Display', serif", color: "#e8d5b0" }}>
            LEXAFFIN
          </span>
        </div>
        <Link href="/chat" className="flex items-center gap-1.5 text-xs hover:text-cream transition-colors" style={{ color: "#7a6e5e" }}>
          <MessageSquare size={13} />
          <span className="hidden sm:inline">Chat</span>
        </Link>
      </header>

      {/* Title block */}
      <div className="px-6 md:px-12 pt-12 pb-6 max-w-5xl mx-auto w-full">
        <h1 className="text-3xl md:text-4xl mb-2" style={{ fontFamily: "'Playfair Display', serif", color: "#e8d5b0" }}>
          Ingest documents
        </h1>
        <p className="text-sm font-light" style={{ color: "#7a6e5e" }}>
          Add contracts, filings, news, or ticker snapshots to your knowledge base.
          Lexaffin will ground every chat response in these sources and flag suspicious elements automatically.
        </p>
      </div>

      {/* Mode tabs */}
      <div className="px-6 md:px-12 max-w-5xl mx-auto w-full">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {MODES.map(({ id, label, icon: Icon, tag }) => {
            const active = id === mode;
            return (
              <button
                key={id}
                onClick={() => { setMode(id); setLastResult(null); setError(null); }}
                className="flex items-start gap-3 p-4 text-left border transition-all"
                style={{
                  borderColor: active ? "rgba(212,168,83,0.6)" : "rgba(212,168,83,0.2)",
                  background: active ? "rgba(212,168,83,0.08)" : "rgba(212,168,83,0.03)",
                }}
              >
                <div
                  className="mt-0.5 flex-shrink-0 w-8 h-8 flex items-center justify-center border"
                  style={{ borderColor: "rgba(212,168,83,0.3)" }}
                >
                  <Icon size={15} strokeWidth={1.5} style={{ color: "#c49a3c" }} />
                </div>
                <div>
                  <span className="text-xs tracking-wider uppercase mb-1 block" style={{ color: "#c49a3c" }}>{tag}</span>
                  <span className="text-sm font-light" style={{ color: active ? "#e8d5b0" : "#c8bfa8" }}>
                    {label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Form */}
      <div className="px-6 md:px-12 py-8 max-w-5xl mx-auto w-full grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="p-6 border" style={{ borderColor: "rgba(212,168,83,0.2)", background: "rgba(212,168,83,0.03)" }}>
          {mode === "pdf"    && <PdfForm    onSubmit={(f, t) => runIngest(ingestPdf(f, t))} disabled={loading} />}
          {mode === "text"   && <TextForm   onSubmit={(text, title) => runIngest(ingestText(text, title))} disabled={loading} />}
          {mode === "url"    && <UrlForm    onSubmit={(url, title) => runIngest(ingestUrl(url, title))} disabled={loading} />}
          {mode === "ticker" && <TickerForm onSubmit={(t) => runIngest(ingestTicker(t))} disabled={loading} />}

          {loading && (
            <p className="mt-4 text-xs font-light" style={{ color: "#7a6e5e" }}>
              Chunking, embedding, storing, and running red-flag analysis…
            </p>
          )}
          {error && (
            <div className="mt-4 p-3 text-xs border" style={{ borderColor: "rgba(239,68,68,0.3)", color: "#fca5a5", background: "rgba(239,68,68,0.05)" }}>
              {error}
            </div>
          )}
          {lastResult && (
            <div className="mt-4 p-3 text-xs border" style={{ borderColor: "rgba(212,168,83,0.3)", background: "rgba(212,168,83,0.06)" }}>
              <p style={{ color: "#e8d5b0" }}>
                ✓ Ingested <strong>{lastResult.title}</strong> — {lastResult.chunks_ingested} chunks
                <span style={{ color: "#7a6e5e" }}> ({lastResult.domain})</span>
              </p>
              {lastResult.flagged && (
                <p className="mt-2" style={{ color: "#fbbf24" }}>
                  🚩 {lastResult.flags.length} red flag{lastResult.flags.length > 1 ? "s" : ""} detected — see source list
                </p>
              )}
            </div>
          )}
        </div>

        {/* Sources list */}
        <aside className="p-5 border h-fit lg:sticky lg:top-6" style={{ borderColor: "rgba(212,168,83,0.2)", background: "rgba(212,168,83,0.03)" }}>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs tracking-wider uppercase" style={{ color: "#c49a3c" }}>
              <BookOpen size={11} className="inline mr-1.5" />
              Your sources
            </h2>
            <span className="text-xs font-light" style={{ color: "#7a6e5e" }}>{sources.length}</span>
          </div>

          {sources.length === 0 ? (
            <p className="text-xs font-light" style={{ color: "#5a5040" }}>
              No sources ingested yet. Try a PDF upload or a ticker like AAPL.
            </p>
          ) : (
            <ul className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {sources.map((s) => (
                <li key={s.id} className="p-2.5 text-xs" style={{ border: "1px solid rgba(212,168,83,0.15)", background: "rgba(212,168,83,0.02)" }}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate" style={{ color: "#e8d5b0" }}>
                        {s.flagged && "🚩 "}{s.title}
                      </p>
                      <p className="mt-0.5 text-[10px] uppercase tracking-wider" style={{ color: "#7a6e5e" }}>
                        {s.source_type} · {s.domain} · {s.chunk_count} chunks
                      </p>
                    </div>
                    <button
                      onClick={() => onDelete(s.id)}
                      className="flex-shrink-0 transition-colors hover:text-red-400"
                      style={{ color: "#5a5040" }}
                      aria-label="Delete source"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  {s.flagged && s.suspicious_flags?.length > 0 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer flex items-center gap-1.5 text-[10px] uppercase tracking-wider" style={{ color: "#fbbf24" }}>
                        <AlertTriangle size={10} />
                        {s.suspicious_flags.length} flag{s.suspicious_flags.length > 1 ? "s" : ""}
                      </summary>
                      <ul className="mt-2 space-y-1.5">
                        {s.suspicious_flags.map((f, i) => (
                          <li key={i} className="p-1.5" style={{ background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.15)" }}>
                            <p className="font-medium" style={{ color: "#fbbf24" }}>
                              {sevIcon(f.severity)} {f.category}
                              <span className="ml-1 text-[10px] uppercase tracking-wider" style={{ color: "#7a6e5e" }}>
                                {f.severity} · {f.domain}
                              </span>
                            </p>
                            {f.evidence && <p className="mt-0.5 italic" style={{ color: "#a89878" }}>"{f.evidence}"</p>}
                            {f.note && <p className="mt-0.5" style={{ color: "#c8bfa8" }}>{f.note}</p>}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}

function sevIcon(s: string) {
  return ({ high: "🔴", medium: "🟠", low: "🟡" } as Record<string, string>)[s] || "⚪";
}

// ----------------- sub-forms -----------------

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs uppercase tracking-wider mb-2" style={{ color: "#c49a3c" }}>{children}</label>;
}

function lexInput(extra: React.CSSProperties = {}): React.CSSProperties {
  return {
    borderColor: "rgba(212,168,83,0.25)",
    background: "rgba(212,168,83,0.02)",
    color: "#e8d5b0",
    ...extra,
  };
}

function SubmitButton({ disabled, children }: { disabled: boolean; children: React.ReactNode }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="px-6 py-2.5 text-sm font-medium tracking-wide transition-all gold-glow-btn disabled:opacity-40"
      style={{ background: "#e8d5b0", color: "#0a0e1a" }}
    >
      {children}
    </button>
  );
}

function PdfForm({ onSubmit, disabled }: { onSubmit: (f: File, t: string) => void; disabled: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (file) onSubmit(file, title); }}>
      <div>
        <FieldLabel>PDF file</FieldLabel>
        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => {
            const f = e.target.files?.[0] || null;
            setFile(f);
            if (f && !title) setTitle(f.name.replace(/\.pdf$/i, ""));
          }}
          className="block w-full text-xs font-light"
          style={{ color: "#c8bfa8" }}
        />
      </div>
      <div>
        <FieldLabel>Title</FieldLabel>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
          style={lexInput()}
        />
      </div>
      <SubmitButton disabled={!file || !title || disabled}>Ingest PDF</SubmitButton>
    </form>
  );
}

function TextForm({ onSubmit, disabled }: { onSubmit: (text: string, title: string) => void; disabled: boolean }) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(text, title); }}>
      <div>
        <FieldLabel>Title</FieldLabel>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
          style={lexInput()}
        />
      </div>
      <div>
        <FieldLabel>Text / Markdown</FieldLabel>
        <textarea
          required
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={10}
          className="w-full bg-transparent outline-none text-xs font-mono leading-relaxed px-3 py-2 border transition-all focus:border-gold-300"
          style={lexInput()}
          placeholder="Paste contract text, filing excerpt, or notes…"
        />
      </div>
      <SubmitButton disabled={!text || !title || disabled}>Ingest text</SubmitButton>
    </form>
  );
}

function UrlForm({ onSubmit, disabled }: { onSubmit: (url: string, title?: string) => void; disabled: boolean }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(url, title || undefined); }}>
      <div>
        <FieldLabel>URL</FieldLabel>
        <input
          required
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.sec.gov/Archives/edgar/data/..."
          className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
          style={lexInput()}
        />
        <p className="mt-1.5 text-[10px] font-light" style={{ color: "#5a5040" }}>
          SEC EDGAR filings, news articles, MCA notifications, RBI circulars. Some sites block scraping.
        </p>
      </div>
      <div>
        <FieldLabel>Title (optional — page title used if blank)</FieldLabel>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
          style={lexInput()}
        />
      </div>
      <SubmitButton disabled={!url || disabled}>Fetch & ingest</SubmitButton>
    </form>
  );
}

function TickerForm({ onSubmit, disabled }: { onSubmit: (t: string) => void; disabled: boolean }) {
  const [ticker, setTicker] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onSubmit(ticker); }}>
      <div>
        <FieldLabel>Stock ticker</FieldLabel>
        <input
          required
          value={ticker}
          onChange={(e) => setTicker(e.target.value.toUpperCase())}
          placeholder="AAPL, TSLA, RELIANCE.NS, INFY.NS"
          className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
          style={lexInput()}
        />
        <p className="mt-1.5 text-[10px] font-light leading-relaxed" style={{ color: "#5a5040" }}>
          Pulls fundamentals (P/E, margins, ratios), financial statements, and recent news via yfinance.
          For Indian tickers append <span style={{ color: "#c49a3c" }}>.NS</span> (NSE) or{" "}
          <span style={{ color: "#c49a3c" }}>.BO</span> (BSE).
        </p>
      </div>
      <SubmitButton disabled={!ticker || disabled}>Fetch & ingest</SubmitButton>
    </form>
  );
}
