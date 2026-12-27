export const SLOTS = [
  "Morning fasting",
  "After breakfast",
  "After lunch",
  "After dinner",
];

export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isValidISODate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function validateReading({ date, slot, value }, now = new Date()) {
  const errors = [];
  if (!date) errors.push("Date is required.");
  else if (!isValidISODate(date))
    errors.push("Date must be a valid date (YYYY-MM-DD).");
  else if (date > todayISO(now)) errors.push("Date cannot be in the future.");

  if (!slot) errors.push("Slot is required.");
  else if (!SLOTS.includes(slot))
    errors.push(`Slot must be one of: ${SLOTS.join(", ")}.`);

  if (value === undefined || value === null || String(value).trim() === "")
    errors.push("Glucose value is required.");
  else if (!Number.isInteger(Number(value)) || String(value).trim() !== String(Number(value)))
    errors.push("Glucose value must be a whole number.");
  else if (Number(value) < 40 || Number(value) > 600)
    errors.push("Value must be between 40 and 600 mg/dl.");

  return errors;
}

export function validateAuth({ name, email, password }, { requireName = false } = {}) {
  const errors = [];
  if (requireName && !name?.trim()) errors.push("Name is required.");
  if (!email?.trim()) errors.push("Email is required.");
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push("Enter a valid email.");
  if (!password) errors.push("Password is required.");
  else if (password.length < 6) errors.push("Password must be at least 6 characters.");
  return errors;
}
