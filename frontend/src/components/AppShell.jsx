import { Link, NavLink, Outlet } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../auth/AuthProvider";

const tab = ({ isActive }) =>
  `rounded-md px-3 py-2 text-sm transition-colors duration-[120ms] ${isActive ? "bg-forest text-canvas" : "text-forest/80 hover:bg-forest/10"}`;

export default function AppShell() {
  const { session } = useAuth();
  return (
    <div className="min-h-dvh bg-canvas font-sans text-forest">
      <header className="border-b border-forest/15">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
          <Link to="/" className="font-serif text-lg">Urban Air</Link>
          <nav aria-label="App" className="flex gap-1">
            <NavLink end to="/app" className={tab}>Today</NavLink>
            <NavLink to="/app/tracker" className={tab}>Tracker</NavLink>
            <NavLink to="/app/profile" className={tab}>Profile</NavLink>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden max-w-[14rem] truncate text-forest/70 sm:inline">{session?.user.email}</span>
            <button onClick={() => supabase.auth.signOut()} className="rounded-md px-3 py-2 transition-colors duration-[120ms] hover:bg-forest/10">Sign out</button>
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
