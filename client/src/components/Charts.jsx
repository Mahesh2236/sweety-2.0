import {
  SLOTS,
  SLOT_COMPACT,
  convertGlucose,
  formatNumber,
  getStatus,
  parseISO,
  STATUS_LABELS,
} from "../utils/glucose.js";

const COLORS = {
  low: "#ea580c",
  normal: "#16a34a",
  high: "#dc2626",
  missing: "#e2e8f0",
};

export function GlucoseBarChart({
  readings,
  rangeDates,
  byDate,
  isWeekly = false,
  unit = "mg/dl",
  thresholds = { low: 70, high: 180 },
}) {
  const width = 780;
  const height = 248;
  const pad = { top: 26, right: 86, bottom: 32, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const baseY = pad.top + plotH;
  const plotRight = width - pad.right;

  const maxMgdl = Math.max(thresholds.high + 40, 220, ...readings.map((r) => r.value));
  const yMax = Math.ceil(Math.min(640, maxMgdl + 25) / 20) * 20;
  const yScale = (v) => pad.top + ((yMax - v) / (yMax || 1)) * plotH;

  const yLow = yScale(thresholds.low);
  const yHigh = yScale(thresholds.high);
  const ticks = [0, thresholds.low, thresholds.high, yMax].filter(
    (v, i, arr) => v >= 0 && v <= yMax && arr.indexOf(v) === i
  );
  const groupW = plotW / Math.max(1, rangeDates.length);
  const labelStep = isWeekly ? 1 : rangeDates.length > 20 ? 2 : 1;

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        role="img"
        aria-label={isWeekly ? "Weekly glucose bar chart" : "Monthly daily average glucose bar chart"}
      >
        {/* Shaded normal band */}
        <rect
          x={pad.left}
          y={Math.min(yHigh, yLow)}
          width={plotW}
          height={Math.max(0, yLow - yHigh)}
          fill="rgba(22, 163, 74, 0.08)"
        />
        {/* Y-axis ticks & grid */}
        {ticks.map((t) => (
          <g key={t}>
            <text x={pad.left - 8} y={yScale(t) + 4} textAnchor="end" className="chart-label">
              {unit === "mmol/L" ? formatNumber(t, unit, 1) : t}
            </text>
            {t !== thresholds.low && t !== thresholds.high && (
              <line x1={pad.left} x2={plotRight} y1={yScale(t)} y2={yScale(t)} stroke="#e2e8f0" strokeWidth="1" />
            )}
          </g>
        ))}
        {/* Threshold reference lines + dedicated right gutter labels */}
        <line x1={pad.left} x2={plotRight} y1={yHigh} y2={yHigh} stroke={COLORS.high} strokeDasharray="4 4" strokeOpacity="0.65" />
        <line x1={pad.left} x2={plotRight} y1={yLow} y2={yLow} stroke={COLORS.low} strokeDasharray="4 4" strokeOpacity="0.65" />
        <text x={plotRight + 8} y={yHigh + 4} textAnchor="start" className="chart-thresh chart-thresh-high">
          High &gt;{formatNumber(thresholds.high, unit, 0)}
        </text>
        <text x={plotRight + 8} y={yLow + 4} textAnchor="start" className="chart-thresh chart-thresh-low">
          Low &lt;{formatNumber(thresholds.low, unit, 0)}
        </text>

        {rangeDates.map((d, i) => {
          const groupX = pad.left + i * groupW;
          const list = byDate.get(d) || [];

          if (isWeekly) {
            const innerPad = groupW * 0.14;
            const slotGap = 3;
            const barW = Math.max(6, (groupW - innerPad * 2 - slotGap * 3) / 4);
            const slotMap = new Map(list.map((r) => [r.slot, r]));
            return (
              <g key={d}>
                {i > 0 && <line x1={groupX} x2={groupX} y1={pad.top} y2={baseY} stroke="#f1f5f9" strokeWidth="1" />}
                {SLOTS.map((s, sIdx) => {
                  const r = slotMap.get(s);
                  const bx = groupX + innerPad + sIdx * (barW + slotGap);
                  if (!r) {
                    return <rect key={s} x={bx} y={baseY - 3} width={barW} height={3} rx="1.5" fill={COLORS.missing} />;
                  }
                  const st = getStatus(r.value, thresholds);
                  const by = yScale(r.value);
                  const bh = Math.max(4, baseY - by);
                  return (
                    <g key={s} className="bar-group">
                      <rect x={bx} y={by} width={barW} height={bh} rx="4" fill={COLORS[st]} className="bar-rect">
                        <title>{`${d} · ${s}: ${formatNumber(r.value, unit, 0)} ${unit} (${STATUS_LABELS[st]})`}</title>
                      </rect>
                      <text x={bx + barW / 2} y={Math.max(pad.top - 7, by - 5)} textAnchor="middle" className="chart-val">
                        {convertGlucose(r.value, unit)}
                      </text>
                    </g>
                  );
                })}
                <text x={groupX + groupW / 2} y={height - 10} textAnchor="middle" className="chart-label">
                  {parseISO(d).toLocaleDateString(undefined, { weekday: "short", day: "numeric" })}
                </text>
              </g>
            );
          }

          const barW = Math.max(5, Math.min(18, groupW * 0.68));
          const bx = groupX + (groupW - barW) / 2;
          const showLabel = i % labelStep === 0 || i === rangeDates.length - 1;
          if (!list.length) {
            return (
              <g key={d}>
                <rect x={bx} y={baseY - 2} width={barW} height={2} rx="1" fill={COLORS.missing} />
                {showLabel && (
                  <text x={groupX + groupW / 2} y={height - 10} textAnchor="middle" className="chart-label">
                    {Number(d.slice(8))}
                  </text>
                )}
              </g>
            );
          }
          const avg = list.reduce((sum, r) => sum + r.value, 0) / list.length;
          const st = getStatus(avg, thresholds);
          const by = yScale(avg);
          const bh = Math.max(4, baseY - by);
          const tip = list.map((r) => `${SLOT_COMPACT[r.slot]}: ${formatNumber(r.value, unit, 0)} ${unit}`).join("\n");
          return (
            <g key={d} className="bar-group">
              <rect x={bx} y={by} width={barW} height={bh} rx="3" fill={COLORS[st]} className="bar-rect">
                <title>{`${d} · Avg: ${formatNumber(avg, unit, 1)} ${unit} (${STATUS_LABELS[st]})\n${tip}`}</title>
              </rect>
              {showLabel && (
                <text x={groupX + groupW / 2} y={height - 10} textAnchor="middle" className="chart-label">
                  {Number(d.slice(8))}
                </text>
              )}
            </g>
          );
        })}

        <line x1={pad.left} x2={plotRight} y1={baseY} y2={baseY} stroke="#cbd5e1" strokeWidth="1.2" />
      </svg>
    </div>
  );
}

