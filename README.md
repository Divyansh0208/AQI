# Urban Air Quality Assistant

<div align="center">

[![Ask DeepWiki](https://deepwiki.com/badge.svg)](https://deepwiki.com/Divyansh0208/AQI)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=flat&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat&logo=vite&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-3D_UI-000000?style=flat&logo=threedotjs&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Auth_&_DB-3FCF8E?style=flat&logo=supabase&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-openai/gpt--oss--120b-F55036?style=flat)

**A GenAI-powered web application helping families and communities navigate severe winter smog and urban air pollution with live AQI data, personalized daily action plans, and habit tracking.**

[Features](#-features) • [Tech Stack](#-tech-stack) • [Project Structure](#-project-structure) • [Local Setup](#-local-setup) • [Deployment](#-deployment)

</div>

---

## ✨ Features

* **Live Air Quality Dashboard:** Real-time US/EU AQI, PM2.5, PM10, and pollutant breakdowns powered by the Open-Meteo Air Quality & Geocoding APIs—100% live data with zero mock fallbacks.
* **Interactive 3D Atmospheric UI:** Purposeful 3D motion built with React Three Fiber, Three.js (`AqiOrb3D`, `Horizon3D`, `GoogleMap3DExplorer`), and Framer Motion, strictly following a 60 / 30 / 10 color system.
* **Household Profiles:** Authenticated user profiles backed by Supabase storing city/coordinates, family age groups, health sensitivities, and commute habits.
* **Personalized GenAI Action Plans:** Powered by Groq (`openai/gpt-oss-120b`), generating tailored daily routines, indoor air quality hacks, and low-emission swaps with explicit health and environmental impact notes.
* **Daily Action Tracker (`/app/tracker`):** Log completed actions, track current and best streaks, inspect a 30-day activity heatmap, review category breakdowns, manage 60-day history, and view estimated CO₂ saved.

---

## 🎨 Visual System (60 / 30 / 10 Rule)

| Role | Share | Color | Hex | Usage |
| :--- | :---: | :--- | :--- | :--- |
| **Major** | 60% | Warm Off-White | `#F8FAF9` | Primary canvas & whitespace |
| **Minor** | 30% | Deep Forest Green | `#1B4332` | Cards, navigation, structure & typography |
| **Accent** | 10% | Electric Coral-Orange | `#FF5A36` | Primary CTAs, live AQI alerts & highlights |

---

## 🛠 Tech Stack

* **Backend:** Python, FastAPI, Pydantic, Uvicorn, `httpx`, `groq` Python SDK
* **Frontend:** React (Vite), Tailwind CSS, React Three Fiber / Three.js, Framer Motion
* **Database & Auth:** Supabase (PostgreSQL + Row-Level Security + Email/Password Auth)
* **Live Data:** Open-Meteo Air Quality API (`/v1/air-quality`) & Geocoding API (no API key required)
* **GenAI:** Groq API (`openai/gpt-oss-120b`, fallback `openai/gpt-oss-20b`)

---

## 📂 Project Structure

```text
AQI/
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI entry point & CORS config
│   │   ├── config.py               # Environment settings & Groq model defaults
│   │   ├── deps.py                 # Supabase auth & client dependencies
│   │   ├── schemas.py              # Pydantic request/response models
│   │   ├── routers/
│   │   │   ├── air.py              # Live AQI & geocoding endpoints
│   │   │   ├── maps.py             # Map & location helpers
│   │   │   ├── profile.py          # Household profile CRUD
│   │   │   ├── recommendations.py  # Groq daily plan generation
│   │   │   └── tracker.py          # Daily logs, streaks & /api/tracker/history
│   │   └── services/
│   │       ├── groq_service.py     # Structured JSON prompt & Groq client
│   │       ├── openmeteo.py        # Open-Meteo API integration
│   │       └── streaks.py          # Streak & impact calculation logic
│   ├── tests/
│   │   └── test_openmeteo.py       # Unit tests for Open-Meteo service
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── auth/                   # AuthProvider (Supabase session state)
│   │   ├── components/             # AqiOrb3D, Horizon3D, SuggestionsFeed, AppShell, etc.
│   │   ├── hooks/                  # useCity
│   │   ├── lib/                    # api.js, aqi.js, supabase.js, motion.js, webgl.js
│   │   └── pages/                  # Landing, Auth, Dashboard, Profile, Tracker
│   ├── vite.config.js              # Dev server & FastAPI proxy config
│   ├── package.json
│   └── .env.example
├── supabase/
│   └── schema.sql                  # PostgreSQL tables & RLS policies
├── package.json                    # Root dev scripts
└── README.md
```

---

## 🚀 Local Setup

### 1. Prerequisites
* Python 3.11+
* Node.js 18+
* A [Supabase](https://supabase.com/) project
* A [Groq](https://console.groq.com/) API key

### 2. Clone & Configure Database
```bash
git clone https://github.com/Divyansh0208/AQI.git
cd AQI
```
Open your Supabase project's **SQL Editor** and run the contents of `supabase/schema.sql` to create the required tables and Row-Level Security policies.

### 3. Configure Environment Variables
Copy the example templates and fill in your credentials:

**`backend/.env`** (from `backend/.env.example`)
```env
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your_supabase_service_or_anon_key
```

**`frontend/.env`** (from `frontend/.env.example`)
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 4. Install Dependencies & Run

**Terminal 1 — FastAPI Backend**
```bash
cd backend
python -m venv .venv
# Activate venv: .venv\Scripts\activate (Windows) or source .venv/bin/activate (macOS/Linux)
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

**Terminal 2 — React Frontend (from repo root)**
```bash
npm install
cd frontend && npm install && cd ..
npm run dev
```

### 5. Verify Everything Works
* Open **`http://localhost:3000`** in your browser.
* Check **`http://localhost:3000/health`** — it should return `{"ok": true}`, confirming Vite is proxying requests to FastAPI.

---

## 🧪 Running Tests

```bash
# Backend tests
cd backend
pytest

# Frontend AQI utility tests
node --test frontend/src/lib/aqi.test.mjs
```

---

## ☁️ Deployment

1. **Backend (Render / Railway):**
   * Root directory: `backend`
   * Build command: `pip install -r requirements.txt`
   * Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   * Add all `backend/.env` variables in the platform dashboard and update CORS origins in `backend/app/main.py` to include your live frontend domain.
2. **Frontend (Vercel / Netlify / Render Static Site):**
   * Root directory: `frontend`
   * Build command: `npm run build`
   * Publish directory: `dist`
   * Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and your deployed backend API URL in the host's environment variables.
3. **Supabase Auth:**
   * In **Supabase → Authentication → URL Configuration**, add your live frontend URL to **Site URL** and **Redirect URLs**.

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).
