# Sweety 2.0 – Blood Glucose Tracker

A modern, single-page healthcare blood glucose tracker with per-user accounts, real-time analytics, PDF/CSV reporting, **Sweety AI** summaries powered by Google Gemini, timezone-aware smart reminders, and **Firebase Web Push** notifications.

Built with **React 18 (Vite) + Node.js/Express + PostgreSQL**.

---

## Live Deployment

- **Frontend (Render Static Site):** `https://sweety-web-mrkj.onrender.com`
- **Backend (Render Web Service):** `https://sweety-api-awcd.onrender.com`
- **Health Check:** `https://sweety-api-awcd.onrender.com/api/health`
- **GitHub Repository:** `https://github.com/Mahesh2236/sweety-2.0`

---

## Features

### Core Glucose Tracking
- **Authentication & Isolation:** Register/login with `bcryptjs`-hashed passwords (cost 10) and 7-day JWT Bearer tokens. Every reading, report, reminder, and AI summary is strictly scoped to `req.user.id`.
- **Single-Page Healthcare Dashboard:** Clean desktop sidebar + responsive mobile slide-over drawer and bottom navigation bar with smooth scrolling and live scroll-spy highlighting.
- **Dashboard (`#dashboard`):**
  - Today's KPI cards: completion progress (`0/4`–`4/4` with progress bar), latest reading, and today's average & range.
  - **4-Slot Quick Entry Grid** for all four slots simultaneously: `Morning fasting`, `After breakfast`, `After lunch`, `After dinner`.
  - Pre-fills saved entries for any selected date; supports inline **Add**, **Update**, and **Delete** with clear, dismissible in-app validation alerts and red slot highlighting.
- **Strict Validation (Client + API + PostgreSQL Constraints):**
  - Whole number between **40 and 600 mg/dl** (`CHECK` constraint in DB + API validation).
  - One reading per slot per day (`UNIQUE (user_id, date, slot)`).
  - Maximum **4 readings per day**.
  - No future dates allowed.
  - Same validation enforced on both create and edit.
- **My Readings (`#readings`):**
  - Dedicated **Daily | Weekly** report dashboard with day/week navigation arrows.
  - Summary KPIs (**Average**, **Highest**, **Lowest**, **Status split** for Normal / High / Low).
  - Grouped **bar chart** (inline SVG) with exact value labels, shaded normal range band, and non-overlapping right-margin threshold labels.
  - Search by date, filter by slot and status, and clean responsive table (cards on mobile).
- **Monthly Overview (`#monthly`):**
  - Month navigation (`‹ Month YYYY ›`), **Monthly average**, **Highest**, and **Lowest** cards.
  - Daily average bar chart, **Glucose Distribution donut chart**, and **Four-slot averages** comparison chart.
  - Expandable weekly-filtered daily breakdown table.
  - **CSV Export:** Downloads `sweety-report-YYYY-MM.csv` in your chosen unit and thresholds.
  - **PDF / Print Report:** Dedicated `@media print` report isolating `#monthly` with the complete chronological monthly table (`Date`, all 4 slots, `Daily Avg`, `Logged`, and `N`/`H`/`L` status key).
- **Calendar (`#calendar`):**
  - Full-width Mon–Sun monthly calendar showing completion indicators (`4/4` complete green, `1–3/4` incomplete orange, `0/4` missing grey) and per-slot status dots.
  - Clicking any date displays a compact read-only strip with that day's 4 slot readings.
- **Profile & Settings (Top-Right Profile Icon Drawer):**
  - Edit display name.
  - Switch display unit (**`mg/dl` ↔ `mmol/L`**) — applied across all pages, charts, tables, and exports while storing exact integer `mg/dl` values in PostgreSQL.
  - Configure custom **Low** (`40–150 mg/dl`) and **High** (`100–400 mg/dl`) thresholds with live preview.
  - Change password (with show/hide eye toggles, bcrypt-hashed).
  - Logout.

