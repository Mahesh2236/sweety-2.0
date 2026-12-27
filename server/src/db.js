import pg from "pg";
import dotenv from "dotenv";
dotenv.config();

export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgres://postgres:postgres@localhost:5432/sweety",
});

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS readings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  slot TEXT NOT NULL CHECK (slot IN ('Morning fasting','After breakfast','After lunch','After dinner')),
  value INTEGER NOT NULL CHECK (value >= 40 AND value <= 600),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, date, slot)
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'mg/dl' CHECK (unit IN ('mg/dl','mmol/L'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS low_threshold INTEGER NOT NULL DEFAULT 70 CHECK (low_threshold >= 40 AND low_threshold <= 150);
ALTER TABLE users ADD COLUMN IF NOT EXISTS high_threshold INTEGER NOT NULL DEFAULT 180 CHECK (high_threshold >= 100 AND high_threshold <= 400);`;
