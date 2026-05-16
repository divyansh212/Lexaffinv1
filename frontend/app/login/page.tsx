"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Landmark, ArrowLeft } from "lucide-react";

import { createSupabaseBrowser } from "@/lib/supabase-browser";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createSupabaseBrowser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) setError(error.message);
    else router.push("/chat");
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#0a0e1a" }}>
      <header className="flex items-center justify-between px-5 md:px-8 py-4 border-b" style={{ borderColor: "rgba(212,168,83,0.15)", background: "#0d1220" }}>
        <Link href="/" className="flex items-center gap-2 text-sm hover:text-cream transition-colors" style={{ color: "#7a6e5e" }}>
          <ArrowLeft size={15} />
          <span>Home</span>
        </Link>
        <div className="flex items-center gap-2">
          <Landmark size={16} style={{ color: "#c49a3c" }} strokeWidth={1.5} />
          <span className="text-base tracking-[0.2em]" style={{ fontFamily: "'Playfair Display', serif", color: "#e8d5b0" }}>
            LEXAFFIN
          </span>
        </div>
        <div className="w-12" />
      </header>

      <main className="flex-1 flex items-center justify-center px-6">
        <div className="w-full max-w-md animate-fade-up">
          <div className="text-center mb-8">
            <h1 className="text-3xl md:text-4xl mb-2" style={{ fontFamily: "'Playfair Display', serif", color: "#e8d5b0" }}>
              Welcome back
            </h1>
            <p className="text-sm font-light" style={{ color: "#7a6e5e" }}>
              Sign in to your Lexaffin account
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4 p-6 border" style={{ borderColor: "rgba(212,168,83,0.2)", background: "rgba(212,168,83,0.03)" }}>
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2" style={{ color: "#c49a3c" }}>Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
                style={{
                  borderColor: "rgba(212,168,83,0.25)",
                  background: "rgba(212,168,83,0.02)",
                  color: "#e8d5b0",
                }}
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider mb-2" style={{ color: "#c49a3c" }}>Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-transparent outline-none text-sm font-light px-3 py-2 border transition-all focus:border-gold-300"
                style={{
                  borderColor: "rgba(212,168,83,0.25)",
                  background: "rgba(212,168,83,0.02)",
                  color: "#e8d5b0",
                }}
              />
            </div>
            {error && <p className="text-xs" style={{ color: "#ef4444" }}>{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 text-sm font-medium tracking-wide transition-all gold-glow-btn disabled:opacity-50"
              style={{ background: "#e8d5b0", color: "#0a0e1a" }}
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="text-center mt-6 text-sm font-light" style={{ color: "#7a6e5e" }}>
            New here?{" "}
            <Link href="/signup" className="underline transition-colors hover:text-cream" style={{ color: "#c49a3c" }}>
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
