import { useState } from 'react';
import type { FleetClaimRecord } from '../types/ecofleet';

interface SmokeTrendChartProps {
  history: FleetClaimRecord[];
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

export function SmokeTrendChart({ history }: SmokeTrendChartProps) {
  const [showEfficiency, setShowEfficiency] = useState(true);

  const chronological = [...history].sort(
    (a, b) =>
      new Date(a.analysis.timestamp).getTime() - new Date(b.analysis.timestamp).getTime(),
  );

  if (chronological.length === 0) {
    return null;
  }

  const width = 640;
  const height = 268;
  const padLeft = 48;
  const padRight = showEfficiency ? 66 : 24;
  const padTop = 22;
  const padBottom = 36;
  const plotPadX = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxEffRaw = Math.max(...chronological.map((item) => item.fuel_efficiency_km_per_l), 0);
  const maxEffAxis = Math.max(10, Math.ceil(maxEffRaw + 1));

  const getX = (index: number) => {
    if (chronological.length === 1) return padLeft + plotW / 2;
    return padLeft + plotPadX + (index / (chronological.length - 1)) * (plotW - plotPadX * 2);
  };

  const getY = (val: number) => {
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + ((100 - clamped) / 100) * plotH;
  };

  const getEffY = (kmPerL: number) => {
    const clamped = Math.max(0, Math.min(maxEffAxis, kmPerL));
    return padTop + ((maxEffAxis - clamped) / maxEffAxis) * plotH;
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

  const effPoints = chronological.map((item, idx) => ({
    x: getX(idx),
    y: getEffY(item.fuel_efficiency_km_per_l),
    val: item.fuel_efficiency_km_per_l,
  }));

  const smokePath = smokePoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const clarityPath = clarityPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const effPath = effPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const firstItem = chronological[0];
  const latestItem = chronological[chronological.length - 1];
  const smokeDelta =
    latestItem.analysis.vehicle_analysis.smoke_opacity_percent -
    firstItem.analysis.vehicle_analysis.smoke_opacity_percent;
  const effDelta = Number(
    (latestItem.fuel_efficiency_km_per_l - firstItem.fuel_efficiency_km_per_l).toFixed(1),
  );

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[var(--color-ink)]">
          แนวโน้มค่าควันดำ (%) ความชัดการพูด และอัตราสิ้นเปลือง
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--color-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#0F6E4F]" />
            <span>ควันดำ (%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#1E5AA8]" />
            <span>ความชัดพูด</span>
          </span>
          {showEfficiency && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#7C3AED]" />
              <span>กม./ลิตร</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#D97706]" />
            <span>เกณฑ์ใหม่ ตรอ. 20%</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-[#B42318]" />
            <span>เพดานวิกฤต 30%</span>
          </span>
          <button
            type="button"
            aria-pressed={showEfficiency}
            onClick={() => setShowEfficiency((prev) => !prev)}
            className={`rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors ${
              showEfficiency
                ? 'border-[#7C3AED]/40 bg-[#F3EEFF] text-[#6D28D9]'
                : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-muted)]'
            }`}
          >
            {showEfficiency ? 'ซ่อนเส้น กม./ลิตร' : 'แสดงเส้น กม./ลิตร'}
          </button>
        </div>
      </div>

      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full"
          role="img"
          aria-label="กราฟแนวโน้มค่าความทึบแสงควันดำ ความชัดการพูด และอัตราสิ้นเปลือง กม.ต่อลิตร"
        >
          {[0, 20, 30, 60, 100].map((tick) => {
            const y = getY(tick);
            const isNewLimit = tick === 20;
            const isCriticalLimit = tick === 30;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isCriticalLimit ? '#B42318' : isNewLimit ? '#D97706' : '#E2E8E5'}
                  strokeWidth={isCriticalLimit || isNewLimit ? 1.5 : 1}
                  strokeDasharray={isCriticalLimit || isNewLimit ? '5 4' : undefined}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="12"
                  fontWeight={isCriticalLimit || isNewLimit ? '600' : undefined}
                  fill={isCriticalLimit ? '#B42318' : isNewLimit ? '#B45309' : '#4A5D55'}
                >
                  {isCriticalLimit || isNewLimit ? `${tick}%` : tick}
                </text>
              </g>
            );
          })}

          {showEfficiency &&
            [0, Math.round(maxEffAxis / 2), maxEffAxis].map((effTick) => {
              const y = getEffY(effTick);
              return (
                <text
                  key={`eff-axis-${effTick}`}
                  x={width - padRight + 8}
                  y={y + 4}
                  textAnchor="start"
                  fontSize="11"
                  fontWeight="600"
                  fill="#7C3AED"
                >
                  {effTick} กม./ล.
                </text>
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

          {showEfficiency && (
            <path
              d={effPath}
              fill="none"
              stroke="#7C3AED"
              strokeWidth="2"
              strokeDasharray="4 3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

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

          {showEfficiency &&
            effPoints.map((pt, idx) => {
              const smokeY = smokePoints[idx].y;
              const clarityY = clarityPoints[idx].y;
              const smokeAboveAndClose = smokeY <= pt.y && pt.y - smokeY < 26;
              const clarityAboveAndClose = clarityY <= pt.y && pt.y - clarityY < 24;
              const effLabelY = smokeAboveAndClose || clarityAboveAndClose ? pt.y + 15 : pt.y - 10;
              return (
                <g key={`e-${idx}`}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="3.5"
                    fill="#FFFFFF"
                    stroke="#7C3AED"
                    strokeWidth="2"
                  />
                  <text
                    x={pt.x}
                    y={effLabelY}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="600"
                    fill="#6D28D9"
                    stroke="#FFFFFF"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    paintOrder="stroke"
                  >
                    {pt.val.toFixed(1)}
                  </text>
                </g>
              );
            })}

          {smokePoints.map((pt, idx) => {
            const isCritical = pt.val >= 30;
            const isWarning = pt.val >= 21 && pt.val < 30;
            const dotColor = isCritical ? '#B42318' : isWarning ? '#D97706' : '#0F6E4F';
            const textColor = isCritical ? '#B42318' : isWarning ? '#B45309' : '#111C18';
            const clarityY = clarityPoints[idx].y;
            const effY = effPoints[idx].y;
            const effAboveAndClose = showEfficiency && effY < pt.y && pt.y - effY < 24;
            const clarityAboveAndClose = clarityY < pt.y && pt.y - clarityY < 24;
            let labelY: number;
            if (pt.val >= 12 && pt.val <= 20) {
              // Keep 12-20% labels cleanly below the 20% dashed threshold line
              labelY = pt.y + 15;
            } else if (pt.val > 20 && pt.val <= 25) {
              // Keep 21-25% labels cleanly below the 20% dashed threshold line
              labelY = pt.y + 16;
            } else if (pt.val > 25 && pt.val < 30) {
              // Place 26-29% above 30% line unless eff dot blocks above, else tuck cleanly above 20% line
              labelY = effAboveAndClose ? pt.y + 14 : pt.y - 12;
            } else {
              labelY = clarityAboveAndClose || effAboveAndClose ? pt.y + 16 : pt.y - 11;
            }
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
                  strokeWidth="4.5"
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

      {chronological.length >= 2 && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-xs text-[var(--color-muted)]">
          <span>
            เทียบครั้งแรก→ล่าสุด: ควันดำ{' '}
            <strong className={smokeDelta > 0 ? 'text-[#B42318]' : 'text-[#0F6E4F]'}>
              {smokeDelta > 0 ? `+${smokeDelta}%` : `${smokeDelta}%`}
            </strong>{' '}
            · อัตราสิ้นเปลือง{' '}
            <strong className={effDelta < 0 ? 'text-[#B42318]' : 'text-[#0F6E4F]'}>
              {effDelta > 0 ? `+${effDelta}` : effDelta} กม./ลิตร
            </strong>
          </span>
          <span>ยิ่งควันดำสูง อัตราสิ้นเปลืองยิ่งลดลง</span>
        </div>
      )}
    </div>
  );
}
