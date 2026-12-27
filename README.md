# Sweety – Blood Glucose Tracker

Track daily blood glucose readings (4 slots/day) with per-user accounts and reports.
Built with **React (Vite) + Node.js/Express + PostgreSQL**.

## Features
- Register / login with bcrypt-hashed passwords and JWT
- Each user sees only their own readings
- Add / edit / delete readings: date + slot (Morning fasting, After breakfast,
  After lunch, After dinner)
- Validation: whole number 40–600 mg/dl, one reading per slot per day
  (database unique constraint), max 4/day, no future dates, clear error messages
- Reports: Daily, Month-to-date, Previous full month —
  highest / lowest / average (1 decimal) / count, with an empty state
- Seed script with a demo user and sample data

## Setup
Prerequisites: Node.js 18+ and PostgreSQL running locally.

```bash
# 1. Create the database
createdb sweety        # or: psql -c "CREATE DATABASE sweety;"

# 2. Backend
cd server
cp ../.env.example .env   # edit DATABASE_URL / JWT_SECRET if needed
npm install
npm run init-db           # create tables
npm run seed              # demo user + sample readings
npm start                 # API on http://localhost:4000

# 3. Frontend (new terminal)
cd client
npm install
npm run dev               # http://localhost:5173
```

Demo login (after seed): `demo@sweety.local` / `demo1234`

## Tests
```bash
cd server && npm test     # validation, report logic, API (auth/isolation/CRUD)
cd client && npm run build
```

## API
| Method | Route | Description |
|---|---|---|
| POST | /api/auth/register | Create account |
| POST | /api/auth/login | Login |
| GET/POST | /api/readings | List / add my readings |
| PUT/DELETE | /api/readings/:id | Edit / delete my reading |
| GET | /api/reports/daily \| month-to-date \| previous-month | Report stats + readings |

## Project structure
```
client/   React app (src/App.jsx, styles.css)
server/   Express API (src/app.js, validation.js, reports.js, db.js, seed.js)
```

## Screenshots to capture before submitting
1. Login screen  2. Add-reading form  3. Daily report  4. Monthly report
(or a 2–3 minute screen recording walking through the same flow).

## Suggested commit history (if re-creating the repo)
1. `chore: project setup (React + Express + Postgres)`
2. `feat: auth with bcrypt + JWT`
3. `feat: readings CRUD with validation`
4. `feat: daily/monthly reports`
5. `feat: seed demo data, README, tests`
