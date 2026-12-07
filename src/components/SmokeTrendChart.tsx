import type { FleetClaimRecord } from '../types/ecofleet';

interface SmokeTrendChartProps {
  history: FleetClaimRecord[];
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

export function SmokeTrendChart({ history }: SmokeTrendChartProps) {
  const chronological = [...history].sort(
    (a, b) =>
      new Date(a.analysis.timestamp).getTime() - new Date(b.analysis.timestamp).getTime(),
  );

  if (chronological.length === 0) {
    return null;
  }

  const width = 640;
  const height = 240;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 36;
  const plotPadX = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (index: number) => {
    if (chronological.length === 1) return padLeft + plotW / 2;
    return padLeft + plotPadX + (index / (chronological.length - 1)) * (plotW - plotPadX * 2);
  };

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + ((100 - clamped) / 100) * plotH;
  };

  const smokePoints = chronological.map((item, idx) => ({
    x: getX(idx),
    y: getY(item.analysis.vehicle_analysis.smoke_opacity_percent),
    val: item.analysis.vehicle_analysis.smoke_opacity_percent,
    dateLabel: formatShortDate(item.analysis.timestamp),
  }));

  const clarityPoints = chronological.map((item, idx) => ({
    x: getX(idx),
    y: getY(item.analysis.driver_sobriety_analysis.speech_clarity_score),
    val: item.analysis.driver_sobriety_analysis.speech_clarity_score,
  }));

  const smokePath = smokePoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const clarityPath = clarityPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--color-ink)]">
          แนวโน้มค่าควันดำ (%) และความชัดการพูดของคนขับ
        </h3>
        <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0F6E4F]" />
            <span>ควันดำ (%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1E5AA8]" />
            <span>ความชัดการพูด (คะแนน)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#B42318]" />
            <span>เพดาน ตรอ. 30%</span>
          </span>
        </div>
      </div>

      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label="กราฟแนวโน้มค่าความทึบแสงควันดำและความชัดการพูดย้อนหลัง"
        >
          {[0, 30, 60, 100].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={tick === 30 ? '#B42318' : '#E2E8E5'}
                  strokeWidth={tick === 30 ? 1.5 : 1}
                  strokeDasharray={tick === 30 ? '5 4' : undefined}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fontWeight={tick === 30 ? '600' : undefined}
                  fill={tick === 30 ? '#B42318' : '#4A5D55'}
                >
                  {tick === 30 ? '30%' : tick}
                </text>
              </g>
            );
          })}

          <path
            d={clarityPath}
            fill="none"
            stroke="#1E5AA8"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d={smokePath}
            fill="none"
            stroke="#0F6E4F"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {clarityPoints.map((pt, idx) => (
            <circle
              key={`c-${idx}`}
              cx={pt.x}
              cy={pt.y}
              r="3.5"
              fill="#FFFFFF"
              stroke="#1E5AA8"
              strokeWidth="2"
            />
          ))}

          {smokePoints.map((pt, idx) => {
            const isCritical = pt.val >= 30;
            const isWarning = pt.val >= 21 && pt.val < 30;
            const dotColor = isCritical ? '#B42318' : isWarning ? '#D97706' : '#0F6E4F';
            const textColor = isCritical ? '#B42318' : isWarning ? '#B45309' : '#111C18';
            const clarityY = clarityPoints[idx].y;
            const placeBelow =
              (pt.val >= 16 && pt.val < 30) ||
              (pt.val >= 30 && clarityY < pt.y && pt.y - clarityY < 26);
            const labelY = placeBelow ? pt.y + 18 : pt.y - 11;
            return (
              <g key={`s-${idx}`}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r="4.5"
                  fill={dotColor}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <text
                  x={pt.x}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill={textColor}
                  stroke="#FFFFFF"
                  strokeWidth="4"
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  {pt.val}%
                </text>
                <text
                  x={pt.x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="12"
                  fill="#4A5D55"
                >
                  {pt.dateLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
