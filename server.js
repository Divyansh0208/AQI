import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";

const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_KEY = process.env.SUPABASE_KEY || "";

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const AQ_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const AQ_FIELDS =
  "us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone";

const SYSTEM_PROMPT = `You are an urban air-quality health advisor. Return ONLY a JSON object:
{"summary": str, "items": [{"key": str, "action": str, "category": "routine|indoor|travel|diet|other",
 "health_impact": str, "env_impact": str, "est_pm25_reduction_pct": number 0-100, "est_co2_kg_saved": number 0-50}]}
Rules:
- 5 to 6 items, ranked by impact for THIS household at THIS AQI.
- Use only the AQI/pollutant values provided. Do not invent readings.
- Every item must explain its direct health impact (name who in the household benefits) and its environmental impact.
- Cover low-emission routines, indoor air hacks and sustainable alternatives; respect the commute and lifestyle given.
- Give extra care for infants, seniors and listed sensitivities.
- No diagnoses, no medication advice. If AQI is high, say when to see a doctor in general terms only.
- est_* values are rough estimates; keep them conservative.
- "key" is a short snake_case slug.`;

// In-memory fallback store used when Supabase credentials are not configured.
const memoryStore = {
  profiles: new Map(),
  household: new Map(),
  recommendations: new Map(),
  trackerLogs: new Map(),
};

function getUserList(map, userId) {
  if (!map.has(userId)) map.set(userId, []);
  return map.get(userId);
}

async function fetchWithRetry(url, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }
  const error = new Error("Air-quality upstream unreachable");
  error.status = 502;
  error.cause = lastErr;
  throw error;
}

function usCategory(aqi) {
  if (aqi == null) return "Unknown";
  const bands = [
    [50, "Good"],
    [100, "Moderate"],
    [150, "Unhealthy for Sensitive Groups"],
    [200, "Unhealthy"],
    [300, "Very Unhealthy"],
  ];
  for (const [cap, name] of bands) {
    if (aqi <= cap) return name;
  }
  return "Hazardous";
}

async function geocodeCity(q, country) {
  const params = new URLSearchParams({ name: q, count: "6", language: "en" });
  if (country) params.set("countryCode", country.toUpperCase());
  const r = await fetchWithRetry(`${GEO_URL}?${params.toString()}`);
  if (!r.ok) {
    const err = new Error("Geocoding upstream error");
    err.status = 502;
    throw err;
  }
  const data = await r.json();
  return (data.results || []).map((x) => ({
    name: x.name,
    country: x.country ?? null,
    admin1: x.admin1 ?? null,
    lat: x.latitude,
    lon: x.longitude,
  }));
}

async function currentAir(lat, lon) {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: AQ_FIELDS,
  });
  const r = await fetchWithRetry(`${AQ_URL}?${params.toString()}`);
  if (!r.ok) {
    const err = new Error("Air-quality upstream error");
    err.status = 502;
    throw err;
  }
  const data = await r.json();
  const cur = data.current;
  if (!cur) {
    const err = new Error("No live data returned");
    err.status = 502;
    throw err;
  }
  const aqi = cur.us_aqi ?? null;
  return {
    lat,
    lon,
    time: cur.time,
    us_aqi: aqi,
    european_aqi: cur.european_aqi ?? null,
    pm2_5: cur.pm2_5 ?? null,
    pm10: cur.pm10 ?? null,
    carbon_monoxide: cur.carbon_monoxide ?? null,
    nitrogen_dioxide: cur.nitrogen_dioxide ?? null,
    sulphur_dioxide: cur.sulphur_dioxide ?? null,
    ozone: cur.ozone ?? null,
    us_category: usCategory(aqi),
  };
}

function serverTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function parseIsoDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatUtcDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

const DAY_MS = 24 * 60 * 60 * 1000;

