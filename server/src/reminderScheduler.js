import cron from "node-cron";
import { SLOTS } from "./validation.js";
import { sendReminderPush } from "./firebaseService.js";

// Scheduled reminder times (local user time, 24h) + 3-hour grace window.
export const SLOT_SCHEDULE = [
  { slot: "Morning fasting", time: "09:00", minutes: 9 * 60 },
  { slot: "After breakfast", time: "11:30", minutes: 11 * 60 + 30 },
  { slot: "After lunch", time: "15:00", minutes: 15 * 60 },
  { slot: "After dinner", time: "22:00", minutes: 22 * 60 },
];
const WINDOW_MINUTES = 180;

export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== "string") return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getLocalDateAndMinutes(now = new Date(), timeZone = "Asia/Kolkata") {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : "Asia/Kolkata";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t)?.value;
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutesNow: hour * 60 + minute,
    timeZone: safeTz,
  };
}

export function getDueMissingSlots({ minutesNow, loggedSlots }) {
  const logged = new Set(loggedSlots);
  return SLOT_SCHEDULE.filter(
    (s) => !logged.has(s.slot) && minutesNow >= s.minutes && minutesNow <= s.minutes + WINDOW_MINUTES
  ).map((s) => s.slot);
}

export async function getMissingSlotsToday({ db, user, now = new Date() }) {
  const local = getLocalDateAndMinutes(now, user.timezone || "Asia/Kolkata");
  const { rows: readingRows } = await db.query(
    "SELECT slot FROM readings WHERE user_id=$1 AND date=$2",
    [user.id, local.date]
  );
  const { rows: logRows } = await db.query(
    "SELECT slot, status, sent_at FROM reminder_logs WHERE user_id=$1 AND date=$2",
    [user.id, local.date]
  );
  const loggedSet = new Set(readingRows.map((r) => r.slot));
  const sentMap = new Map(logRows.map((l) => [l.slot, l]));

  return {
    date: local.date,
    timezone: local.timeZone,
    slots: SLOTS.map((slot) => {
      const sched = SLOT_SCHEDULE.find((s) => s.slot === slot);
      const log = sentMap.get(slot);
      return {
        slot,
        scheduledTime: sched.time,
        completed: loggedSet.has(slot),
        reminderSent: Boolean(log),
        reminderStatus: log?.status || null,
      };
    }),
  };
}

/**
 * Checks opted-in users in their own timezone and sends privacy-safe reminders
 * only for missing slots that have not already been reminded today.
 */
export async function runReminderCheck({ db, now = new Date(), messaging = undefined }) {
  const { rows: users } = await db.query(
    "SELECT id, timezone FROM users WHERE reminders_enabled = true"
  );
  const summary = { checked: users.length, sent: 0, skipped: 0 };

  for (const user of users) {
    const local = getLocalDateAndMinutes(now, user.timezone || "Asia/Kolkata");
    const { rows: readingRows } = await db.query(
      "SELECT slot FROM readings WHERE user_id=$1 AND date=$2",
      [user.id, local.date]
    );
    const dueSlots = getDueMissingSlots({
      minutesNow: local.minutesNow,
      loggedSlots: readingRows.map((r) => r.slot),
    });
    if (!dueSlots.length) continue;

    const { rows: tokenRows } = await db.query(
      "SELECT token FROM push_tokens WHERE user_id=$1",
      [user.id]
    );
    const tokens = tokenRows.map((t) => t.token);

    for (const slot of dueSlots) {
      // Reserve slot atomically via UNIQUE (user_id, date, slot) to prevent duplicates.
      const { rows: reserved } = await db.query(
        `INSERT INTO reminder_logs (user_id, date, slot, status)
         VALUES ($1,$2,$3,'pending')
         ON CONFLICT (user_id, date, slot) DO NOTHING
         RETURNING id`,
        [user.id, local.date, slot]
      );
      if (!reserved.length) {
        summary.skipped++;
        continue;
      }

      const result = await sendReminderPush({ tokens, slot, messaging });
      await db.query("UPDATE reminder_logs SET status=$1 WHERE id=$2", [
        result.status,
        reserved[0].id,
      ]);

      if (result.invalidTokens?.length) {
        for (const badToken of result.invalidTokens) {
          await db.query("DELETE FROM push_tokens WHERE user_id=$1 AND token=$2", [
            user.id,
            badToken,
          ]);
        }
      }
      if (result.sent > 0) summary.sent += result.sent;
      else summary.skipped++;
    }
  }
  return summary;
}

export function startReminderScheduler(db) {
  return cron.schedule("*/15 * * * *", async () => {
    try {
      const res = await runReminderCheck({ db });
      if (res.sent > 0) {
        console.log(`Sweety reminder scheduler: sent=${res.sent}, skipped=${res.skipped}`);
      }
    } catch (err) {
      console.error("Sweety reminder scheduler error:", err.message || err);
    }
  });
}
