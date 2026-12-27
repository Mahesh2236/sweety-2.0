import { useMemo, useState } from "react";
import {
  SLOTS,
  computeStats,
  exportMonthlyCsv,
  formatMonthTitle,
  formatNumber,
  getMonthDates,
  getStatus,
  groupReadingsByDate,
  todayISO,
} from "../utils/glucose.js";
import SummaryCard from "../components/SummaryCard.jsx";
import { DistributionDonut, GlucoseBarChart, SlotComparisonChart } from "../components/Charts.jsx";
import {
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconPrinter,
} from "../components/Icons.jsx";

export default function MonthlyReportsPage({ user, readings, unit, thresholds, loading }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const today = todayISO();

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [showTable, setShowTable] = useState(false);
  const [tableWeekIdx, setTableWeekIdx] = useState(-1); // -1 = latest week in month

  const monthKey = selectedYear * 12 + selectedMonth;
  const currentKey = currentYear * 12 + currentMonth;
  const canGoNext = monthKey < currentKey;

  const monthDates = useMemo(
    () => getMonthDates(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const byDate = useMemo(() => groupReadingsByDate(readings), [readings]);

  const monthReadings = useMemo(() => {
    const set = new Set(monthDates);
    return readings.filter((r) => set.has(r.date));
  }, [readings, monthDates]);

  const stats = useMemo(
    () => computeStats(monthReadings.map((r) => r.value)),
    [monthReadings]
  );

  const distribution = useMemo(() => {
    let normal = 0;
    let low = 0;
    let high = 0;
    for (const r of monthReadings) {
      const st = getStatus(r.value, thresholds);
      if (st === "low") low++;
      else if (st === "high") high++;
      else normal++;
    }
    return { normal, low, high };
  }, [monthReadings, thresholds]);

  const slotAverages = useMemo(
    () =>
      SLOTS.map((slot) => {
        const vals = monthReadings.filter((r) => r.slot === slot).map((r) => r.value);
        const s = computeStats(vals);
        return { slot, avg: s.average, count: s.count };
      }),
    [monthReadings]
  );

  const goMonth = (delta) => {
    const nextKey = monthKey + delta;
    if (nextKey > currentKey) return;
    setSelectedYear(Math.floor(nextKey / 12));
    setSelectedMonth(nextKey % 12);
    setTableWeekIdx(-1);
  };

  // Split elapsed dates of the selected month into 7-day chunks for the weekly breakdown table.
  const monthWeeks = useMemo(() => {
    const elapsed = monthDates.filter((d) => d <= today);
    const chunks = [];
    for (let i = 0; i < elapsed.length; i += 7) {
      chunks.push(elapsed.slice(i, i + 7));
    }
    return chunks;
  }, [monthDates, today]);

  const activeWeekIdx = monthWeeks.length
    ? Math.max(0, Math.min(monthWeeks.length - 1, tableWeekIdx === -1 ? monthWeeks.length - 1 : tableWeekIdx))
    : 0;
  const activeWeekDates = monthWeeks[activeWeekIdx] || [];
  const activeWeekLabel = activeWeekDates.length
    ? `Week ${activeWeekIdx + 1} (${Number(activeWeekDates[0].slice(8))}–${Number(activeWeekDates[activeWeekDates.length - 1].slice(8))} ${new Date(selectedYear, selectedMonth, 1).toLocaleDateString(undefined, { month: "short" })})`
    : "";

  const handlePrintPdf = () => {
    const prevTitle = document.title;
    const key = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
    document.title = `Sweety-Monthly-Report-${key}`;
    window.print();
    setTimeout(() => { document.title = prevTitle; }, 500);
  };

  const handleCsv = () => {
    exportMonthlyCsv({
      year: selectedYear,
      month: selectedMonth,
      monthDates,
      byDate,
      unit,
      thresholds,
      userName: user?.name,
    });
  };

  const title = formatMonthTitle(selectedYear, selectedMonth);

  return (
    <div className="section-block report-page">
      <div className="print-header">
        <h1>Sweety – Monthly Blood Glucose Overview</h1>
        <p>
          {title} · {user?.name} ({user?.email}) · Unit: {unit} · Normal:{" "}
          {formatNumber(thresholds.low, unit, 0)}–{formatNumber(thresholds.high, unit, 0)} {unit}
        </p>
      </div>

      <div className="section-heading">
        <div>
          <h2>Monthly Overview</h2>
          <p className="page-sub">Trend chart, summary stats, and slot averages for {title}</p>
        </div>
        <div className="header-actions no-print">
          <div className="period-nav">
            <button type="button" className="icon-btn" onClick={() => goMonth(-1)} aria-label="Previous month">
              <IconChevronLeft size={17} />
            </button>
            <span className="period-title">{title}</span>
            <button type="button" className="icon-btn" disabled={!canGoNext} onClick={() => goMonth(1)} aria-label="Next month">
              <IconChevronRight size={17} />
            </button>
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={handleCsv} disabled={!monthReadings.length}>
            <IconDownload size={15} /> CSV
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={handlePrintPdf} title="Save as PDF or print">
            <IconPrinter size={15} /> PDF
          </button>
        </div>
      </div>

      {loading ? (
        <div className="card"><p className="muted-msg">Loading monthly overview…</p></div>
      ) : (
        <div className="card monthly-card">
          {/* Compact 3-stat strip */}
          <div className="kpi-grid kpi-grid-3">
            <SummaryCard
              label="Monthly average"
              value={stats.empty ? "—" : `${formatNumber(stats.average, unit, 1)} ${unit}`}
              meta={stats.empty ? "No readings this month" : `${stats.count} total reading${stats.count === 1 ? "" : "s"}`}
              tone={stats.empty ? "neutral" : getStatus(stats.average, thresholds)}
            />
            <SummaryCard
              label="Highest reading"
              value={stats.empty ? "—" : `${formatNumber(stats.highest, unit, 0)} ${unit}`}
              meta={stats.empty ? "—" : "Peak this month"}
              tone={stats.empty ? "neutral" : getStatus(stats.highest, thresholds)}
            />
            <SummaryCard
              label="Lowest reading"
              value={stats.empty ? "—" : `${formatNumber(stats.lowest, unit, 0)} ${unit}`}
              meta={stats.empty ? "—" : "Lowest this month"}
              tone={stats.empty ? "neutral" : getStatus(stats.lowest, thresholds)}
            />
          </div>

          {stats.empty ? (
            <div className="empty-box" style={{ marginTop: 18 }}>
              <p>No readings recorded in {title}.</p>
            </div>
          ) : (
            <>
              <div className="monthly-chart-block">
                <GlucoseBarChart
                  readings={monthReadings}
                  rangeDates={monthDates}
                  byDate={byDate}
                  isWeekly={false}
                  unit={unit}
                  thresholds={thresholds}
                />
              </div>

              <div className="report-grid-2">
                <div className="sub-panel">
                  <h3>Distribution</h3>
                  <DistributionDonut
                    normal={distribution.normal}
                    low={distribution.low}
                    high={distribution.high}
                  />
                </div>
                <div className="sub-panel">
                  <h3>Four-slot averages</h3>
                  <SlotComparisonChart
                    slotAverages={slotAverages}
                    unit={unit}
                    thresholds={thresholds}
                  />
                </div>
              </div>

              {/* Optional expandable detailed table so dashboard stays clean */}
              <div className="table-toggle-row no-print">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowTable((v) => !v)}
                >
                  {showTable ? "Hide daily breakdown table" : "View daily breakdown table"}
                </button>
              </div>

              {(showTable) && (
                <>
                  {monthWeeks.length > 1 && (
                    <div className="table-toggle-row no-print" style={{ marginTop: 10 }}>
                      <div className="period-nav">
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={activeWeekIdx <= 0}
                          onClick={() => setTableWeekIdx(activeWeekIdx - 1)}
                          aria-label="Previous week"
                        >
                          <IconChevronLeft size={16} />
                        </button>
                        <span className="period-title compact-title" style={{ minWidth: 158 }}>
                          {activeWeekLabel}
                        </span>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={activeWeekIdx >= monthWeeks.length - 1}
                          onClick={() => setTableWeekIdx(activeWeekIdx + 1)}
                          aria-label="Next week"
                        >
                          <IconChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="table-wrap no-print" style={{ marginTop: 12 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          {SLOTS.map((s) => (
                            <th key={s}>{s}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {activeWeekDates.map((d) => {
                          const list = byDate.get(d) || [];
                          const slotMap = new Map(list.map((r) => [r.slot, r]));
                          return (
                            <tr key={d}>
                              <td className="mono-date">{d}</td>
                              {SLOTS.map((s) => {
                                const r = slotMap.get(s);
                                if (!r) return <td key={s} className="missing-cell">—</td>;
                                const st = getStatus(r.value, thresholds);
                                return (
                                  <td key={s}>
                                    <span className={`status-badge badge-${st}`}>
                                      {formatNumber(r.value, unit, 0)}
                                    </span>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* Complete monthly readings table — always included in downloaded PDF / print */}
              <div className="print-only print-table-block">
                <h3 className="print-section-title">Complete Monthly Readings Table ({unit})</h3>
                <table className="print-data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      {SLOTS.map((s) => (
                        <th key={s}>{s}</th>
                      ))}
                      <th>Daily Avg</th>
                      <th>Logged</th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthDates.filter((d) => d <= today).map((d) => {
                      const list = byDate.get(d) || [];
                      const slotMap = new Map(list.map((r) => [r.slot, r]));
                      const avg = list.length
                        ? list.reduce((sum, r) => sum + r.value, 0) / list.length
                        : null;
                      return (
                        <tr key={d}>
                          <td className="mono-date">{d}</td>
                          {SLOTS.map((s) => {
                            const r = slotMap.get(s);
                            if (!r) return <td key={s} className="print-missing">—</td>;
                            const st = getStatus(r.value, thresholds);
                            return (
                              <td key={s} className={`print-val-${st}`}>
                                {formatNumber(r.value, unit, 0)} ({st === "normal" ? "N" : st === "high" ? "H" : "L"})
                              </td>
                            );
                          })}
                          <td>{avg === null ? "—" : formatNumber(avg, unit, 1)}</td>
                          <td>{list.length}/4</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="print-legend">Status key: N = Normal · H = High (&gt;{formatNumber(thresholds.high, unit, 0)} {unit}) · L = Low (&lt;{formatNumber(thresholds.low, unit, 0)} {unit})</p>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