### Sweety AI & Smart Notifications
- **Gemini AI Summaries (`@google/genai`):**
  - Generates **Weekly** and **Monthly** summaries directly inside the **Sweety AI Insights** card on the Dashboard.
  - All statistics are computed deterministically on the backend; **only aggregated statistics** (no names, emails, or PII) are sent to Gemini (`gemini-3.5-flash-lite`).
  - Formatted as concise **bold bullet points** covering overall pattern, highest/lowest meal slots, and missing-reading observations.
  - Strictly non-medical: no diagnosis, treatment recommendations, medication suggestions, or predictions.
  - Cached in PostgreSQL (`ai_summaries`) for 6 hours per `(user_id, period_type, period_key)` with a manual **Refresh** button and graceful calculated-stats fallback if the AI service is unavailable.
- **Smart Reading Reminders (`node-cron`):**
  - Runs every 15 minutes inside the Express backend.
  - Checks opted-in users in their own **IANA timezone** (default: `Asia/Kolkata`) against the daily slot schedule:
    - `Morning fasting`: **09:00**
    - `After breakfast`: **11:30**
    - `After lunch`: **15:00**
    - `After dinner`: **22:00**
  - Reminds only for **missing** slots within a 3-hour window and prevents duplicates atomically via `UNIQUE (user_id, date, slot)` in `reminder_logs`.
- **Firebase Cloud Messaging (Admin SDK + Web Push):**
  - Backend sends **privacy-safe** notifications containing **no glucose values** on lock screens (`"Time to log your After lunch reading."`).
  - Frontend uses a native `push` event Service Worker (`client/public/firebase-messaging-sw.js`) for reliable background/foreground display and automatic cleanup of stale Firebase Installations / push subscriptions on `401` errors.
  - One-click **Enable browser notifications** and **Send test notification** controls inside the **Reminders** panel.

---

## Project Structure

```text
kenpath-sweety/
├── render.yaml                         # Render Blueprint (PostgreSQL + API + Static Site)
├── .env.example                        # Backend environment template (placeholders only)
├── .gitignore                          # Excludes .env, node_modules, dist, service-account keys
├── client/
│   ├── .env.example                    # Frontend environment template
│   ├── index.html
│   ├── vite.config.js                  # Dev server proxy (/api -> http://localhost:4000)
│   ├── public/
│   │   └── firebase-messaging-sw.js    # Native Web Push service worker
│   └── src/
│       ├── main.jsx
│       ├── App.jsx                     # Single-page shell, auth, scroll-spy, profile drawer
│       ├── styles.css                  # Healthcare design system + @media print PDF layout
│       ├── services/
│       │   ├── api.js                  # API client (supports VITE_API_BASE_URL)
│       │   └── push.js                 # FCM Web Push registration & self-healing retry
│       ├── utils/
│       │   └── glucose.js              # Slots, local dates, unit conversion, stats, CSV export
│       ├── components/
│       │   ├── Charts.jsx              # Bar chart, Distribution donut, Slot comparison bars
│       │   ├── Icons.jsx               # Inline SVG icon library
│       │   ├── Layout.jsx              # Sidebar, top-right profile trigger, mobile nav
│       │   ├── SlotEntryGrid.jsx       # Reusable 4-slot daily reading entry grid
│       │   ├── SummaryCard.jsx         # KPI summary card
│       │   └── SweetyAiInsights.jsx    # Bold-bullet AI summaries & Reminders controls
│       └── pages/
│           ├── AuthPage.jsx            # Login / Register with password eye toggle
│           ├── DashboardPage.jsx       # Today KPIs + 4-slot entry + Sweety AI Insights
│           ├── MyReadingsPage.jsx      # Daily/Weekly report dashboard, filters, log table
│           ├── MonthlyReportsPage.jsx  # Monthly overview, charts, weekly table, CSV/PDF export
│           ├── CalendarPage.jsx        # Monthly completion calendar & selected-day strip
│           └── ProfileSettingsPage.jsx # Profile, unit, thresholds, password, logout
└── server/
    ├── package.json
    ├── src/
    │   ├── index.js                    # Express server + reminder scheduler bootstrap
    │   ├── app.js                      # REST API routes
    │   ├── db.js                       # pg Pool (auto-SSL for remote DB) + idempotent schema
    │   ├── initDb.js                   # Schema migration script
    │   ├── seed.js                     # Demo user & sample readings
    │   ├── validation.js               # Reading & auth validation helpers
    │   ├── reports.js                  # Stats & date range calculators
    │   ├── aiService.js                # Gemini SDK integration, prompt, caching, fallback
    │   ├── firebaseService.js          # Firebase Admin SDK lazy init & privacy-safe push
    │   └── reminderScheduler.js        # Timezone-aware node-cron checker & dedup logic
    └── test/
        └── sweety.test.js              # Unit + API + AI + reminder tests (node --test)
```

