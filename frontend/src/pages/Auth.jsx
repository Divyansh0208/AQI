import { useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { motion } from "motion/react";
import { supabase, supabaseReady } from "../lib/supabase";
import { useAuth } from "../auth/AuthProvider";

export default function Auth() {
  const { session } = useAuth();
  const [mode, setMode] = useState("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  if (session) return <Navigate to="/app" replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const fn = mode === "in" ? supabase.auth.signInWithPassword : supabase.auth.signUp;
    const { data, error } = await fn.call(supabase.auth, { email, password });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (mode === "up" && !data.session) setMsg("Check your email to confirm, then sign in.");
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-forest p-14 text-canvas lg:flex lg:flex-col lg:justify-between">
        <Link to="/" className="eyebrow text-canvas/70">Urban Air</Link>
        <div>
          <p className="eyebrow mb-6 text-coral">Live · Open-Meteo</p>
          <h1 className="font-serif text-6xl leading-[1.02] tracking-tight">
            Breathe smarter.<br /><em className="text-canvas/60">Starting today.</em>
          </h1>
        </div>
        <p className="max-w-xs text-sm text-canvas/60">Daily routines shaped by your city's real air and your household.</p>
      </section>
      <section className="flex items-center justify-center p-8">
        <motion.form onSubmit={submit} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-sm space-y-5">
          <p className="eyebrow text-forest/60">{mode === "in" ? "Welcome back" : "Create account"}</p>
          <h2 className="font-serif text-4xl">{mode === "in" ? "Sign in" : "Sign up"}</h2>
          {!supabaseReady && <p className="rounded-xl border border-coral/40 p-3 text-sm font-medium text-forest">Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env, then restart.</p>}
          <input type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-forest/20 bg-transparent px-4 py-3 outline-none focus:border-forest" />
          <input type="password" required minLength={6} placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-forest/20 bg-transparent px-4 py-3 outline-none focus:border-forest" />
          {msg && <p className="text-sm font-medium text-forest" role="alert">{msg}</p>}
          <button disabled={busy || !supabaseReady} className="w-full rounded-full bg-coral px-6 py-3.5 font-medium text-forest transition active:scale-[0.98] disabled:opacity-50">
            {busy ? "…" : mode === "in" ? "Sign in" : "Create account"}
          </button>
          <button type="button" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(""); }} className="text-sm text-forest/70 underline underline-offset-4">
            {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
          </button>
        </motion.form>
      </section>
    </main>
  );
}
