import test from "node:test";
import assert from "node:assert/strict";
import { validateReading } from "../src/validation.js";
import { computeStats, reportRange } from "../src/reports.js";
import { createApp } from "../src/app.js";
import { computePeriodAnalytics, generateAiSummary, getPeriodWindow } from "../src/aiService.js";
import { getDueMissingSlots, getLocalDateAndMinutes, runReminderCheck } from "../src/reminderScheduler.js";
import { sendReminderPush } from "../src/firebaseService.js";

const now = new Date("2026-12-27T10:00:00Z");
const ok = { date: "2026-12-27", slot: "Morning fasting", value: 120 };

test("validation: boundaries", () => {
  assert.deepEqual(validateReading({ ...ok, value: 40 }, now), []);
  assert.deepEqual(validateReading({ ...ok, value: 600 }, now), []);
  assert.match(validateReading({ ...ok, value: 39 }, now)[0], /40 and 600/);
  assert.match(validateReading({ ...ok, value: 601 }, now)[0], /40 and 600/);
  assert.match(validateReading({ ...ok, value: 120.5 }, now)[0], /whole number/);
  assert.match(validateReading({ ...ok, value: "" }, now)[0], /required/);
  assert.match(validateReading({ ...ok, date: "2026-12-28" }, now)[0], /future/);
  assert.match(validateReading({ ...ok, slot: "Midnight" }, now)[0], /Slot must be/);
});

test("stats: average 1 decimal + empty state", () => {
  assert.deepEqual(computeStats([100, 121]),
    { count: 2, highest: 121, lowest: 100, average: 110.5, empty: false });
  assert.equal(computeStats([]).empty, true);
  assert.equal(computeStats([]).average, null);
});

