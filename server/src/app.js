import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { validateReading, validateAuth } from "./validation.js";
import { computeStats, reportRange } from "./reports.js";

const SLOT_ORDER = `CASE slot WHEN 'Morning fasting' THEN 1 WHEN 'After breakfast' THEN 2 WHEN 'After lunch' THEN 3 ELSE 4 END`;

export function createApp(db, jwtSecret = process.env.JWT_SECRET || "dev-secret-change-me") {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const sign = (user) =>
    jwt.sign({ id: user.id, email: user.email, name: user.name }, jwtSecret, { expiresIn: "7d" });

  function auth(req, res, next) {
    const header = req.headers.authorization || "";
    if (!header.startsWith("Bearer "))
      return res.status(401).json({ error: "Login required." });
    try {
      req.user = jwt.verify(header.slice(7), jwtSecret);
      next();
    } catch {
      return res.status(401).json({ error: "Invalid or expired token." });
    }
  }

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  const publicUser = (u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    unit: u.unit || "mg/dl",
    low_threshold: Number(u.low_threshold ?? 70),
    high_threshold: Number(u.high_threshold ?? 180),
    ...(u.created_at ? { created_at: u.created_at } : {}),
  });

  app.post("/api/auth/register", async (req, res) => {
    const { name, email, password } = req.body || {};
    const errors = validateAuth({ name, email, password }, { requireName: true });
    if (errors.length) return res.status(400).json({ errors });
    try {
      const hash = await bcrypt.hash(password, 10);
      const { rows } = await db.query(
        `INSERT INTO users (name, email, password_hash) VALUES ($1,$2,$3)
         RETURNING id, name, email, unit, low_threshold, high_threshold, created_at`,
        [name.trim(), email.trim().toLowerCase(), hash]
      );
      const user = publicUser(rows[0]);
      res.status(201).json({ token: sign(user), user });
    } catch (e) {
      if (e.code === "23505") return res.status(409).json({ error: "Email already registered." });
      throw e;
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body || {};
    const errors = validateAuth({ email, password });
    if (errors.length) return res.status(400).json({ errors });
    const { rows } = await db.query("SELECT * FROM users WHERE email=$1", [
      email.trim().toLowerCase(),
    ]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash)))
      return res.status(401).json({ error: "Invalid email or password." });
    const safeUser = publicUser(user);
    res.json({ token: sign(safeUser), user: safeUser });
  });

  app.get("/api/profile", auth, async (req, res) => {
    const { rows } = await db.query(
      "SELECT id, name, email, unit, low_threshold, high_threshold, created_at FROM users WHERE id=$1",
      [req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "User not found." });
    res.json(publicUser(rows[0]));
  });

  app.put("/api/profile", auth, async (req, res) => {
    const { name, unit = "mg/dl", low_threshold = 70, high_threshold = 180 } = req.body || {};
    const errors = [];
    if (!name?.trim()) errors.push("Name is required.");
    if (!["mg/dl", "mmol/L"].includes(unit)) errors.push("Unit must be mg/dl or mmol/L.");
    const low = Number(low_threshold);
    const high = Number(high_threshold);
    if (!Number.isInteger(low) || low < 40 || low > 150)
      errors.push("Low threshold must be a whole number between 40 and 150 mg/dl.");
    if (!Number.isInteger(high) || high < 100 || high > 400)
      errors.push("High threshold must be a whole number between 100 and 400 mg/dl.");
    if (Number.isInteger(low) && Number.isInteger(high) && low >= high)
      errors.push("Low threshold must be lower than high threshold.");
    if (errors.length) return res.status(400).json({ errors });

    const { rows } = await db.query(
      `UPDATE users SET name=$1, unit=$2, low_threshold=$3, high_threshold=$4
       WHERE id=$5
       RETURNING id, name, email, unit, low_threshold, high_threshold, created_at`,
      [name.trim(), unit, low, high, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "User not found." });
    const safeUser = publicUser(rows[0]);
    res.json({ user: safeUser, token: sign(safeUser) });
  });

  app.put("/api/profile/password", auth, async (req, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword) return res.status(400).json({ error: "Current password is required." });
    if (!newPassword || newPassword.length < 6)
      return res.status(400).json({ error: "New password must be at least 6 characters." });
    const { rows } = await db.query("SELECT * FROM users WHERE id=$1", [req.user.id]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(currentPassword, user.password_hash)))
      return res.status(401).json({ error: "Current password is incorrect." });
    const hash = await bcrypt.hash(newPassword, 10);
    await db.query("UPDATE users SET password_hash=$1 WHERE id=$2", [hash, req.user.id]);
    res.json({ updated: true });
  });

  // All reading queries are scoped by req.user.id -> per-user isolation.
  app.get("/api/readings", auth, async (req, res) => {
    const { rows } = await db.query(
      `SELECT id, to_char(date,'YYYY-MM-DD') AS date, slot, value, created_at FROM readings
       WHERE user_id=$1 ORDER BY date DESC, ${SLOT_ORDER}`,
      [req.user.id]
    );
    res.json(rows);
  });

  app.post("/api/readings", auth, async (req, res) => {
    const { date, slot, value } = req.body || {};
    const errors = validateReading({ date, slot, value });
    if (errors.length) return res.status(400).json({ errors });
    const { rows: countRows } = await db.query(
      "SELECT COUNT(*)::int AS count FROM readings WHERE user_id=$1 AND date=$2",
      [req.user.id, date]
    );
    if (countRows[0].count >= 4)
      return res.status(400).json({ error: "Maximum 4 readings per day." });
    try {
      const { rows } = await db.query(
        `INSERT INTO readings (user_id, date, slot, value) VALUES ($1,$2,$3,$4)
         RETURNING id, to_char(date,'YYYY-MM-DD') AS date, slot, value, created_at`,
        [req.user.id, date, slot, Number(value)]
      );
      res.status(201).json(rows[0]);
    } catch (e) {
      if (e.code === "23505")
        return res.status(409).json({ error: "A reading already exists for this slot on this date." });
      throw e;
    }
  });

  app.put("/api/readings/:id", auth, async (req, res) => {
    const { date, slot, value } = req.body || {};
    const errors = validateReading({ date, slot, value });
    if (errors.length) return res.status(400).json({ errors });
    try {
      const { rows } = await db.query(
        `UPDATE readings SET date=$1, slot=$2, value=$3 WHERE id=$4 AND user_id=$5
         RETURNING id, to_char(date,'YYYY-MM-DD') AS date, slot, value, created_at`,
        [date, slot, Number(value), req.params.id, req.user.id]
      );
      if (!rows.length) return res.status(404).json({ error: "Reading not found." });
      res.json(rows[0]);
    } catch (e) {
      if (e.code === "23505")
        return res.status(409).json({ error: "A reading already exists for this slot on this date." });
      throw e;
    }
  });

  app.delete("/api/readings/:id", auth, async (req, res) => {
    const { rows } = await db.query(
      "DELETE FROM readings WHERE id=$1 AND user_id=$2 RETURNING id",
      [req.params.id, req.user.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Reading not found." });
    res.json({ deleted: true });
  });

  app.get("/api/reports/:type", auth, async (req, res) => {
    const range = reportRange(req.params.type, req.query.date);
    if (!range) return res.status(400).json({ error: "Unknown report type." });
    const { rows } = await db.query(
      `SELECT id, to_char(date,'YYYY-MM-DD') AS date, slot, value FROM readings
       WHERE user_id=$1 AND date BETWEEN $2 AND $3 ORDER BY date ASC, ${SLOT_ORDER}`,
      [req.user.id, range.from, range.to]
    );
    res.json({
      type: req.params.type,
      ...range,
      stats: computeStats(rows.map((r) => r.value)),
      readings: rows,
    });
  });

  app.use((err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: "Server error." });
  });
  return app;
}