---

## Database Schema (PostgreSQL)

- **`users`** — `id`, `name`, `email` (`UNIQUE`), `password_hash`, `unit` (`mg/dl` | `mmol/L`), `low_threshold` (`40–150`), `high_threshold` (`100–400`), `reminders_enabled`, `timezone`, `created_at`
- **`readings`** — `id`, `user_id` (FK → `users` `ON DELETE CASCADE`), `date`, `slot` (4 allowed values), `value` (`40–600`), `created_at`, `UNIQUE (user_id, date, slot)`
- **`ai_summaries`** — `id`, `user_id` (FK), `period_type` (`weekly` | `monthly`), `period_key`, `summary_text`, `stats_json` (`JSONB`), `reading_count`, `generated_at`, `UNIQUE (user_id, period_type, period_key)`
- **`push_tokens`** — `id`, `user_id` (FK), `token` (`UNIQUE`), `platform` (`web` | `android` | `ios`), `created_at`
- **`reminder_logs`** — `id`, `user_id` (FK), `date`, `slot`, `status`, `sent_at`, `UNIQUE (user_id, date, slot)`

---

## API Reference

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | No | Service health check (`{"ok":true}`) |
| `POST` | `/api/auth/register` | No | Create user account (bcrypt + JWT) |
| `POST` | `/api/auth/login` | No | Sign in and receive JWT + profile |
| `GET` | `/api/profile` | Yes | Fetch authenticated user profile & preferences |
| `PUT` | `/api/profile` | Yes | Update name, unit, and low/high thresholds |
| `PUT` | `/api/profile/password` | Yes | Change password (verifies current password) |
| `GET` | `/api/readings` | Yes | List all readings for current user (with `created_at`) |
| `POST` | `/api/readings` | Yes | Add a reading (enforces validation, max 4/day, unique slot) |
| `PUT` | `/api/readings/:id` | Yes | Update an existing reading owned by current user |
| `DELETE` | `/api/readings/:id` | Yes | Delete a reading owned by current user |
| `GET` | `/api/reports/:type` | Yes | `daily`, `month-to-date`, or `previous-month` report |
| `GET` | `/api/ai/summary` | Yes | `?period=weekly\|monthly&refresh=1` (Gemini + cache/fallback) |
| `GET` / `PUT` | `/api/reminders/preferences` | Yes | Read or update `reminders_enabled` & `timezone` |
| `GET` | `/api/reminders/upcoming` | Yes | Today's 4 slot states & reminder status in user timezone |
| `POST` / `DELETE` | `/api/reminders/tokens` | Yes | Register or remove an FCM device token |
| `POST` | `/api/reminders/test` | Yes | Send a privacy-safe test push to current user's devices |

---

## Environment Variables

### Backend (`server/.env` — copy from `.env.example`)
```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/sweety
JWT_SECRET=change-this-to-a-long-random-string
PORT=4000

# Optional: Google Gemini (backend-only — never commit real keys)
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional: Firebase Admin SDK (provide either file path OR raw JSON string)
FIREBASE_SERVICE_ACCOUNT_PATH=
FIREBASE_SERVICE_ACCOUNT_JSON=
```

### Frontend (`client/.env` — copy from `client/.env.example`)
```env
# Leave blank in local dev to use Vite's /api proxy; set to live API URL in production (no trailing slash)
VITE_API_BASE_URL=

# Optional: Firebase Web Push client config (public Web App config + VAPID key)
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=sweety-99fec
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_VAPID_KEY=
```

> **Security:** Never commit `server/.env`, `client/.env`, or `server/firebase-service-account.json`. All three are ignored via `.gitignore`.

---

## Step-by-Step Setup

Prerequisites: **Node.js 18+**, **Git**, and **PostgreSQL** (local install or Docker).

### 1. Clone the repository
```bash
git clone https://github.com/Mahesh2236/sweety-2.0.git
cd sweety-2.0
git checkout notification    # Use main if you want the default branch
```

