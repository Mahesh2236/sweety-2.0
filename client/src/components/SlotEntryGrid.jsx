import { useEffect, useRef, useState } from "react";
import {
  SLOTS,
  emptySlotMap,
  formatNumber,
  getStatus,
  STATUS_LABELS,
  toMgdlForSave,
} from "../utils/glucose.js";
import { IconAlert, IconCheck, IconTrash, IconX } from "./Icons.jsx";

export default function SlotEntryGrid({
  date,
  readings,
  unit = "mg/dl",
  thresholds = { low: 70, high: 180 },
  onSave,
  onDelete,
  focusSlot,
  compact = false,
}) {
  const [slotValues, setSlotValues] = useState(emptySlotMap);
  const [savingSlot, setSavingSlot] = useState("");
  const [savedSlot, setSavedSlot] = useState("");
  const [errorSlot, setErrorSlot] = useState("");
  const [error, setError] = useState("");
  const inputRefs = useRef({});

  useEffect(() => {
    const next = emptySlotMap();
    for (const r of readings) {
      if (r.date === date) {
        next[r.slot] = unit === "mmol/L" ? formatNumber(r.value, unit, 1) : String(r.value);
      }
    }
    setSlotValues(next);
    setError("");
    setErrorSlot("");
  }, [readings, date, unit]);

  useEffect(() => {
    if (focusSlot && inputRefs.current[focusSlot]) {
      inputRefs.current[focusSlot].focus();
    }
  }, [focusSlot, date]);

  const handleSubmit = async (e, slot) => {
    e.preventDefault();
    setError("");
    setErrorSlot("");
    setSavedSlot("");

    const raw = (slotValues[slot] ?? "").trim();
    const existing = readings.find((r) => r.date === date && r.slot === slot);
    const valueMgdl = raw === "" ? "" : toMgdlForSave(raw, unit);

    setSavingSlot(slot);
    try {
      await onSave({ id: existing?.id, date, slot, value: valueMgdl });
      setSavedSlot(slot);
      setTimeout(() => setSavedSlot((cur) => (cur === slot ? "" : cur)), 1800);
    } catch (err) {
      setErrorSlot(slot);
      setError(err.message);
    } finally {
      setSavingSlot("");
    }
  };

  const handleDelete = async (existing) => {
    setError("");
    setErrorSlot("");
    try {
      await onDelete(existing.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const placeholder = unit === "mmol/L" ? "2.2–33.3 mmol/L" : "40–600 mg/dl";

  return (
    <div>
      <div className={`slots-grid ${compact ? "slots-grid-compact" : ""}`}>
        {SLOTS.map((slot) => {
          const existing = readings.find((r) => r.date === date && r.slot === slot);
          const status = existing ? getStatus(existing.value, thresholds) : "missing";
          const isSaving = savingSlot === slot;
          const isSaved = savedSlot === slot;
          const hasErr = errorSlot === slot;
          return (
            <form
              key={slot}
              className={`slot-card ${hasErr ? "slot-card-error" : ""} ${existing ? "slot-card-filled" : ""}`}
              onSubmit={(e) => handleSubmit(e, slot)}
              noValidate
            >
              <div className="slot-card-top">
                <span className="slot-name">{slot}</span>
                {isSaved ? (
                  <span className="status-badge badge-normal">
                    <IconCheck size={12} /> Saved
                  </span>
                ) : (
                  <span className={`status-badge badge-${status}`}>{STATUS_LABELS[status]}</span>
                )}
              </div>
              <div className="slot-input-row">
                <input
                  ref={(el) => { inputRefs.current[slot] = el; }}
                  type="number"
                  step={unit === "mmol/L" ? "0.1" : "1"}
                  placeholder={placeholder}
                  aria-label={`${slot} glucose value in ${unit}`}
                  value={slotValues[slot] ?? ""}
                  onChange={(e) => {
                    if (hasErr) { setErrorSlot(""); setError(""); }
                    setSlotValues((prev) => ({ ...prev, [slot]: e.target.value }));
                  }}
                />
                <button className={`btn btn-sm ${existing ? "btn-outline" : "btn-primary"}`} disabled={isSaving}>
                  {isSaving ? "Saving…" : existing ? "Update" : "Add"}
                </button>
                {existing && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    title={`Delete ${slot} reading`}
                    aria-label={`Delete ${slot} reading`}
                    onClick={() => handleDelete(existing)}
                  >
                    <IconTrash size={16} />
                  </button>
                )}
              </div>
            </form>
          );
        })}
      </div>

      {error && (
        <div className="inline-alert alert-error" role="alert">
          <IconAlert size={18} />
          <span>{error}</span>
          <button
            type="button"
            className="alert-dismiss"
            onClick={() => { setError(""); setErrorSlot(""); }}
            aria-label="Dismiss alert"
          >
            <IconX size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