export function DistributionDonut({ normal, low, high }) {
  const total = normal + low + high;
  const radius = 58;
  const stroke = 16;
  const circ = 2 * Math.PI * radius;

  const segments = [
    { key: "normal", count: normal, color: COLORS.normal, label: "Normal" },
    { key: "high", count: high, color: COLORS.high, label: "High" },
    { key: "low", count: low, color: COLORS.low, label: "Low" },
  ];

  let offset = 0;
  return (
    <div className="donut-layout">
      <svg width="152" height="152" viewBox="0 0 152 152" className="donut-svg" role="img" aria-label="Glucose distribution chart">
        <circle cx="76" cy="76" r={radius} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
        {total > 0 &&
          segments.map((seg) => {
            if (!seg.count) return null;
            const len = (seg.count / total) * circ;
            const dashOffset = -offset;
            offset += len;
            return (
              <circle
                key={seg.key}
                cx="76"
                cy="76"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${len} ${circ - len}`}
                strokeDashoffset={dashOffset}
                transform="rotate(-90 76 76)"
              >
                <title>{`${seg.label}: ${seg.count} (${Math.round((seg.count / total) * 100)}%)`}</title>
              </circle>
            );
          })}
        <text x="76" y="72" textAnchor="middle" className="donut-total">{total}</text>
        <text x="76" y="90" textAnchor="middle" className="donut-caption">readings</text>
      </svg>

      <div className="donut-legend">
        {segments.map((seg) => {
          const pct = total ? Math.round((seg.count / total) * 100) : 0;
          return (
            <div key={seg.key} className="donut-legend-row">
              <span className="donut-legend-left">
                <i className={`status-dot dot-${seg.key}`} />
                {seg.label}
              </span>
              <strong>{seg.count}</strong>
              <span className="donut-pct">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SlotComparisonChart({ slotAverages, unit = "mg/dl", thresholds = { low: 70, high: 180 } }) {
  const maxVal = Math.max(
    thresholds.high + 40,
    240,
    ...slotAverages.filter((s) => s.avg !== null).map((s) => s.avg)
  );
  return (
    <div className="slot-comp-list">
      {slotAverages.map((item) => {
        const st = item.avg === null ? "missing" : getStatus(item.avg, thresholds);
        const pct = item.avg === null ? 0 : Math.max(4, Math.min(100, (item.avg / maxVal) * 100));
        return (
          <div key={item.slot} className="slot-comp-row">
            <div className="slot-comp-meta">
              <span className="slot-comp-name">{item.slot}</span>
              <span className="slot-comp-count">{item.count} {item.count === 1 ? "entry" : "entries"}</span>
            </div>
            <div className="slot-comp-track">
              {item.avg !== null && (
                <div
                  className={`slot-comp-fill fill-${st}`}
                  style={{ width: `${pct}%` }}
                  title={`${item.slot}: ${formatNumber(item.avg, unit, 1)} ${unit}`}
                />
              )}
            </div>
            <div className={`slot-comp-val text-${st}`}>
              {item.avg !== null ? `${formatNumber(item.avg, unit, 1)} ${unit}` : "—"}
            </div>
          </div>
        );
      })}
    </div>
  );
}
