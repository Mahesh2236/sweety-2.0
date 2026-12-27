import { GoogleGenAI } from "@google/genai";
import { SLOTS } from "./validation.js";
import { computeStats } from "./reports.js";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MGDL_PER_MMOL = 18.0182;

const SYSTEM_INSTRUCTION = [
  "You are Sweety AI, a calm, clear wellness companion inside a personal blood glucose tracking app.",
  "You receive ONLY pre-calculated statistical summaries of a user's historical blood glucose readings.",
  "Respond with EXACTLY 3 to 4 concise bullet points, one per line, each starting with '- '.",
  "Start each bullet with a short bold label and bold key numbers and meal slot names using **double asterisks**.",
  "Format example:",
  "- **Overall Pattern:** Your **3** recorded readings averaged **256.7 mg/dl** (**1 normal**, **1 high**, **1 low**).",
  "- **Highest & Lowest Slots:** **Morning fasting** averaged highest at **600 mg/dl**, while **After breakfast** was lowest at **50 mg/dl**.",
  "- **Logging Consistency:** **25** of **28** expected readings are missing across **6** unlogged days.",
  "STRICT SAFETY RULES:",
  "- NEVER diagnose any medical condition.",
  "- NEVER recommend treatments, diets, exercises, or medication changes.",
  "- NEVER predict future glucose values.",
  "- Only explain the provided historical statistics neutrally and accurately.",
  "- Use the exact numbers provided; do not invent numbers.",
  "- Do not add intro text, outro text, or markdown headings.",
].join("\n");