test("report ranges", () => {
  assert.deepEqual(reportRange("daily", "2026-10-15", now),
    { from: "2026-10-15", to: "2026-10-15" });
  assert.deepEqual(reportRange("month-to-date", null, now),
    { from: "2026-12-01", to: "2026-12-27" });
  assert.deepEqual(reportRange("month-to-date", "2026-10-15", now),
    { from: "2026-10-01", to: "2026-10-15" });
  assert.deepEqual(reportRange("previous-month", null, now),
    { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(reportRange("previous-month", "2026-10-15", now),
    { from: "2026-09-01", to: "2026-09-30" });
  assert.deepEqual(reportRange("monthly", "2026-10-15", now),
    { from: "2026-09-01", to: "2026-09-30" });
  assert.deepEqual(reportRange("monthly", "2026-01-15", now),
    { from: "2025-12-01", to: "2025-12-31" });
  assert.equal(reportRange("daily", "2026-02-31", now), null);
  assert.match(validateReading({ ...ok, date: "2026-02-31" }, now)[0], /valid date/);
});

// Minimal in-memory fake implementing the SQL shapes used by app.js,
// so API behaviour (auth, isolation, duplicate slot) is testable without Postgres.
function fakeDb() {
  const users = [], readings = [];
  let uid = 1, rid = 1;
  return {
    users, readings,
    async query(sql, p = []) {
      if (sql.includes("INSERT INTO users")) {
        if (users.some((u) => u.email === p[1])) { const e = new Error("dup"); e.code = "23505"; throw e; }
        const u = { id: uid++, name: p[0], email: p[1], password_hash: p[2], unit: "mg/dl", low_threshold: 70, high_threshold: 180, created_at: new Date().toISOString() };
        users.push(u); return { rows: [{ ...u }] };
      }
      if (sql.includes("SELECT * FROM users WHERE email=")) return { rows: users.filter((u) => u.email === p[0]) };
      if (sql.includes("SELECT * FROM users WHERE id=")) return { rows: users.filter((u) => u.id === p[0]) };
      if (sql.includes("FROM users WHERE id=")) return { rows: users.filter((u) => u.id === p[0]) };
      if (sql.includes("UPDATE users SET name=")) {
        const u = users.find((x) => x.id === p[4]);
        if (!u) return { rows: [] };
        Object.assign(u, { name: p[0], unit: p[1], low_threshold: p[2], high_threshold: p[3] });
        return { rows: [{ ...u }] };
      }
      if (sql.includes("UPDATE users SET password_hash=")) {
        const u = users.find((x) => x.id === p[1]);
        if (u) u.password_hash = p[0];
        return { rows: [] };
      }
      if (sql.includes("COUNT(*)")) return { rows: [{ count: readings.filter((r) => r.user_id === p[0] && r.date === p[1]).length }] };
      if (sql.includes("INSERT INTO readings")) {
        if (readings.some((r) => r.user_id === p[0] && r.date === p[1] && r.slot === p[2])) {
          const e = new Error("dup"); e.code = "23505"; throw e;
        }
        const r = { id: rid++, user_id: p[0], date: p[1], slot: p[2], value: p[3] };
        readings.push(r); return { rows: [r] };
      }
      if (sql.includes("UPDATE readings")) {
        const r = readings.find((x) => x.id == p[3] && x.user_id === p[4]);
        if (!r) return { rows: [] };
        Object.assign(r, { date: p[0], slot: p[1], value: p[2] }); return { rows: [r] };
      }
      if (sql.includes("DELETE FROM readings")) {
        const i = readings.findIndex((x) => x.id == p[0] && x.user_id === p[1]);
        return { rows: i < 0 ? [] : readings.splice(i, 1) };
      }
      if (sql.includes("BETWEEN"))
        return { rows: readings.filter((r) => r.user_id === p[0] && r.date >= p[1] && r.date <= p[2]) };
      if (sql.includes("FROM readings"))
        return { rows: readings.filter((r) => r.user_id === p[0]) };
      throw new Error("unexpected SQL: " + sql);
    },
  };
}

test("API: register, CRUD, duplicate slot, isolation, report", async () => {
  const server = createApp(fakeDb(), "test-secret").listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };
  try {
    const today = new Date().toISOString().slice(0, 10);
    const a = await call("POST", "/api/auth/register", { name: "A", email: "a@test.com", password: "secret1" });
    assert.equal(a.status, 201);
    const b = await call("POST", "/api/auth/register", { name: "B", email: "b@test.com", password: "secret1" });
    const login = await call("POST", "/api/auth/login", { email: "a@test.com", password: "secret1" });
    assert.equal(login.status, 200);
    assert.equal((await call("POST", "/api/auth/login", { email: "a@test.com", password: "wrongpass" })).status, 401);

    const r1 = await call("POST", "/api/readings", { date: today, slot: "Morning fasting", value: 100 }, a.data.token);
    assert.equal(r1.status, 201);
    const dup = await call("POST", "/api/readings", { date: today, slot: "Morning fasting", value: 110 }, a.data.token);
    assert.equal(dup.status, 409);
    const bad = await call("POST", "/api/readings", { date: today, slot: "After lunch", value: 601 }, a.data.token);
    assert.equal(bad.status, 400);
    await call("POST", "/api/readings", { date: today, slot: "After dinner", value: 121 }, a.data.token);

    // Isolation: user B sees nothing, cannot delete A's reading.
    assert.deepEqual((await call("GET", "/api/readings", null, b.data.token)).data, []);
    assert.equal((await call("DELETE", `/api/readings/${r1.data.id}`, null, b.data.token)).status, 404);

    const edit = await call("PUT", `/api/readings/${r1.data.id}`,
      { date: today, slot: "Morning fasting", value: 99 }, a.data.token);
    assert.equal(edit.data.value, 99);

    const report = await call("GET", "/api/reports/daily", null, a.data.token);
    assert.equal(report.data.stats.count, 2);
    assert.equal(report.data.stats.average, 110); // (99+121)/2
    const empty = await call("GET", "/api/reports/daily?date=2020-01-01", null, a.data.token);
    assert.equal(empty.data.stats.empty, true);

    assert.equal((await call("PUT", "/api/readings/abc", { date: today, slot: "Morning fasting", value: 100 }, a.data.token)).status, 400);
    assert.equal((await call("DELETE", "/api/readings/abc", null, a.data.token)).status, 400);
    const mtd = await call("GET", "/api/reports/month-to-date?date=2026-10-15", null, a.data.token);
    assert.equal(mtd.data.from, "2026-10-01");
    assert.equal(mtd.data.to, "2026-10-15");
    const monthly = await call("GET", "/api/reports/monthly?date=2026-10-15", null, a.data.token);
    assert.equal(monthly.status, 200);
    assert.equal(monthly.data.from, "2026-09-01");
    assert.equal(monthly.data.to, "2026-09-30");
    assert.equal((await call("DELETE", `/api/readings/${r1.data.id}`, null, a.data.token)).status, 200);
    assert.equal((await call("GET", "/api/readings")).status, 401);

    // Profile & settings update
    const prof = await call("GET", "/api/profile", null, a.data.token);
    assert.equal(prof.status, 200);
    assert.equal(prof.data.unit, "mg/dl");
    const updBad = await call("PUT", "/api/profile", { name: "A", unit: "mg/dl", low_threshold: 180, high_threshold: 120 }, a.data.token);
    assert.equal(updBad.status, 400);
    const upd = await call("PUT", "/api/profile", { name: "Alice", unit: "mmol/L", low_threshold: 75, high_threshold: 165 }, a.data.token);
    assert.equal(upd.status, 200);
    assert.equal(upd.data.user.name, "Alice");
    assert.equal(upd.data.user.unit, "mmol/L");
    assert.equal(upd.data.user.low_threshold, 75);
    assert.equal(upd.data.user.high_threshold, 165);
  } finally { server.close(); }
});

test("Sweety AI: analytics, fallback, mock Gemini summary & caching", async () => {
  const fixedNow = new Date("2026-12-27T08:00:00Z"); // 13:30 IST
  const win = getPeriodWindow("weekly", fixedNow, "Asia/Kolkata");
  assert.equal(win.from, "2026-12-21");
  assert.equal(win.to, "2026-12-27");

  const sampleReadings = [
    { id: 1, date: "2026-12-27", slot: "Morning fasting", value: 100 },
    { id: 2, date: "2026-12-27", slot: "After lunch", value: 210 },
    { id: 3, date: "2026-12-26", slot: "Morning fasting", value: 60 },
  ];
  const analytics = computePeriodAnalytics(sampleReadings, win, { low: 70, high: 180 });
  assert.equal(analytics.totalReadings, 3);
  assert.equal(analytics.expectedReadings, 28);
  assert.equal(analytics.missingReadings, 25);
  assert.equal(analytics.normalCount, 1);
  assert.equal(analytics.highCount, 1);
  assert.equal(analytics.lowCount, 1);
  assert.equal(analytics.missingBySlot["Morning fasting"], 5);
  assert.equal(analytics.missingBySlot["After breakfast"], 7);

  // Minimal fake DB for ai_summaries + readings
  const cache = [];
  const db = {
    async query(sql, p = []) {
      if (sql.includes("FROM readings")) return { rows: sampleReadings };
      if (sql.includes("FROM ai_summaries")) {
        return { rows: cache.filter((c) => c.user_id === p[0] && c.period_type === p[1] && c.period_key === p[2]) };
      }
      if (sql.includes("INSERT INTO ai_summaries")) {
        const idx = cache.findIndex((c) => c.user_id === p[0] && c.period_type === p[1] && c.period_key === p[2]);
        const row = { user_id: p[0], period_type: p[1], period_key: p[2], summary_text: p[3], reading_count: p[5], generated_at: fixedNow };
        if (idx >= 0) cache[idx] = row; else cache.push(row);
        return { rows: [row] };
      }
      throw new Error("unexpected SQL: " + sql);
    },
  };
  const user = { id: 1, unit: "mg/dl", low_threshold: 70, high_threshold: 180, timezone: "Asia/Kolkata" };

  // Fallback when AI client unavailable
  const fb = await generateAiSummary({ db, user, period: "weekly", now: fixedNow, aiClient: null });
  assert.equal(fb.source, "fallback");
  assert.equal(fb.aiAvailable, false);
  assert.match(fb.summary, /\*\*3\*\* of \*\*28\*\*/);

  // Fallback when Gemini throws
  const failingAi = { models: { async generateContent() { throw new Error("boom"); } } };
  const errFb = await generateAiSummary({ db, user, period: "weekly", now: fixedNow, aiClient: failingAi });
  assert.equal(errFb.source, "fallback");
  assert.equal(errFb.aiAvailable, false);

  // Mock Gemini call + cache hit
  let calls = 0;
  const mockAi = {
    models: {
      async generateContent() {
        calls++;
        return { text: "Mock Gemini summary based only on your statistics." };
      },
    },
  };
  const g1 = await generateAiSummary({ db, user, period: "weekly", now: fixedNow, aiClient: mockAi });
  assert.equal(g1.source, "gemini");
  assert.equal(calls, 1);
  const g2 = await generateAiSummary({ db, user, period: "weekly", now: fixedNow, aiClient: mockAi });
  assert.equal(g2.source, "gemini-cached");
  assert.equal(calls, 1);
});

test("Sweety AI: reminders timezone, duplicate prevention & privacy-safe push", async () => {
  const now = new Date("2026-12-27T06:30:00Z"); // 12:00 IST -> After breakfast (11:30) due, Morning fasting (09:00) within 3h window
  const local = getLocalDateAndMinutes(now, "Asia/Kolkata");
  assert.equal(local.date, "2026-12-27");
  assert.equal(local.minutesNow, 12 * 60);

  const due = getDueMissingSlots({ minutesNow: local.minutesNow, loggedSlots: ["Morning fasting"] });
  assert.deepEqual(due, ["After breakfast"]);

  const logs = [];
  const pushed = [];
  const mockMessaging = {
    async sendEachForMulticast(msg) {
      pushed.push(msg);
      return { successCount: msg.tokens.length, failureCount: 0, responses: msg.tokens.map(() => ({ success: true })) };
    },
  };

  // Verify privacy: no glucose values anywhere in push payload
  const pushRes = await sendReminderPush({ tokens: ["tok-1234567890"], slot: "After breakfast", messaging: mockMessaging });
  assert.equal(pushRes.sent, 1);
  const serialized = JSON.stringify(pushed[0]);
  assert.match(serialized, /After breakfast/);
  assert.doesNotMatch(serialized, /mg\/dl|mmol|value|\b\d{3}\b/i);

  const db = {
    async query(sql, p = []) {
      if (sql.includes("FROM users WHERE reminders_enabled")) return { rows: [{ id: 7, timezone: "Asia/Kolkata" }] };
      if (sql.includes("SELECT slot FROM readings")) return { rows: [{ slot: "Morning fasting" }] };
      if (sql.includes("SELECT token FROM push_tokens")) return { rows: [{ token: "tok-1234567890" }] };
      if (sql.includes("INSERT INTO reminder_logs")) {
        if (logs.some((l) => l.user_id === p[0] && l.date === p[1] && l.slot === p[2])) return { rows: [] };
        const row = { id: logs.length + 1, user_id: p[0], date: p[1], slot: p[2], status: "pending" };
        logs.push(row);
        return { rows: [{ id: row.id }] };
      }
      if (sql.includes("UPDATE reminder_logs")) {
        const l = logs.find((x) => x.id === p[1]);
        if (l) l.status = p[0];
        return { rows: [] };
      }
      throw new Error("unexpected SQL: " + sql);
    },
  };

  const run1 = await runReminderCheck({ db, now, messaging: mockMessaging });
  assert.equal(run1.sent, 1);
  // Running again immediately must NOT send a duplicate reminder
  const run2 = await runReminderCheck({ db, now, messaging: mockMessaging });
  assert.equal(run2.sent, 0);
  assert.equal(run2.skipped, 1);
});
