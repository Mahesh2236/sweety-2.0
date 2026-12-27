import { useCallback, useEffect, useState } from "react";
import { aiApi, remindersApi } from "../services/api.js";
import { isWebPushConfigured, listenForegroundMessages, registerBrowserPushToken } from "../services/push.js";
import { formatNumber } from "../utils/glucose.js";
import { IconAlert, IconCheck } from "./Icons.jsx";

const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Dubai",
  "Asia/Singapore",
  "Australia/Sydney",
];

function renderBoldText(text) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={idx} style={{ color: "var(--ink)", fontWeight: 700 }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    )
  );
}

function parseSummaryBullets(text) {
  if (!text) return [];
  const rawLines = String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length > 1 || rawLines.some((l) => /^[-*•]\s+/.test(l))) {
    return rawLines.map((l) => l.replace(/^[-*•]\s+/, ""));
  }
  return rawLines;
}

export default function SweetyAiInsights({ token, unit, readingsCount }) {
  const [period, setPeriod] = useState("weekly");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [showReminders, setShowReminders] = useState(false);
  const [prefs, setPrefs] = useState({
    reminders_enabled: false,
    timezone: "Asia/Kolkata",
    registered_devices: 0,
    firebase_configured: false,
  });
  const [upcoming, setUpcoming] = useState(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState("");
  const webPushReady = isWebPushConfigured();

  const loadSummary = useCallback(
    async (refresh = false) => {
      if (!token) return;
      setLoading(true);
      setError("");
      try {
        const res = await aiApi.summary(token, period, refresh);
        setData(res);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [token, period]
  );

  useEffect(() => {
    loadSummary(false);
  }, [loadSummary, readingsCount]);

  useEffect(() => {
    let unsub = () => {};
    listenForegroundMessages(async (payload) => {
      const title = payload.notification?.title || "Sweety Reminder";
      const body = payload.notification?.body || "Time to log your reading.";
      try {
        if ("serviceWorker" in navigator && Notification.permission === "granted") {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification(title, {
            body,
            tag: `sweety-fg-${Date.now()}`,
            requireInteraction: true,
          });
        } else if ("Notification" in window && Notification.permission === "granted") {
          new Notification(title, { body });
        }
      } catch {
        // Fallback to in-app alert banner below
      }
      setPrefsMsg(`${title}: ${body}`);
    }).then((fn) => {
      if (typeof fn === "function") unsub = fn;
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!showReminders || !token) return;
    let active = true;
    Promise.all([
      remindersApi.getPreferences(token),
      remindersApi.upcoming(token),
    ])
      .then(([p, u]) => {
        if (!active) return;
        setPrefs(p);
        setUpcoming(u);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [showReminders, token, readingsCount]);

  const handleSavePrefs = async (nextEnabled, nextTimezone) => {
    setSavingPrefs(true);
    setPrefsMsg("");
    setError("");
    try {
      const updated = await remindersApi.updatePreferences(token, {
        reminders_enabled: nextEnabled,
        timezone: nextTimezone,
      });
      setPrefs((prev) => ({ ...prev, ...updated }));
      const nextUpcoming = await remindersApi.upcoming(token);
      setUpcoming(nextUpcoming);
      setPrefsMsg("Reminder preferences saved.");
      setTimeout(() => setPrefsMsg(""), 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleEnableBrowserPush = async () => {
    setPushBusy(true);
    setPrefsMsg("");
    setError("");
    try {
      const fcmToken = await registerBrowserPushToken();
      await remindersApi.registerToken(token, { token: fcmToken, platform: "web" });
      const updated = await remindersApi.getPreferences(token);
      setPrefs(updated);
      setPrefsMsg("Browser notifications enabled on this device.");
    } catch (err) {
      setError(err.message);
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    setPrefsMsg("");
    setError("");
    try {
      const res = await remindersApi.sendTest(token);
      setPrefsMsg(`Test notification sent to ${res.sent} device${res.sent === 1 ? "" : "s"}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setPushBusy(false);
    }
  };

  const stats = data?.stats;

  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h2>Sweety AI Insights</h2>
          <p className="card-sub">
            Plain-language observations from your logged statistics (non-medical)
          </p>
        </div>
        <div className="header-actions">
          <div className="seg-toggle" role="tablist" aria-label="AI summary period">
            <button
              type="button"
              role="tab"
              aria-selected={period === "weekly"}
              className={`seg-btn ${period === "weekly" ? "active" : ""}`}
              onClick={() => setPeriod("weekly")}
            >
              Weekly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={period === "monthly"}
              className={`seg-btn ${period === "monthly" ? "active" : ""}`}
              onClick={() => setPeriod("monthly")}
            >
              Monthly
            </button>
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={loading}
            onClick={() => loadSummary(true)}
          >
            {loading ? "Updating…" : "Refresh"}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowReminders((v) => !v)}
          >
            {showReminders ? "Hide reminders" : "Reminders"}
          </button>
        </div>
      </div>

      {error && (
        <div className="inline-alert alert-error" role="alert" style={{ marginTop: 0, marginBottom: 12 }}>
          <IconAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <p className="muted-msg">Generating summary…</p>
      ) : data ? (
        <div style={{ display: "grid", gap: 12 }}>
          {stats && !stats.empty && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <span className="status-badge badge-missing">
                {stats.totalReadings}/{stats.expectedReadings} logged
              </span>
              <span className="status-badge badge-normal">
                {stats.normalCount} normal
              </span>
              <span className="status-badge badge-high">
                {stats.highCount} high
              </span>
              <span className="status-badge badge-low">
                {stats.lowCount} low
              </span>
              <span className="status-badge badge-missing">
                Avg {formatNumber(stats.average, unit, 1)} {unit}
              </span>
              <span className="status-badge badge-missing">
                {stats.missingReadings} missing
              </span>
            </div>
          )}

          <ul
            style={{
              margin: 0,
              paddingLeft: 18,
              display: "grid",
              gap: 8,
              lineHeight: 1.55,
              fontSize: 14.5,
              color: "var(--ink-secondary)",
            }}
          >
            {parseSummaryBullets(data.summary).map((point, idx) => (
              <li key={idx}>{renderBoldText(point)}</li>
            ))}
          </ul>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
            <small className="field-hint">{data.disclaimer}</small>
            <small className="field-hint">
              {data.source === "gemini" || data.source === "gemini-cached"
                ? "Powered by Google Gemini"
                : data.note || "Calculated summary"}
            </small>
          </div>
        </div>
      ) : null}

      {showReminders && (
        <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--border)", display: "grid", gap: 12 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between" }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={Boolean(prefs.reminders_enabled)}
                disabled={savingPrefs}
                onChange={(e) => handleSavePrefs(e.target.checked, prefs.timezone)}
              />
              Enable missing-reading reminders (no glucose values shown on lock screen)
            </label>
            <label className="inline-label">
              <span>Timezone</span>
              <select
                value={prefs.timezone}
                disabled={savingPrefs}
                onChange={(e) => handleSavePrefs(prefs.reminders_enabled, e.target.value)}
                style={{ width: "auto" }}
              >
                {COMMON_TIMEZONES.includes(prefs.timezone) ? null : (
                  <option value={prefs.timezone}>{prefs.timezone}</option>
                )}
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </label>
          </div>

          {upcoming?.slots && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {upcoming.slots.map((s) => (
                <span
                  key={s.slot}
                  className={`status-badge ${s.completed ? "badge-normal" : "badge-missing"}`}
                >
                  {s.slot} ({s.scheduledTime}): {s.completed ? "Done" : s.reminderSent ? "Reminded" : "Missing"}
                </span>
              ))}
            </div>
          )}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={pushBusy || !webPushReady}
              onClick={handleEnableBrowserPush}
            >
              {pushBusy ? "Working…" : "Enable browser notifications"}
            </button>
            {prefs.registered_devices > 0 && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={pushBusy || !prefs.firebase_configured}
                onClick={handleTestPush}
              >
                Send test notification
              </button>
            )}
            <small className="field-hint">
              {prefs.registered_devices} device{prefs.registered_devices === 1 ? "" : "s"} registered
            </small>
          </div>

          {!webPushReady && (
            <small className="field-hint">
              Browser push config is not set yet — copy client/.env.example to client/.env and add your Firebase Web App config + VAPID key.
            </small>
          )}

          {!prefs.firebase_configured && (
            <small className="field-hint">
              Firebase push credentials are not configured yet — add FIREBASE_SERVICE_ACCOUNT_PATH in server/.env to deliver push notifications.
            </small>
          )}

          {prefsMsg && (
            <div className="inline-alert alert-success" role="status" style={{ marginTop: 0 }}>
              <IconCheck size={16} />
              <span>{prefsMsg}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