function computeStreaks(isoDates, todayIso) {
  const unique = [...new Set(isoDates)].sort();
  if (!unique.length) return [0, 0];

  let longest = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    const diffDays = Math.round(
      (parseIsoDate(unique[i]) - parseIsoDate(unique[i - 1])) / DAY_MS
    );
    run = diffDays === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  const daySet = new Set(unique);
  let curMs = parseIsoDate(todayIso);
  if (!daySet.has(formatUtcDate(curMs))) {
    curMs -= DAY_MS;
  }
  let current = 0;
  while (daySet.has(formatUtcDate(curMs))) {
    current += 1;
    curMs -= DAY_MS;
  }
  return [current, longest];
}

async function generateGroqRecommendations(air, profile, members) {
  if (!GROQ_API_KEY) {
    const err = new Error("GROQ_API_KEY not set");
    err.status = 503;
    throw err;
  }
  const ctx = {
    city: profile.city ?? null,
    air: {
      us_aqi: air.us_aqi,
      us_category: air.us_category,
      european_aqi: air.european_aqi,
      pm2_5: air.pm2_5,
      pm10: air.pm10,
      nitrogen_dioxide: air.nitrogen_dioxide,
      ozone: air.ozone,
      sulphur_dioxide: air.sulphur_dioxide,
      carbon_monoxide: air.carbon_monoxide,
      time: air.time,
    },
    commute_mode: profile.commute_mode ?? null,
    lifestyle: profile.lifestyle ?? [],
    household_sensitivities: profile.sensitivities ?? [],
    members: members.map((m) => ({
      label: m.label,
      age_group: m.age_group,
      sensitivities: m.sensitivities ?? [],
    })),
  };

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(ctx) },
      ],
    }),
  });
  if (!res.ok) {
    const err = new Error(`Groq error (${res.status})`);
    err.status = 502;
    throw err;
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  try {
    const parsed = JSON.parse(content);
    if (!parsed || typeof parsed.summary !== "string" || !Array.isArray(parsed.items)) {
      throw new Error("Invalid shape");
    }
    return parsed;
  } catch {
    const err = new Error("Model returned invalid JSON, retry");
    err.status = 502;
    throw err;
  }
}

async function requireAuth(req, res, next) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) {
    return res.status(401).json({ detail: "Missing bearer token" });
  }
  const token = auth.slice(7);

  if (SUPABASE_URL && SUPABASE_KEY) {
    try {
      const db = createClient(SUPABASE_URL, SUPABASE_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await db.auth.getUser(token);
      if (error || !data?.user) {
        return res.status(401).json({ detail: "Invalid token" });
      }
      req.user = { id: data.user.id, db };
      return next();
    } catch {
      return res.status(401).json({ detail: "Invalid token" });
    }
  }

  // Fallback when Supabase is not configured: scope in-memory data by token hash.
  const id = crypto.createHash("sha256").update(token).digest("hex").slice(0, 16);
  req.user = { id, db: null };
  return next();
}

const app = express();
app.use(express.json());

const ALLOWED_HEATMAP_TYPES = new Set([
  "US_AQI",
  "UAQI_RED_GREEN",
  "UAQI_INDIGO_PERSIAN",
  "PM25_INDIGO_PERSIAN",
  "IND_CPCB",
]);

function getMapsApiKey() {
  return process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || "";
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/maps/config", (_req, res) => {
  res.json({ apiKey: getMapsApiKey() });
});

