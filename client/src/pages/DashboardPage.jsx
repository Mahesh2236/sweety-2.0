import { useMemo, useState } from "react";
import {
  SLOTS,
  computeStats,
  formatFullDate,
  formatNumber,
  formatShortDate,
  getStatus,
  STATUS_LABELS,
  todayISO,
} from "../utils/glucose.js";
import SummaryCard from "../components/SummaryCard.jsx";
import SlotEntryGrid from "../components/SlotEntryGrid.jsx";
import SweetyAiInsights from "../components/SweetyAiInsights.jsx";
import { IconActivity, IconClock, IconTarget } from "../components/Icons.jsx";

export default function DashboardPage({
  user,
  token,
  readings,
  unit,
  thresholds,
  onSaveReading,
  onDeleteReading,
}) {
  const today = todayISO();
  const [entryDate, setEntryDate] = useState(today);

  const todayReadings = useMemo(
    () =>
      readings
        .filter((r) => r.date === today)
        .sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot)),
    [readings, today]
  );

  const todayStats = useMemo(
    () => computeStats(todayReadings.map((r) => r.value)),
    [todayReadings]
  );

  const completionCount = todayReadings.length;
  const completionPct = Math.round((completionCount / 4) * 100);

  const latestReading = useMemo(() => {
    if (!readings.length) return null;
    return [...readings].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return SLOTS.indexOf(b.slot) - SLOTS.indexOf(a.slot);
    })[0];
  }, [readings]);

  const latestStatus = latestReading ? getStatus(latestReading.value, thresholds) : "missing";
  const avgStatus = todayStats.empty ? "missing" : getStatus(todayStats.average, thresholds);

  return (
    <div className="section-block">
      <div className="section-heading">
        <div>
          <h1>Hello, {user?.name?.split(" ")[0] || "there"}</h1>
          <p className="page-sub">
            {formatFullDate(today)} · Normal range {formatNumber(thresholds.low, unit, 0)}–{formatNumber(thresholds.high, unit, 0)} {unit}
          </p>
        </div>
      </div>

      {/* Compact Today Summary */}
      <div className="kpi-grid kpi-grid-3">
        <SummaryCard
          label="Today's progress"
          value={`${completionCount}/4`}
          meta={completionCount === 4 ? "All slots logged" : `${4 - completionCount} slot${4 - completionCount === 1 ? "" : "s"} left`}
          tone={completionCount === 4 ? "normal" : completionCount > 0 ? "low" : "neutral"}
          icon={IconTarget}
        >
          <div className="progress-track" aria-label={`${completionPct}% complete`}>
            <div className="progress-fill" style={{ width: `${completionPct}%` }} />
          </div>
        </SummaryCard>

        <SummaryCard
          label="Latest reading"
          value={latestReading ? `${formatNumber(latestReading.value, unit, 0)} ${unit}` : "—"}
          meta={
            latestReading
              ? `${latestReading.slot} · ${formatShortDate(latestReading.date)}`
              : "No readings logged yet"
          }
          tone={latestStatus === "missing" ? "neutral" : latestStatus}
          icon={IconClock}
        >
          {latestReading && (
            <span className={`status-badge badge-${latestStatus} kpi-badge`}>
              {STATUS_LABELS[latestStatus]}
            </span>
          )}
        </SummaryCard>

        <SummaryCard
          label="Today's average"
          value={todayStats.empty ? "—" : `${formatNumber(todayStats.average, unit, 1)} ${unit}`}
          meta={
            todayStats.empty
              ? "Log a reading below"
              : `Range ${formatNumber(todayStats.lowest, unit, 0)}–${formatNumber(todayStats.highest, unit, 0)} ${unit}`
          }
          tone={avgStatus === "missing" ? "neutral" : avgStatus}
          icon={IconActivity}
        />
      </div>

      {/* Quick 4-Slot Entry */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Quick add reading</h2>
            <p className="card-sub">Log or update all four daily slots in one place</p>
          </div>
          <div className="date-picker-bar">
            <label className="inline-label">
              <span>Date</span>
              <input
                type="date"
                max={today}
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
            </label>
            {entryDate !== today && (
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setEntryDate(today)}>
                Today
              </button>
            )}
          </div>
        </div>
        <SlotEntryGrid
          date={entryDate}
          readings={readings}
          unit={unit}
          thresholds={thresholds}
          onSave={onSaveReading}
          onDelete={onDeleteReading}
        />
      </div>

      <SweetyAiInsights token={token} unit={unit} readingsCount={readings.length} />
    </div>
  );
}
