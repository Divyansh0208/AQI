import { useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthProvider";
import { api } from "../lib/api";

// Stage 7 replaces this. For now: proves login -> JWT -> FastAPI -> Supabase works.
export default function Dashboard() {
  const { session } = useAuth();
  const [out, setOut] = useState("");
  async function check() {
    try { setOut(JSON.stringify(await api("/api/tracker/summary"), null, 2)); }
    catch (e) { setOut("Error: " + e.message); }
  }
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-8">
      <p className="eyebrow text-forest/60">Signed in as {session?.user.email}</p>
      <h1 className="font-serif text-4xl">Backend check</h1>
      <div className="flex gap-3">
        <button onClick={check} className="rounded-full bg-coral px-6 py-3 font-medium text-forest">Call /api/tracker/summary</button>
        <button onClick={() => supabase.auth.signOut()} className="rounded-full border border-forest/30 px-6 py-3">Sign out</button>
      </div>
      <pre className="overflow-x-auto rounded-2xl bg-forest p-5 text-sm text-canvas">{out || "…"}</pre>
    </main>
  );
}
