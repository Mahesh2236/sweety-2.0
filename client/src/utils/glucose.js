// Exact reading-slot definitions preserved from the backend (server/src/validation.js)
export const SLOTS = [
  "Morning fasting",
  "After breakfast",
  "After lunch",
  "After dinner",
];

export const SLOT_SHORT = {
  "Morning fasting": "Fasting",
  "After breakfast": "After breakfast",
  "After lunch": "After lunch",
  "After dinner": "After dinner",
};

export const SLOT_COMPACT = {
  "Morning fasting": "Fasting",
  "After breakfast": "Breakfast",
  "After lunch": "Lunch",
  "After dinner": "Dinner",
};

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const MGDL_PER_MMOL = 18.0182;

export const localISO = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const todayISO = () => localISO(new Date());

export const parseISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export const formatShortDate = (iso) =>
  parseISO(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export const formatFullDate = (iso) =>
  parseISO(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

export const formatMonthTitle = (year, month) =>
  new Date(year, month, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });

export const formatTime = (isoTimestamp) => {
  if (!isoTimestamp) return "—";
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};

export const getDaysInMonth = (year, month) => new Date(year, month + 1, 0).getDate();

export const getMonthDates = (year, month) => {
  const count = getDaysInMonth(year, month);
  const dates = [];
  for (let day = 1; day <= count; day++) {
    dates.push(`${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
  }
  return dates;
};

export const convertGlucose = (mgdl, unit = "mg/dl") => {
  if (mgdl === null || mgdl === undefined || Number.isNaN(Number(mgdl))) return null;
  const n = Number(mgdl);
  if (unit === "mmol/L") return Math.round((n / MGDL_PER_MMOL) * 10) / 10;
  return n;
};

export const formatNumber = (mgdl, unit = "mg/dl", decimals = 1) => {
  const val = convertGlucose(mgdl, unit);
  if (val === null) return "—";
  if (unit === "mmol/L") return val.toFixed(1);
  return decimals === 0 ? String(Math.round(val)) : Number(val).toFixed(decimals);
};

export const formatReading = (mgdl, unit = "mg/dl", decimals = 0) => {
  const num = formatNumber(mgdl, unit, decimals);
  return num === "—" ? "—" : `${num} ${unit}`;
};

// Always converts user input back to whole-number mg/dl when saving to the backend.
export const toMgdlForSave = (raw, unit = "mg/dl") => {
  if (raw === "" || raw === null || raw === undefined) return "";
  const num = Number(raw);
  if (Number.isNaN(num)) return raw;
  if (unit === "mmol/L") return Math.round(num * MGDL_PER_MMOL);
  return num;
};

export const getThresholds = (user) => ({
  low: Number(user?.low_threshold ?? 70),
  high: Number(user?.high_threshold ?? 180),
});

export const getStatus = (mgdl, thresholds = { low: 70, high: 180 }) => {
  const v = Number(mgdl);
  if (v < thresholds.low) return "low";
  if (v > thresholds.high) return "high";
  return "normal";
};

export const STATUS_LABELS = {
  low: "Low",
  normal: "Normal",
  high: "High",
  missing: "Missing",
};

export const computeStats = (values) => {
  if (!values.length) {
    return { count: 0, highest: null, lowest: null, average: null, empty: true };
  }
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    count: values.length,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((sum / values.length) * 10) / 10,
    empty: false,
  };
};

export const groupReadingsByDate = (readings) => {
  const map = new Map();
  for (const r of readings) {
    if (!map.has(r.date)) map.set(r.date, []);
    map.get(r.date).push(r);
  }
  for (const list of map.values()) {
    list.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
  }
  return map;
};

export const emptySlotMap = () => Object.fromEntries(SLOTS.map((s) => [s, ""]));

const escapeCsv = (val) => {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const exportMonthlyCsv = ({ year, month, monthDates, byDate, unit, thresholds, userName }) => {
  const monthKey = `${year}-${String(month + 1).padStart(2, "0")}`;
  const header = [
    "Date",
    ...SLOTS.map((s) => `${s} (${unit})`),
    `Daily Average (${unit})`,
    "Completed Slots",
  ];
  const rows = [header.map(escapeCsv).join(",")];
  for (const date of monthDates) {
    const list = byDate.get(date) || [];
    const slotMap = new Map(list.map((r) => [r.slot, r]));
    const values = SLOTS.map((s) => {
      const r = slotMap.get(s);
      if (!r) return "";
      const st = STATUS_LABELS[getStatus(r.value, thresholds)];
      return `${formatNumber(r.value, unit, 0)} (${st})`;
    });
    const avg = list.length
      ? formatNumber(list.reduce((sum, r) => sum + r.value, 0) / list.length, unit, 1)
      : "";
    rows.push([date, ...values, avg, `${list.length}/4`].map(escapeCsv).join(","));
  }
  const meta = [
    `# Sweety Blood Glucose Report - ${formatMonthTitle(year, month)}`,
    `# User: ${userName || "User"} | Unit: ${unit} | Normal range: ${formatNumber(thresholds.low, unit, 0)}-${formatNumber(thresholds.high, unit, 0)} ${unit}`,
  ];
  const blob = new Blob([[...meta, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sweety-report-${monthKey}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
