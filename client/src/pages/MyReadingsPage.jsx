import { useMemo, useState } from "react";
import {
  SLOTS,
  addDays,
  computeStats,
  formatFullDate,
  formatNumber,
  formatShortDate,
  formatTime,
  getStatus,
  groupReadingsByDate,
  localISO,
  STATUS_LABELS,
} from "../utils/glucose.js";
import SummaryCard from "../components/SummaryCard.jsx";
import { GlucoseBarChart } from "../components/Charts.jsx";
import {
  IconChevronLeft,
  IconChevronRight,
  IconSearch,
} from "../components/Icons.jsx";

export default function MyReadingsPage({
  readings,
  unit,
  thresholds,
  loading,
}) {
  const [periodMode, setPeriodMode] = useState("weekly"); // "daily" | "weekly"
  const [dayOffset, setDayOffset] = useState(0);
  const [weekOffset, setWeekOffset] = useState(0);
  const [dateSearch, setDateSearch] = useState("");
  const [slotFilter, setSlotFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const { rangeDates, periodLabel, canGoNext } = useMemo(() => {
    if (periodMode === "daily") {
      const target = localISO(addDays(new Date(), dayOffset));
      return {
        rangeDates: [target],
        periodLabel: dayOffset === 0 ? `Today · ${formatShortDate(target)}` : formatFullDate(target),
        canGoNext: dayOffset < 0,
      };
    }
    const end = addDays(new Date(), weekOffset * 7);
    const dates = [];
    for (let i = 6; i >= 0; i--) dates.push(localISO(addDays(end, -i)));
    return {
      rangeDates: dates,
      periodLabel: `${formatShortDate(dates[0])} – ${formatShortDate(dates[6])}`,
      canGoNext: weekOffset < 0,
    };
  }, [periodMode, dayOffset, weekOffset]);

  const byDate = useMemo(() => groupReadingsByDate(readings), [readings]);

  const periodReadings = useMemo(() => {
    const set = new Set(rangeDates);
    return readings.filter((r) => set.has(r.date));
  }, [readings, rangeDates]);

  const periodStats = useMemo(
    () => computeStats(periodReadings.map((r) => r.value)),
    [periodReadings]
  );

  const periodCounts = useMemo(() => {
    let normal = 0;
    let high = 0;
    let low = 0;
    for (const r of periodReadings) {
      const st = getStatus(r.value, thresholds);
      if (st === "high") high++;
      else if (st === "low") low++;
      else normal++;
    }
    return { normal, high, low };
  }, [periodReadings, thresholds]);

  const filtered = useMemo(() => {
    const startISO = rangeDates[0];
    const endISO = rangeDates[rangeDates.length - 1];
    return readings.filter((r) => {
      if (!dateSearch.trim() && (r.date < startISO || r.date > endISO)) return false;
      if (dateSearch.trim() && !r.date.includes(dateSearch.trim())) return false;
      if (slotFilter !== "all" && r.slot !== slotFilter) return false;
      if (statusFilter !== "all" && getStatus(r.value, thresholds) !== statusFilter) return false;
      return true;
    });
  }, [readings, rangeDates, dateSearch, slotFilter, statusFilter, thresholds]);

  const hasFilters = Boolean(dateSearch || slotFilter !== "all" || statusFilter !== "all");

  const resetFilters = () => {
    setDateSearch("");
    setSlotFilter("all");
    setStatusFilter("all");
  };

  const stepPeriod = (delta) => {
    if (periodMode === "daily") setDayOffset((d) => Math.min(0, d + delta));
    else setWeekOffset((w) => Math.min(0, w + delta));
  };

  return (
    <div className="section-block">
      <div className="section-heading">
        <div>
          <h2>My Readings</h2>
          <p className="page-sub">
            {periodMode === "daily" ? "Daily" : "Weekly"} report dashboard and readings log
          </p>
        </div>
        <div className="header-actions">
          <div className="seg-toggle" role="tablist" aria-label="Report period">
            <button
              type="button"
              role="tab"
              aria-selected={periodMode === "daily"}
              className={`seg-btn ${periodMode === "daily" ? "active" : ""}`}
              onClick={() => setPeriodMode("daily")}
            >
              Daily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={periodMode === "weekly"}
              className={`seg-btn ${periodMode === "weekly" ? "active" : ""}`}
              onClick={() => setPeriodMode("weekly")}
            >
              Weekly
            </button>
          </div>
          {!dateSearch.trim() && (
            <div className="period-nav">
              <button
                type="button"
                className="icon-btn"
                onClick={() => stepPeriod(-1)}
                aria-label={`Previous ${periodMode === "daily" ? "day" : "week"}`}
              >
                <IconChevronLeft size={17} />
              </button>
              <span className="period-title compact-title">{periodLabel}</span>
              <button
                type="button"
                className="icon-btn"
                disabled={!canGoNext}
                onClick={() => stepPeriod(1)}
                aria-label={`Next ${periodMode === "daily" ? "day" : "week"}`}
              >
                <IconChevronRight size={17} />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="card readings-report-card">
        {/* Daily / Weekly Report Stats */}
        <div className="kpi-grid">
          <SummaryCard
            label={periodMode === "daily" ? "Day average" : "Week average"}
            value={periodStats.empty ? "—" : `${formatNumber(periodStats.average, unit, 1)} ${unit}`}
            meta={periodStats.empty ? "No readings" : `${periodStats.count} reading${periodStats.count === 1 ? "" : "s"}`}
            tone={periodStats.empty ? "neutral" : getStatus(periodStats.average, thresholds)}
          />
          <SummaryCard
            label="Highest"
            value={periodStats.empty ? "—" : `${formatNumber(periodStats.highest, unit, 0)} ${unit}`}
            meta={periodMode === "daily" ? "Today's peak" : "Week's peak"}
            tone={periodStats.empty ? "neutral" : getStatus(periodStats.highest, thresholds)}
          />
          <SummaryCard
            label="Lowest"
            value={periodStats.empty ? "—" : `${formatNumber(periodStats.lowest, unit, 0)} ${unit}`}
            meta={periodMode === "daily" ? "Today's low" : "Week's low"}
            tone={periodStats.empty ? "neutral" : getStatus(periodStats.lowest, thresholds)}
          />
          <SummaryCard
            label="Status split"
            value={periodStats.empty ? "0" : `${periodStats.count}`}
            meta={periodMode === "daily" ? "Out of 4 slots" : "Total readings"}
            tone="neutral"
          >
            {!periodStats.empty && (
              <div className="mini-status-pills">
                <span className="status-badge badge-normal">{periodCounts.normal} Normal</span>
                <span className="status-badge badge-high">{periodCounts.high} High</span>
                <span className="status-badge badge-low">{periodCounts.low} Low</span>
              </div>
            )}
          </SummaryCard>
        </div>

        {/* Daily / Weekly Bar Chart */}
        {!loading && !periodStats.empty && (
          <GlucoseBarChart
            readings={periodReadings}
            rangeDates={rangeDates}
            byDate={byDate}
            isWeekly={true}
            unit={unit}
            thresholds={thresholds}
          />
        )}

        {/* Compact inline filters */}
        <div className="compact-filters">
          <div className="input-with-icon">
            <IconSearch size={15} />
            <input
              type="text"
              placeholder="Filter by date (e.g. 2026-12-27)"
              value={dateSearch}
              onChange={(e) => setDateSearch(e.target.value)}
            />
          </div>
          <select aria-label="Filter by slot" value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)}>
            <option value="all">All slots</option>
            {SLOTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All statuses</option>
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="low">Low</option>
          </select>
          {hasFilters && (
            <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
              Clear
            </button>
          )}
        </div>

        {loading ? (
          <p className="muted-msg">Loading readings…</p>
        ) : !readings.length ? (
          <div className="empty-box">
            <p>No readings recorded yet. Add your first reading in Dashboard above.</p>
          </div>
        ) : !filtered.length ? (
          <div className="empty-box">
            <p>No readings found{!dateSearch.trim() ? ` for ${periodLabel}` : ""}.</p>
            {hasFilters && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="table-wrap desktop-only">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Time</th>
                    <th>Slot</th>
                    <th>Value</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r) => {
                    const st = getStatus(r.value, thresholds);
                    return (
                      <tr key={r.id}>
                        <td className="mono-date">{r.date}</td>
                        <td className="muted-cell">{formatTime(r.created_at)}</td>
                        <td><strong>{r.slot}</strong></td>
                        <td><span className="reading-num">{formatNumber(r.value, unit, 0)} <small>{unit}</small></span></td>
                        <td><span className={`status-badge badge-${st}`}>{STATUS_LABELS[st]}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards">
              {filtered.map((r) => {
                const st = getStatus(r.value, thresholds);
                return (
                  <div key={r.id} className="reading-mobile-card">
                    <div className="rmc-top">
                      <div>
                        <strong>{r.slot}</strong>
                        <small>{r.date} · {formatTime(r.created_at)}</small>
                      </div>
                      <span className={`status-badge badge-${st}`}>{STATUS_LABELS[st]}</span>
                    </div>
                    <div className="rmc-bottom">
                      <span className="reading-num big">{formatNumber(r.value, unit, 0)} <small>{unit}</small></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
