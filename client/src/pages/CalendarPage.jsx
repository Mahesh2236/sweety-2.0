import { useMemo, useState } from "react";
import {
  SLOTS,
  WEEKDAYS,
  formatFullDate,
  formatMonthTitle,
  formatNumber,
  getMonthDates,
  getStatus,
  groupReadingsByDate,
  parseISO,
  todayISO,
} from "../utils/glucose.js";
import { IconChevronLeft, IconChevronRight } from "../components/Icons.jsx";

export default function CalendarPage({ readings, unit, thresholds }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  const today = todayISO();

  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState(today);

  const monthKey = selectedYear * 12 + selectedMonth;
  const currentKey = currentYear * 12 + currentMonth;
  const canGoNext = monthKey < currentKey;

  const monthDates = useMemo(
    () => getMonthDates(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const byDate = useMemo(() => groupReadingsByDate(readings), [readings]);

  const leadingBlanks = useMemo(() => {
    if (!monthDates.length) return 0;
    return (parseISO(monthDates[0]).getDay() + 6) % 7;
  }, [monthDates]);

  const goMonth = (delta) => {
    const nextKey = monthKey + delta;
    if (nextKey > currentKey) return;
    setSelectedYear(Math.floor(nextKey / 12));
    setSelectedMonth(nextKey % 12);
  };

  const selectedDayReadings = byDate.get(selectedDate) || [];
  const selectedSlotMap = new Map(selectedDayReadings.map((r) => [r.slot, r]));

  return (
    <div className="section-block">
      <div className="section-heading">
        <div>
          <h2>Calendar</h2>
          <p className="page-sub">Click any date to inspect its readings</p>
        </div>
        <div className="period-nav">
          <button type="button" className="icon-btn" onClick={() => goMonth(-1)} aria-label="Previous month">
            <IconChevronLeft size={17} />
          </button>
          <span className="period-title">{formatMonthTitle(selectedYear, selectedMonth)}</span>
          <button type="button" className="icon-btn" disabled={!canGoNext} onClick={() => goMonth(1)} aria-label="Next month">
            <IconChevronRight size={17} />
          </button>
        </div>
      </div>

      <div className="card">
        <div className="cal-legend-inline">
          <span><i className="status-dot dot-normal" /> Complete (4/4)</span>
          <span><i className="status-dot dot-low" /> Incomplete (1–3/4)</span>
          <span><i className="status-dot dot-missing" /> Missing</span>
        </div>

        <div className="cal-grid cal-header">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>
        <div className="cal-grid">
          {Array.from({ length: leadingBlanks }).map((_, i) => (
            <div key={`blank-${i}`} className="cal-cell cal-blank" />
          ))}
          {monthDates.map((d) => {
            const list = byDate.get(d) || [];
            const count = list.length;
            const isFuture = d > today;
            const isToday = d === today;
            const isSelected = d === selectedDate;
            const completionClass = isFuture
              ? "cal-future"
              : count >= 4
              ? "cal-complete"
              : count > 0
              ? "cal-incomplete"
              : "cal-missing";

            return (
              <button
                key={d}
                type="button"
                disabled={isFuture}
                className={`cal-cell cal-cell-compact ${completionClass} ${isToday ? "cal-today" : ""} ${isSelected ? "cal-selected" : ""}`}
                onClick={() => setSelectedDate(d)}
                aria-label={`${d}, ${count} of 4 readings`}
              >
                <div className="cal-cell-top">
                  <span className="cal-num">{Number(d.slice(8))}</span>
                  {!isFuture && (
                    <span className={`cal-count ${count >= 4 ? "cnt-done" : count > 0 ? "cnt-part" : "cnt-none"}`}>
                      {count}/4
                    </span>
                  )}
                </div>
                {list.length > 0 && (
                  <div className="cal-dots">
                    {list.map((r) => (
                      <i key={r.id} className={`status-dot dot-${getStatus(r.value, thresholds)}`} />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Compact read-only strip for the selected date */}
        <div className="cal-day-strip">
          <strong className="cal-strip-date">
            {formatFullDate(selectedDate)}
            <small>{selectedDayReadings.length}/4 logged</small>
          </strong>
          <div className="cal-strip-slots">
            {SLOTS.map((slot) => {
              const r = selectedSlotMap.get(slot);
              if (!r) {
                return (
                  <span key={slot} className="status-badge badge-missing">
                    {slot}: —
                  </span>
                );
              }
              const st = getStatus(r.value, thresholds);
              return (
                <span key={slot} className={`status-badge badge-${st}`}>
                  {slot}: {formatNumber(r.value, unit, 0)} {unit}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