export function formatLocalDate(now = new Date(), timeZone = "Asia/Kolkata") {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const get = (t) => parts.find((p) => p.type === t)?.value;
    return `${get("year")}-${get("month")}-${get("day")}`;
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function enumerateDates(fromISO, toISO) {
  const dates = [];
  let cur = fromISO;
  while (cur <= toISO) {
    dates.push(cur);
    cur = addDaysISO(cur, 1);
  }
  return dates;
}

const fmt = (mgdl, unit, dec = 1) => {
  if (mgdl === null || mgdl === undefined) return null;
  if (unit === "mmol/L") return Math.round((mgdl / MGDL_PER_MMOL) * 10) / 10;
  return dec === 0 ? Math.round(mgdl) : Math.round(mgdl * 10) / 10;
};

export function getPeriodWindow(period, now = new Date(), timeZone = "Asia/Kolkata") {
  const today = formatLocalDate(now, timeZone);
  if (period === "weekly") {
    const from = addDaysISO(today, -6);
    return { periodType: "weekly", periodKey: `${from}_${today}`, from, to: today };
  }
  if (period === "monthly") {
    const from = `${today.slice(0, 8)}01`;
    return { periodType: "monthly", periodKey: today.slice(0, 7), from, to: today };
  }
  return null;
}

export function computePeriodAnalytics(readings, window, thresholds = { low: 70, high: 180 }) {
  const lowT = Number(thresholds.low ?? 70);
  const highT = Number(thresholds.high ?? 180);
  const dates = enumerateDates(window.from, window.to);
  const dateSet = new Set(dates);
  const scoped = readings.filter((r) => dateSet.has(r.date));

  const values = scoped.map((r) => Number(r.value));
  const stats = computeStats(values);

  let normalCount = 0;
  let highCount = 0;
  let lowCount = 0;
  for (const v of values) {
    if (v < lowT) lowCount++;
    else if (v > highT) highCount++;
    else normalCount++;
  }

  const byDate = new Map();
  for (const r of scoped) {
    if (!byDate.has(r.date)) byDate.set(r.date, new Set());
    byDate.get(r.date).add(r.slot);
  }

  let completeDays = 0;
  let incompleteDays = 0;
  let emptyDays = 0;
  const missingBySlot = Object.fromEntries(SLOTS.map((s) => [s, 0]));

  for (const d of dates) {
    const slots = byDate.get(d) || new Set();
    if (slots.size >= 4) completeDays++;
    else if (slots.size > 0) incompleteDays++;
    else emptyDays++;
    for (const s of SLOTS) {
      if (!slots.has(s)) missingBySlot[s]++;
    }
  }

  const slotAverages = SLOTS.map((slot) => {
    const sVals = scoped.filter((r) => r.slot === slot).map((r) => Number(r.value));
    const sStats = computeStats(sVals);
    return { slot, count: sStats.count, average: sStats.average, highest: sStats.highest, lowest: sStats.lowest };
  });

  const expectedReadings = dates.length * 4;
  const missingReadings = Math.max(0, expectedReadings - values.length);

  return {
    periodType: window.periodType,
    periodKey: window.periodKey,
    from: window.from,
    to: window.to,
    daysInPeriod: dates.length,
    totalReadings: stats.count,
    expectedReadings,
    missingReadings,
    average: stats.average,
    highest: stats.highest,
    lowest: stats.lowest,
    empty: stats.empty,
    normalCount,
    highCount,
    lowCount,
    completeDays,
    incompleteDays,
    emptyDays,
    missingBySlot,
    slotAverages,
    thresholds: { low: lowT, high: highT },
  };
}

function buildFallbackSummary(analytics, unit) {
  if (analytics.empty) {
    return `- **No Readings:** No glucose readings were logged between **${analytics.from}** and **${analytics.to}**.\n- **Next Step:** Log readings across your four daily slots to see pattern observations here.`;
  }
  const avg = fmt(analytics.average, unit, 1);
  const low = fmt(analytics.lowest, unit, 0);
  const high = fmt(analytics.highest, unit, 0);
  const lines = [
    `- **Overall Pattern:** Logged **${analytics.totalReadings}** of **${analytics.expectedReadings}** readings, averaging **${avg} ${unit}** (range **${low}–${high} ${unit}**).`,
    `- **Distribution:** **${analytics.normalCount} normal**, **${analytics.highCount} high**, and **${analytics.lowCount} low**.`,
  ];
  const mostMissed = Object.entries(analytics.missingBySlot).sort((a, b) => b[1] - a[1])[0];
  if (mostMissed && mostMissed[1] > 0) {
    lines.push(
      `- **Missing Readings:** **${analytics.missingReadings}** slot reading${analytics.missingReadings === 1 ? " is" : "s are"} missing, most often **${mostMissed[0]}** (**${mostMissed[1]} day${mostMissed[1] === 1 ? "" : "s"}**).`
    );
  } else {
    lines.push("- **Logging Consistency:** All scheduled daily reading slots were completed for this period.");
  }
  return lines.join("\n");
}

function buildUserPrompt(analytics, unit) {
  const payload = {
    period: analytics.periodType,
    date_range: `${analytics.from} to ${analytics.to} (${analytics.daysInPeriod} days)`,
    unit,
    target_range: `${fmt(analytics.thresholds.low, unit, 0)} to ${fmt(analytics.thresholds.high, unit, 0)} ${unit}`,
    total_readings: analytics.totalReadings,
    expected_readings: analytics.expectedReadings,
    missing_readings: analytics.missingReadings,
    average: fmt(analytics.average, unit, 1),
    highest: fmt(analytics.highest, unit, 0),
    lowest: fmt(analytics.lowest, unit, 0),
    distribution: {
      normal: analytics.normalCount,
      high: analytics.highCount,
      low: analytics.lowCount,
    },
    day_completion: {
      complete_4_of_4_days: analytics.completeDays,
      incomplete_days: analytics.incompleteDays,
      no_reading_days: analytics.emptyDays,
    },
    missing_count_by_slot: analytics.missingBySlot,
    slot_averages: analytics.slotAverages.map((s) => ({
      slot: s.slot,
      count: s.count,
      average: fmt(s.average, unit, 1),
    })),
  };
  return `Summarize these historical blood glucose statistics clearly and neutrally:\n${JSON.stringify(payload, null, 2)}`;
}

let cachedClient = null;
function getDefaultAiClient() {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  if (!cachedClient) cachedClient = new GoogleGenAI({ apiKey: key });
  return cachedClient;
}

export async function generateAiSummary({
  db,
  user,
  period,
  refresh = false,
  now = new Date(),
  aiClient = undefined,
}) {
  const tz = user.timezone || "Asia/Kolkata";
  const unit = user.unit || "mg/dl";
  const window = getPeriodWindow(period, now, tz);
  if (!window) return null;

  const { rows: readingRows } = await db.query(
    `SELECT id, to_char(date,'YYYY-MM-DD') AS date, slot, value FROM readings
     WHERE user_id=$1 AND date BETWEEN $2 AND $3 ORDER BY date ASC`,
    [user.id, window.from, window.to]
  );

  const analytics = computePeriodAnalytics(readingRows, window, {
    low: user.low_threshold,
    high: user.high_threshold,
  });

  // Return deterministic message immediately if no readings exist (saves API quota).
  if (analytics.empty) {
    return {
      period: window.periodType,
      periodKey: window.periodKey,
      from: window.from,
      to: window.to,
      stats: analytics,
      summary: buildFallbackSummary(analytics, unit),
      source: "stats",
      aiAvailable: Boolean(aiClient !== undefined ? aiClient : process.env.GEMINI_API_KEY?.trim()),
      disclaimer: "Informational summary only — not medical advice or a diagnosis.",
      generatedAt: now.toISOString(),
    };
  }

  // Check cached summary unless user asked to refresh.
  if (!refresh) {
    const { rows: cachedRows } = await db.query(
      `SELECT summary_text, reading_count, generated_at FROM ai_summaries
       WHERE user_id=$1 AND period_type=$2 AND period_key=$3`,
      [user.id, window.periodType, window.periodKey]
    );
    const cached = cachedRows[0];
    if (
      cached &&
      Number(cached.reading_count) === analytics.totalReadings &&
      now.getTime() - new Date(cached.generated_at).getTime() < CACHE_TTL_MS
    ) {
      return {
        period: window.periodType,
        periodKey: window.periodKey,
        from: window.from,
        to: window.to,
        stats: analytics,
        summary: cached.summary_text,
        source: "gemini-cached",
        aiAvailable: true,
        disclaimer: "Informational summary only — not medical advice or a diagnosis.",
        generatedAt: new Date(cached.generated_at).toISOString(),
      };
    }
  }

  const client = aiClient !== undefined ? aiClient : getDefaultAiClient();
  if (!client) {
    return {
      period: window.periodType,
      periodKey: window.periodKey,
      from: window.from,
      to: window.to,
      stats: analytics,
      summary: buildFallbackSummary(analytics, unit),
      source: "fallback",
      aiAvailable: false,
      note: "Add GEMINI_API_KEY to server/.env to enable Gemini-written summaries.",
      disclaimer: "Informational summary only — not medical advice or a diagnosis.",
      generatedAt: now.toISOString(),
    };
  }

  try {
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await client.models.generateContent({
      model,
      contents: buildUserPrompt(analytics, unit),
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.3,
      },
    });
    const text = response?.text?.trim();
    if (!text) throw new Error("Empty response from Gemini.");

    await db.query(
      `INSERT INTO ai_summaries (user_id, period_type, period_key, summary_text, stats_json, reading_count, generated_at)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,now())
       ON CONFLICT (user_id, period_type, period_key)
       DO UPDATE SET summary_text=EXCLUDED.summary_text, stats_json=EXCLUDED.stats_json,
                     reading_count=EXCLUDED.reading_count, generated_at=now()`,
      [user.id, window.periodType, window.periodKey, text, JSON.stringify(analytics), analytics.totalReadings]
    );

    return {
      period: window.periodType,
      periodKey: window.periodKey,
      from: window.from,
      to: window.to,
      stats: analytics,
      summary: text,
      source: "gemini",
      aiAvailable: true,
      disclaimer: "Informational summary only — not medical advice or a diagnosis.",
      generatedAt: now.toISOString(),
    };
  } catch (err) {
    console.error("Sweety AI Gemini error:", err.message || err);
    return {
      period: window.periodType,
      periodKey: window.periodKey,
      from: window.from,
      to: window.to,
      stats: analytics,
      summary: buildFallbackSummary(analytics, unit),
      source: "fallback",
      aiAvailable: false,
      note: "Gemini summary is temporarily unavailable — showing calculated summary instead.",
      disclaimer: "Informational summary only — not medical advice or a diagnosis.",
      generatedAt: now.toISOString(),
    };
  }
}
