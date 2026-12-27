import { isValidISODate, todayISO } from "./validation.js";

export function computeStats(values) {
  if (!values.length)
    return { count: 0, highest: null, lowest: null, average: null, empty: true };
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    count: values.length,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((sum / values.length) * 10) / 10,
    empty: false,
  };
}

// Returns inclusive [from, to] ISO dates for a report type.
export function reportRange(type, dateISO, now = new Date()) {
  const hasDate = dateISO !== undefined && dateISO !== null && dateISO !== "";
  if (hasDate && !isValidISODate(dateISO)) return null;
  const refISO = hasDate ? dateISO : todayISO(now);

  if (type === "daily") {
    return { from: refISO, to: refISO };
  }
  if (type === "month-to-date") {
    return { from: `${refISO.slice(0, 8)}01`, to: refISO };
  }
  if (type === "previous-month" || type === "monthly") {
    const [year, month] = refISO.split("-").map(Number); // 1-based month
    const first = new Date(Date.UTC(year, month - 2, 1));
    const last = new Date(Date.UTC(year, month - 1, 0));
    return {
      from: first.toISOString().slice(0, 10),
      to: last.toISOString().slice(0, 10),
    };
  }
  return null;
}
