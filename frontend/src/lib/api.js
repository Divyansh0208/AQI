import { supabase } from "./supabase";

const RAW_BASE = import.meta.env.VITE_API_URL || "";
const BASE = /^https?:\/\/(localhost|127\.0\.0\.1):8000\/?$/i.test(RAW_BASE) ? "" : RAW_BASE;

export async function api(path, { method = "GET", body } = {}) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Request failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}
