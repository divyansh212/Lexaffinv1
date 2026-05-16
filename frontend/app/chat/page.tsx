"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Send, Building2, FileText, ShieldCheck, GraduationCap,
  ArrowLeft, RefreshCw, Copy, Check, Landmark, BookOpen, LogOut, Database
} from "lucide-react";

import { createSupabaseBrowser } from "@/lib/supabase-browser";
import {
  sendChat, listChats, getMessages, deleteChat,
  type Citation, type ChatRow,
} from "@/lib/api";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Citation[];
  disclaimer_added?: boolean;
  rejected?: boolean;
}

const SUGGESTIONS = [
  { icon: Building2, text: "How to register a startup in India?", tag: "Formation" },
  { icon: FileText, text: "Draft a freelance services agreement", tag: "Contracts" },
  { icon: ShieldCheck, text: "GST compliance checklist for freelancers", tag: "Compliance" },
  { icon: GraduationCap, text: "Tax saving strategies under Section 80C", tag: "Tax" },
];

export default function ChatPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowser();

  // Auth
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  // Chat state
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);

  // History sidebar (optional, hidden on mobile)
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [activeChat, setActiveChat] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auth gate
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) {
        router.push("/login");
        setAuthed(false);
      } else {
        setAuthed(true);
        setEmail(data.user.email ?? null);
      }
    });
  }, [supabase, router]);

  // Load chat history when authed
  useEffect(() => {
    if (authed) refreshChats();
  }, [authed]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function refreshChats() {
    try {
      const data = await listChats();
      setChats(data.chats);
    } catch (e) {
      console.warn(e);
    }
  }

  async function loadChat(id: string) {
    setActiveChat(id);
    try {
      const data = await getMessages(id);
      setMessages(
        data.messages.map((m) => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
          sources: m.sources,
          disclaimer_added: m.disclaimer_added,
        }))
      );
    } catch (e) {
      console.warn(e);
    }
  }

  function newChat() {
    setActiveChat(null);
    setMessages([]);
    setInput("");
  }

  async function onDeleteChat(id: string) {
    if (!confirm("Delete this conversation?")) return;
    try {
      await deleteChat(id);
      if (activeChat === id) newChat();
      refreshChats();
    } catch (e) {
      console.warn(e);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/");
  }

  const handleSend = async (userText?: string) => {
    const text = (userText || input).trim();
    if (!text || loading) return;

    const newMessages: Message[] = [...messages, { role: "user", content: text }];
    setMessages(newMessages);
    setInput("");
    setLoading(true);
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    try {
      const data = await sendChat(text, activeChat);
      setActiveChat(data.chat_id);
      setMessages([
        ...newMessages,
        {
          role: "assistant",
          content: data.answer,
          sources: data.citations,
          disclaimer_added: data.disclaimer_added,
          rejected: data.rejected,
        },
      ]);
      refreshChats();
    } catch (e: any) {
      setMessages([
        ...newMessages,
        { role: "assistant", content: `⚠️ ${e.message || "Something went wrong."}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInput = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  };

  const copyMessage = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopied(idx);
    setTimeout(() => setCopied(null), 2000);
  };

  if (authed === null) {
    return <div className="h-screen flex items-center justify-center text-sm" style={{ color: "#7a6e5e", background: "#0a0e1a" }}>Loading…</div>;
  }
  if (!authed) return null;

  return (
    <div className="flex h-screen" style={{ background: "#0a0e1a" }}>
      {/* History sidebar (md+) */}
      <aside
        className="hidden md:flex flex-col w-64 border-r"
        style={{ borderColor: "rgba(212,168,83,0.15)", background: "#0b1018" }}
      >
        <div className="p-4 border-b" style={{ borderColor: "rgba(212,168,83,0.15)" }}>
          <button
            onClick={newChat}
            className="w-full text-xs tracking-wide px-3 py-2 border transition-all gold-glow-btn flex items-center justify-center gap-2"
            style={{
              borderColor: "rgba(212,168,83,0.6)",
              color: "#e8d5b0",
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            <RefreshCw size={12} />
            New chat
          </button>
          <Link
            href="/ingest"
            className="mt-2 w-full text-xs tracking-wide px-3 py-2 border transition-all flex items-center justify-center gap-2 hover:border-gold-300"
            style={{
              borderColor: "rgba(212,168,83,0.25)",
              color: "#c8bfa8",
              background: "rgba(212,168,83,0.03)",
            }}
          >
            <Database size={12} />
            Ingest documents
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          <p className="text-[10px] uppercase tracking-[0.2em] px-2 pt-2 pb-3" style={{ color: "#5a5040" }}>
            Recent
          </p>
          {chats.length === 0 ? (
            <p className="px-2 text-xs font-light" style={{ color: "#5a5040" }}>No conversations yet.</p>
          ) : (
            chats.map((c) => (
              <div
                key={c.id}
                onClick={() => loadChat(c.id)}
                className="group flex items-center justify-between gap-2 px-2 py-1.5 cursor-pointer transition-colors"
                style={{
                  background: activeChat === c.id ? "rgba(212,168,83,0.06)" : "transparent",
                  color: activeChat === c.id ? "#e8d5b0" : "#a89878",
                }}
              >
                <span className="text-xs font-light truncate">{c.title}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); onDeleteChat(c.id); }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity text-xs px-1"
                  style={{ color: "#5a5040" }}
                  aria-label="Delete conversation"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>

        <div className="p-3 border-t flex items-center justify-between text-xs" style={{ borderColor: "rgba(212,168,83,0.15)", color: "#7a6e5e" }}>
          <span className="truncate font-light">{email}</span>
          <button onClick={signOut} className="hover:text-cream" aria-label="Sign out">
            <LogOut size={12} />
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Header (preserved style) */}
        <header
          className="flex items-center justify-between px-5 md:px-8 py-4 border-b flex-shrink-0"
          style={{ borderColor: "rgba(212,168,83,0.15)", background: "#0d1220" }}
        >
          <Link href="/" className="flex items-center gap-2 text-sm transition-colors hover:text-cream" style={{ color: "#7a6e5e" }}>
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Back</span>
          </Link>

          <div className="flex items-center gap-2">
            <Landmark size={16} style={{ color: "#c49a3c" }} strokeWidth={1.5} />
            <span
              className="text-base tracking-[0.2em]"
              style={{ fontFamily: "'Playfair Display', serif", color: "#e8d5b0" }}
            >
              LEXAFFIN
            </span>
          </div>

          <button
            onClick={newChat}
            className="flex items-center gap-1.5 text-xs transition-colors hover:text-cream"
            style={{ color: "#7a6e5e" }}
          >
            <RefreshCw size={13} />
            <span className="hidden sm:inline">New chat</span>
          </button>
        </header>

        {/* Chat area */}
        <div className="flex-1 overflow-y-auto px-4 md:px-0">
          {messages.length === 0 ? (
            /* Empty state — preserved */
            <div className="max-w-2xl mx-auto pt-16 pb-8 px-4 animate-fade-up">
              <div className="text-center mb-10">
                <h2
                  className="text-3xl md:text-4xl font-medium mb-3"
                  style={{ fontFamily: "'Playfair Display', serif", color: "#e8d5b0" }}
                >
                  How can I help you today?
                </h2>
                <p className="text-sm font-light" style={{ color: "#7a6e5e" }}>
                  Legal, tax, and compliance guidance for Indian businesses & startups
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SUGGESTIONS.map(({ icon: Icon, text, tag }) => (
                  <button
                    key={text}
                    onClick={() => handleSend(text)}
                    className="flex items-start gap-3 p-4 text-left border transition-all group hover:border-gold-300"
                    style={{
                      borderColor: "rgba(212,168,83,0.2)",
                      background: "rgba(212,168,83,0.03)",
                    }}
                  >
                    <div
                      className="mt-0.5 flex-shrink-0 w-8 h-8 flex items-center justify-center border"
                      style={{ borderColor: "rgba(212,168,83,0.3)" }}
                    >
                      <Icon size={15} strokeWidth={1.5} style={{ color: "#c49a3c" }} />
                    </div>
                    <div>
                      <span className="text-xs tracking-wider uppercase mb-1 block" style={{ color: "#c49a3c" }}>
                        {tag}
                      </span>
                      <span className="text-sm font-light leading-snug" style={{ color: "#c8bfa8" }}>
                        {text}
                      </span>
                    </div>
                  </button>
                ))}
              </div>

              <p className="text-center text-xs mt-8" style={{ color: "#3a3228" }}>
                Not a substitute for licensed legal or CA advice. Consult a professional for critical decisions.
              </p>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto py-6 space-y-6 px-2">
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  {msg.role === "assistant" && (
                    <div
                      className="flex-shrink-0 w-8 h-8 flex items-center justify-center border mt-1"
                      style={{ borderColor: "rgba(212,168,83,0.4)", background: "rgba(212,168,83,0.06)" }}
                    >
                      <Landmark size={14} style={{ color: "#c49a3c" }} strokeWidth={1.5} />
                    </div>
                  )}

                  <div className={`max-w-[85%] ${msg.role === "user" ? "order-1" : ""}`}>
                    {msg.role === "user" ? (
                      <div
                        className="px-4 py-3 text-sm font-light leading-relaxed"
                        style={{
                          background: "rgba(212,168,83,0.12)",
                          border: "1px solid rgba(212,168,83,0.25)",
                          color: "#e8d5b0",
                        }}
                      >
                        {msg.content}
                      </div>
                    ) : (
                      <div className="group relative">
                        <div className="prose-lexaffin text-sm">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                        </div>

                        {/* Citations panel */}
                        {msg.sources && msg.sources.length > 0 && (
                          <details className="mt-3">
                            <summary
                              className="cursor-pointer text-xs tracking-wider uppercase flex items-center gap-1.5"
                              style={{ color: "#c49a3c" }}
                            >
                              <BookOpen size={11} />
                              {msg.sources.length} source{msg.sources.length > 1 ? "s" : ""}
                            </summary>
                            <ul className="mt-2 space-y-2">
                              {msg.sources.map((s, i) => (
                                <li
                                  key={i}
                                  className="p-2.5 text-xs"
                                  style={{
                                    border: "1px solid rgba(212,168,83,0.15)",
                                    background: "rgba(212,168,83,0.03)",
                                  }}
                                >
                                  <div className="flex items-center justify-between mb-1">
                                    <span className="font-medium" style={{ color: "#e8d5b0" }}>
                                      [{i + 1}] {s.source_title}
                                    </span>
                                    <span className="text-[10px] uppercase tracking-wider" style={{ color: "#7a6e5e" }}>
                                      {s.domain} · {s.similarity.toFixed(3)}
                                    </span>
                                  </div>
                                  <p className="font-light leading-relaxed" style={{ color: "#a89878" }}>
                                    {s.snippet}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}

                        {msg.disclaimer_added && (
                          <p className="mt-2 text-[10px] tracking-wider uppercase" style={{ color: "#c49a3c" }}>
                            ⚖ Market-risk disclaimer attached
                          </p>
                        )}

                        <button
                          onClick={() => copyMessage(msg.content, idx)}
                          className="absolute top-0 right-0 opacity-0 group-hover:opacity-100 transition-opacity p-1.5"
                          style={{ color: "#5a5040" }}
                          aria-label="Copy message"
                        >
                          {copied === idx ? <Check size={13} style={{ color: "#c49a3c" }} /> : <Copy size={13} />}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex gap-3 justify-start">
                  <div
                    className="flex-shrink-0 w-8 h-8 flex items-center justify-center border"
                    style={{ borderColor: "rgba(212,168,83,0.4)", background: "rgba(212,168,83,0.06)" }}
                  >
                    <Landmark size={14} style={{ color: "#c49a3c" }} strokeWidth={1.5} />
                  </div>
                  <div className="flex items-center gap-1.5 pt-2">
                    <span className="w-2 h-2 rounded-full dot-1" style={{ background: "#c49a3c" }} />
                    <span className="w-2 h-2 rounded-full dot-2" style={{ background: "#c49a3c" }} />
                    <span className="w-2 h-2 rounded-full dot-3" style={{ background: "#c49a3c" }} />
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {/* Input area — preserved */}
        <div
          className="flex-shrink-0 border-t px-4 md:px-0 py-4"
          style={{ borderColor: "rgba(212,168,83,0.15)", background: "#0d1220" }}
        >
          <div className="max-w-2xl mx-auto">
            <div
              className="flex items-end gap-3 border px-4 py-3 transition-all focus-within:border-gold-300"
              style={{
                borderColor: "rgba(212,168,83,0.25)",
                background: "rgba(212,168,83,0.04)",
              }}
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                onInput={handleInput}
                placeholder="Ask about company formation, GST, contracts, tax planning, stocks…"
                className="flex-1 bg-transparent resize-none outline-none text-sm font-light leading-relaxed placeholder:opacity-40"
                style={{
                  color: "#e8d5b0",
                  fontFamily: "'DM Sans', sans-serif",
                  minHeight: "24px",
                  maxHeight: "160px",
                }}
              />
              <button
                onClick={() => handleSend()}
                disabled={!input.trim() || loading}
                className="flex-shrink-0 w-8 h-8 flex items-center justify-center transition-all disabled:opacity-30 hover:scale-110"
                style={{ color: "#c49a3c" }}
              >
                <Send size={16} />
              </button>
            </div>
            <p className="text-center text-xs mt-2" style={{ color: "#3a3228" }}>
              Lexaffin provides guidance, not legal advice. Consult a licensed professional for critical decisions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
