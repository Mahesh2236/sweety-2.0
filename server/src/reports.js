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
  if (type === "daily") {
    const d = dateISO || now.toISOString().slice(0, 10);
    return { from: d, to: d };
  }
  if (type === "month-to-date") {
    const to = now.toISOString().slice(0, 10);
    return { from: `${to.slice(0, 8)}01`, to };
  }
  if (type === "previous-month") {
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
    return {
      from: first.toISOString().slice(0, 10),
      to: last.toISOString().slice(0, 10),
    };
  }
  return null;
}