### 2. Start PostgreSQL
**Option A — Docker (recommended):**
```bash
docker run -d --name sweety-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=sweety \
  -p 5432:5432 postgres:15-alpine
```
*(If port `5432` is already in use, map `-p 5433:5432` and update `DATABASE_URL` in `server/.env` to port `5433`.)*

**Option B — Local PostgreSQL:**
```sql
CREATE DATABASE sweety;
```

### 3. Configure and run the Backend
```bash
cd server
cp ../.env.example .env      # On PowerShell: Copy-Item ..\.env.example .env
# Edit server/.env -> set DATABASE_URL and a strong random JWT_SECRET
npm install
npm run init-db              # Create/migrate tables (idempotent)
npm run seed                 # Optional: create demo user + sample readings
npm run dev                  # API starts on http://localhost:4000
```
Verify: open `http://localhost:4000/api/health` → should return `{"ok":true}`.

### 4. Configure and run the Frontend (new terminal)
```bash
cd client
cp .env.example .env         # On PowerShell: Copy-Item .env.example .env
npm install
npm run dev                  # App starts on http://localhost:5173
```
*(If port `5173` is already in use, run `npm run dev -- --port 5175 --strictPort`.)*

Open **http://localhost:5173/** and sign in:
- **Demo account (after `npm run seed`):** `demo@sweety.local` / `demo1234`
- Or click **Create account** to register your own account.

### 5. (Optional) Enable Gemini AI Summaries
1. Create an API key in [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Add it to `server/.env`:
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```
3. Restart the backend so `dotenv` reloads `server/.env`.

### 6. (Optional) Enable Firebase Push Notifications
1. In **Firebase Console → Project settings → Service accounts**, click **Generate new private key** and save the file as `server/firebase-service-account.json` (gitignored).
2. In `server/.env`, set:
   ```env
   FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
   ```
3. In **Firebase Console → Project settings → General → Your apps → Web (`</>`)**, copy the 6 config values into `client/.env`.
4. In **Cloud Messaging → Web Push certificates**, generate a key pair and set `VITE_FIREBASE_VAPID_KEY` in `client/.env`.
5. Restart both backend and frontend, then open **Dashboard → Sweety AI Insights → Reminders → Enable browser notifications → Allow → Send test notification**.

### 7. (Optional) View Database in Browser (Adminer)
```bash
docker network create sweety-net
docker network connect sweety-net sweety-postgres
docker run -d --name sweety-adminer --network sweety-net \
  -e ADMINER_DEFAULT_SERVER=sweety-postgres \
  -p 8082:8080 adminer
```
Open `http://localhost:8082/` → System: `PostgreSQL`, Server: `sweety-postgres`, Username: `postgres`, Password: `postgres`, Database: `sweety`.

---

## Tests & Build

```bash
# Backend unit, API, AI caching/fallback, reminder dedup, and privacy tests
cd server && npm test

# Frontend production build
cd client && npm run build
```

---

## Deploying on Render (Blueprint)

This repository includes **[render.yaml](render.yaml)** for one-click deployment of `sweety-db` (PostgreSQL), `sweety-api` (Node/Express), and `sweety-web` (React/Vite static site):

1. Open [Render Dashboard](https://dashboard.render.com) → **New → Blueprint** → select `Mahesh2236/sweety-2.0`.
2. Fill in the prompted environment variables:
   - **`sweety-api`:** `GEMINI_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON` (`DATABASE_URL` and `JWT_SECRET` are auto-configured).
   - **`sweety-web`:** `VITE_API_BASE_URL` (the exact live URL of `sweety-api`, no trailing slash) plus the 6 `VITE_FIREBASE_*` keys.
3. Click **Apply**. Remote PostgreSQL SSL is enabled automatically in `server/src/db.js`.

---

## Privacy & Safety Notes

- **Lock-screen privacy:** Push notifications never contain blood glucose values or personal health metrics.
- **Data minimization for AI:** Gemini receives only aggregated period counts/averages — never user names, emails, or account IDs.
- **Non-medical disclaimer:** Sweety AI provides neutral informational summaries of historical statistics only and never diagnoses conditions, suggests medications/treatments, or predicts future glucose values.
- **Graceful degradation:** If Gemini or Firebase credentials are absent or unreachable, core glucose tracking continues uninterrupted.