app.get("/api/air/heatmap/:mapType/:z/:x/:y", async (req, res, next) => {
  try {
    const apiKey = getMapsApiKey();
    if (!apiKey) {
      return res.status(503).json({ detail: "Google Maps API key not configured" });
    }
    const mapType = String(req.params.mapType || "US_AQI");
    if (!ALLOWED_HEATMAP_TYPES.has(mapType)) {
      return res.status(400).json({ detail: "Unsupported heatmap type" });
    }
    const z = Number.parseInt(req.params.z, 10);
    const x = Number.parseInt(req.params.x, 10);
    const y = Number.parseInt(req.params.y, 10);
    const maxTile = 1 << z;
    if (
      !Number.isInteger(z) ||
      z < 0 ||
      z > 16 ||
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      x >= maxTile ||
      y < 0 ||
      y >= maxTile
    ) {
      return res.status(400).json({ detail: "Invalid tile coordinates" });
    }

    const upstreamUrl = `https://airquality.googleapis.com/v1/mapTypes/${mapType}/heatmapTiles/${z}/${x}/${y}?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(upstreamUrl, {
      headers: {
        "X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio",
      },
    });

    if (upstream.status === 429) {
      return res.status(429).json({
        error: { status: "RESOURCE_EXHAUSTED", message: "Google Maps Air Quality quota reached" },
      });
    }
    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "");
      if (text.includes("RESOURCE_EXHAUSTED")) {
        return res.status(429).json({
          error: { status: "RESOURCE_EXHAUSTED", message: "Google Maps Air Quality quota reached" },
        });
      }
      return res.status(upstream.status).end();
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=900");
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

// --- Air quality routes ---
app.get("/api/air/geocode", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const country = req.query.country ? String(req.query.country).trim() : null;
    if (q.length < 2) {
      return res.status(422).json({ detail: "Query must be at least 2 characters" });
    }
    if (country && country.length !== 2) {
      return res.status(422).json({ detail: "Country must be a 2-letter code" });
    }
    const results = await geocodeCity(q, country);
    res.json(results);
  } catch (err) {
    next(err);
  }
});

app.get("/api/air/current", async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      return res.status(422).json({ detail: "Invalid latitude" });
    }
    if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
      return res.status(422).json({ detail: "Invalid longitude" });
    }
    const data = await currentAir(lat, lon);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// --- Profile & Household routes ---
app.get("/api/profile", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    if (db) {
      const { data, error } = await db.from("profiles").select("*").eq("user_id", id);
      if (error) throw error;
      return res.json(data?.[0] ?? null);
    }
    res.json(memoryStore.profiles.get(id) ?? null);
  } catch (err) {
    next(err);
  }
});

app.put("/api/profile", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const body = req.body || {};
    const row = {
      display_name: body.display_name ?? null,
      city: body.city ?? null,
      lat: body.lat ?? null,
      lon: body.lon ?? null,
      commute_mode: body.commute_mode ?? null,
      lifestyle: Array.isArray(body.lifestyle) ? body.lifestyle : [],
      sensitivities: Array.isArray(body.sensitivities) ? body.sensitivities : [],
      user_id: id,
      updated_at: new Date().toISOString(),
    };
    if (db) {
      const { data, error } = await db.from("profiles").upsert(row).select();
      if (error) throw error;
      return res.json(data?.[0] ?? row);
    }
    memoryStore.profiles.set(id, row);
    res.json(row);
  } catch (err) {
    next(err);
  }
});

app.get("/api/household", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    if (db) {
      const { data, error } = await db.from("household_members").select("*").eq("user_id", id);
      if (error) throw error;
      return res.json(data || []);
    }
    res.json(getUserList(memoryStore.household, id));
  } catch (err) {
    next(err);
  }
});

app.post("/api/household", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const body = req.body || {};
    const row = {
      label: String(body.label || ""),
      age_group: body.age_group || "adult",
      sensitivities: Array.isArray(body.sensitivities) ? body.sensitivities : [],
      user_id: id,
    };
    if (db) {
      const { data, error } = await db.from("household_members").insert(row).select();
      if (error) throw error;
      return res.status(201).json(data?.[0]);
    }
    const created = { id: crypto.randomUUID(), ...row };
    getUserList(memoryStore.household, id).push(created);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.put("/api/household/:memberId", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const { memberId } = req.params;
    const body = req.body || {};
    const patch = {
      label: String(body.label || ""),
      age_group: body.age_group || "adult",
      sensitivities: Array.isArray(body.sensitivities) ? body.sensitivities : [],
    };
    if (db) {
      const { data, error } = await db
        .from("household_members")
        .update(patch)
        .eq("id", memberId)
        .eq("user_id", id)
        .select();
      if (error) throw error;
      if (!data?.length) return res.status(404).json({ detail: "Member not found" });
      return res.json(data[0]);
    }
    const list = getUserList(memoryStore.household, id);
    const idx = list.findIndex((m) => m.id === memberId);
    if (idx === -1) return res.status(404).json({ detail: "Member not found" });
    list[idx] = { ...list[idx], ...patch };
    res.json(list[idx]);
  } catch (err) {
    next(err);
  }
});

app.delete("/api/household/:memberId", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const { memberId } = req.params;
    if (db) {
      const { error } = await db
        .from("household_members")
        .delete()
        .eq("id", memberId)
        .eq("user_id", id);
      if (error) throw error;
      return res.status(204).end();
    }
    const list = getUserList(memoryStore.household, id);
    const nextList = list.filter((m) => m.id !== memberId);
    memoryStore.household.set(id, nextList);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

// --- Recommendations routes ---
app.post("/api/recommendations/generate", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    let prof = null;
    let members = [];
    if (db) {
      const pRes = await db.from("profiles").select("*").eq("user_id", id);
      if (pRes.error) throw pRes.error;
      prof = pRes.data?.[0] ?? null;
      const mRes = await db.from("household_members").select("*").eq("user_id", id);
      if (mRes.error) throw mRes.error;
      members = mRes.data || [];
    } else {
      prof = memoryStore.profiles.get(id) ?? null;
      members = getUserList(memoryStore.household, id);
    }

    if (!prof || prof.lat == null || prof.lon == null) {
      return res.status(400).json({ detail: "Save a profile with a location first" });
    }
    const air = await currentAir(prof.lat, prof.lon);
    const payload = await generateGroqRecommendations(air, prof, members);
    const row = {
      user_id: id,
      aqi_us: air.us_aqi,
      pm25: air.pm2_5,
      payload,
    };

    let saved;
    if (db) {
      const { data, error } = await db.from("recommendations").insert(row).select();
      if (error) throw error;
      saved = data[0];
    } else {
      saved = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
      getUserList(memoryStore.recommendations, id).unshift(saved);
    }
    res.json({ id: saved.id, created_at: saved.created_at, air, ...payload });
  } catch (err) {
    next(err);
  }
});

app.get("/api/recommendations/latest", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    if (db) {
      const { data, error } = await db
        .from("recommendations")
        .select("*")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      return res.json(data?.[0] ?? null);
    }
    const list = getUserList(memoryStore.recommendations, id);
    res.json(list[0] ?? null);
  } catch (err) {
    next(err);
  }
});

app.get("/api/recommendations/history", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const limit = Math.min(Number(req.query.limit) || 20, 50);
    if (db) {
      const { data, error } = await db
        .from("recommendations")
        .select("id,aqi_us,pm25,created_at,payload")
        .eq("user_id", id)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return res.json(data || []);
    }
    res.json(getUserList(memoryStore.recommendations, id).slice(0, limit));
  } catch (err) {
    next(err);
  }
});

// --- Tracker routes ---
app.post("/api/tracker/log", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const body = req.body || {};
    const todayIso = serverTodayIso();
    const d = body.log_date || todayIso;
    const dayDiff = Math.abs(Math.round((parseIsoDate(d) - parseIsoDate(todayIso)) / DAY_MS));
    if (Number.isNaN(dayDiff) || dayDiff > 1) {
      return res.status(400).json({ detail: "log_date must be today (your local date)" });
    }
    const row = {
      user_id: id,
      log_date: d,
      action_key: String(body.action_key || ""),
      action_label: String(body.action_label || ""),
      category: body.category ?? null,
      est_pm25_avoided: Number(body.est_pm25_reduction_pct || 0),
      est_co2_kg_saved: Number(body.est_co2_kg_saved || 0),
      rec_id: body.rec_id ?? null,
    };
    if (db) {
      const { data, error } = await db
        .from("tracker_logs")
        .upsert(row, { onConflict: "user_id,log_date,action_key" })
        .select();
      if (error) throw error;
      return res.status(201).json(data?.[0] ?? row);
    }
    const list = getUserList(memoryStore.trackerLogs, id);
    const existingIdx = list.findIndex(
      (r) => r.log_date === d && r.action_key === row.action_key
    );
    if (existingIdx >= 0) {
      list[existingIdx] = { ...list[existingIdx], ...row };
      return res.status(201).json(list[existingIdx]);
    }
    const created = { id: crypto.randomUUID(), ...row };
    list.push(created);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.delete("/api/tracker/log/:logId", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const { logId } = req.params;
    if (db) {
      const { error } = await db
        .from("tracker_logs")
        .delete()
        .eq("id", logId)
        .eq("user_id", id);
      if (error) throw error;
      return res.status(204).end();
    }
    const list = getUserList(memoryStore.trackerLogs, id);
    memoryStore.trackerLogs.set(
      id,
      list.filter((r) => r.id !== logId)
    );
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

app.get("/api/tracker/today", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const d = req.query.day ? String(req.query.day) : serverTodayIso();
    if (db) {
      const { data, error } = await db
        .from("tracker_logs")
        .select("*")
        .eq("user_id", id)
        .eq("log_date", d);
      if (error) throw error;
      return res.json(data || []);
    }
    res.json(getUserList(memoryStore.trackerLogs, id).filter((r) => r.log_date === d));
  } catch (err) {
    next(err);
  }
});

app.get("/api/tracker/summary", requireAuth, async (req, res, next) => {
  try {
    const { id, db } = req.user;
    const t = req.query.today ? String(req.query.today) : serverTodayIso();
    let rows = [];
    if (db) {
      const { data, error } = await db
        .from("tracker_logs")
        .select("log_date,category,est_pm25_avoided,est_co2_kg_saved")
        .eq("user_id", id)
        .limit(5000);
      if (error) throw error;
      rows = data || [];
    } else {
      rows = getUserList(memoryStore.trackerLogs, id);
    }

    const dates = rows.map((r) => r.log_date);
    const [cur, best] = computeStreaks(dates, t);
    const perDay = new Map();
    const byCategory = {};
    let co2Total = 0;
    let pm25Total = 0;

    for (const r of rows) {
      perDay.set(r.log_date, (perDay.get(r.log_date) || 0) + 1);
      const cat = r.category || "other";
      byCategory[cat] = (byCategory[cat] || 0) + 1;
      co2Total += Number(r.est_co2_kg_saved || 0);
      pm25Total += Number(r.est_pm25_avoided || 0);
    }

    const n = rows.length;
    const todayMs = parseIsoDate(t);
    const last30 = [];
    for (let i = 29; i >= 0; i--) {
      const iso = formatUtcDate(todayMs - i * DAY_MS);
      last30.push({ date: iso, count: perDay.get(iso) || 0 });
    }

    res.json({
      current_streak: cur,
      longest_streak: best,
      total_actions: n,
      active_days: perDay.size,
      total_co2_kg_saved_est: Math.round(co2Total * 100) / 100,
      avg_pm25_reduction_pct_est: n ? Math.round((pm25Total / n) * 10) / 10 : 0,
      by_category: byCategory,
      last_30_days: last30,
      note: "Impact figures are model estimates, not measurements.",
    });
  } catch (err) {
    next(err);
  }
});

// Serve built frontend assets and SPA fallback
const distDir = path.join(__dirname, "frontend", "dist");
app.use(express.static(distDir));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ detail: "Not found" });
  }
  res.sendFile(path.join(distDir, "index.html"), (err) => {
    if (err) next(err);
  });
});

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  res.status(status).json({ detail: err.message || "Internal server error" });
});

app.listen(PORT, HOST, () => {
  console.log(`Urban Air Quality Assistant running on http://${HOST}:${PORT}`);
});
