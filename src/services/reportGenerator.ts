import { auditFuelBill } from './fuelAuditService';
import type { FleetClaimRecord, FleetKpis, VehicleSummary } from '../types/ecofleet';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export type MonthlyReportOpenResult = 'opened' | 'downloaded';

/**
 * Generates and opens a printable Monthly Fleet Health & ESG Scope 3 report window
 * that fleet managers can immediately save as PDF or share with enterprise buyers.
 * Falls back to downloading a standalone HTML file if the browser blocks popups.
 */
export function openMonthlyFleetReport(
  vehicles: VehicleSummary[],
  claims: FleetClaimRecord[],
  kpis: FleetKpis,
): MonthlyReportOpenResult {
  const now = new Date();
  const generatedLabel = now.toLocaleString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Reference 10-truck fleet math (1,500 L/month = 6,000 km @ 4 km/L * 33 THB/L = 49,500 THB/truck/month)
  const fleetScale = Math.max(1, kpis.totalVehicles);
  const avgMonthlyFuelCostPerTruck = 49500; // 1,500 L/month * 33 THB
  const subscriptionPerTruck = 299;

  const scenarios = [
    {
      name: 'Conservative (กรณีระมัดระวัง)',
      wastePct: 3,
      save10Trucks: Math.round(avgMonthlyFuelCostPerTruck * 0.03 * 10),
      roiRatio: ((avgMonthlyFuelCostPerTruck * 0.03) / subscriptionPerTruck).toFixed(1),
    },
    {
      name: 'Base Case (กรณีกลาง)',
      wastePct: 6,
      save10Trucks: Math.round(avgMonthlyFuelCostPerTruck * 0.06 * 10),
      roiRatio: ((avgMonthlyFuelCostPerTruck * 0.06) / subscriptionPerTruck).toFixed(1),
    },
    {
      name: 'Aggressive (กรณีรถเริ่มโทรม)',
      wastePct: 12,
      save10Trucks: Math.round(avgMonthlyFuelCostPerTruck * 0.12 * 10),
      roiRatio: ((avgMonthlyFuelCostPerTruck * 0.12) / subscriptionPerTruck).toFixed(1),
    },
  ];

  const vehicleRowsHtml = vehicles
    .map((v) => {
      const latest = v.latest_claim;
      const va = latest.analysis.vehicle_analysis;
      const anomalyCount = v.history.reduce((count, record) => {
        const list =
          record.bill_anomalies ??
          auditFuelBill(
            {
              vehicle_id: record.analysis.vehicle_id,
              vehicle_model: record.vehicle_model,
              driver_id: record.analysis.driver_id,
              driver_name: record.driver_name,
              previous_odometer_km: record.previous_odometer_km,
              odometer_km: record.odometer_km,
              fuel_liters: record.fuel_liters,
              fuel_cost_thb: record.fuel_cost_thb,
            },
            v.history.filter((h) => h.analysis.claim_id !== record.analysis.claim_id),
          );
        return count + list.length;
      }, 0);

      const completedRepair = v.history.find((h) => h.maintenance_record?.status === 'COMPLETED');
      const repairLabel = completedRepair?.maintenance_record
        ? `ปิดงานแล้ว (${completedRepair.analysis.vehicle_analysis.smoke_opacity_percent}% → ${completedRepair.maintenance_record.post_repair_smoke_percent}%)`
        : va.engine_status === 'NORMAL'
          ? 'ปกติ'
          : 'รอปิดงานซ่อม';

      const statusText =
        va.engine_status === 'CRITICAL'
          ? 'วิกฤต'
          : va.engine_status === 'WARNING'
            ? 'เฝ้าระวัง'
            : 'ปกติ';

      return `
        <tr>
          <td><strong>${escapeHtml(v.vehicle_id)}</strong><br/><span class="sub">${escapeHtml(v.vehicle_model)}</span></td>
          <td>${escapeHtml(v.driver_name)}<br/><span class="sub">${escapeHtml(v.driver_id)}</span></td>
          <td class="num">${va.smoke_opacity_percent}% (${statusText})</td>
          <td class="num">${v.avg_fuel_efficiency_km_per_l.toFixed(2)}</td>
          <td class="num">฿${va.estimated_fuel_waste_thb_per_month.toLocaleString('th-TH')}</td>
          <td class="num">${va.potential_co2_reduction_kg_per_month.toLocaleString('th-TH')} กก.</td>
          <td class="num">${anomalyCount} รายการ</td>
          <td>${escapeHtml(repairLabel)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>รายงานสุขภาพฟลีทและ ESG Scope 3 รายเดือน — FleetPulso</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: 'Sarabun', system-ui, -apple-system, sans-serif;
      color: #111C18;
      background: #F6F8F7;
      line-height: 1.5;
    }
    .sheet {
      max-width: 960px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #D5E0DB;
      border-radius: 12px;
      padding: 32px;
    }
    .top-bar {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #0F6E4F;
      padding-bottom: 16px;
    }
    .brand { font-size: 13px; font-weight: 700; color: #0F6E4F; letter-spacing: 0.04em; text-transform: uppercase; }
    h1 { margin: 4px 0 6px; font-size: 22px; }
    .meta { font-size: 13px; color: #4A5D55; margin: 0; }
    .print-btn {
      background: #0F6E4F;
      color: #FFFFFF;
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 12px;
      margin-top: 20px;
    }
    .kpi {
      border: 1px solid #D5E0DB;
      border-radius: 8px;
      padding: 12px 14px;
      background: #F9FBFA;
    }
    .kpi-label { font-size: 12px; color: #4A5D55; margin: 0; }
    .kpi-val { font-size: 20px; font-weight: 700; margin: 4px 0 0; }
    h2 { font-size: 16px; margin: 24px 0 10px; color: #111C18; }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th, td {
      border: 1px solid #DCE5E0;
      padding: 8px 10px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #EEF4F1; font-weight: 600; color: #111C18; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .sub { font-size: 12px; color: #4A5D55; }
    .note-box {
      margin-top: 12px;
      padding: 12px 14px;
      background: #E6F4EE;
      border-left: 4px solid #0F6E4F;
      border-radius: 6px;
      font-size: 13px;
    }
    .footer {
      margin-top: 24px;
      padding-top: 14px;
      border-top: 1px solid #DCE5E0;
      font-size: 12px;
      color: #4A5D55;
      display: flex;
      justify-content: space-between;
      gap: 16px;
      flex-wrap: wrap;
    }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { border: none; padding: 0; max-width: 100%; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top-bar">
      <div>
        <div class="brand">FleetPulso · Monthly Executive &amp; ESG Scope 3 Summary</div>
        <h1>รายงานสุขภาพฟลีท ค่าน้ำมัน และศักยภาพลดคาร์บอนประจำเดือน</h1>
        <p class="meta">ออกรายงานเมื่อ: ${escapeHtml(generatedLabel)} · ค่าอ้างอิง TGO 2.70 kg CO₂/ลิตร (2.7078 kgCO₂e) · เกณฑ์คัดกรองควันดำใหม่ ตรอ. ≤ 20% (วิกฤต ≥ 30%)</p>
      </div>
      <button class="print-btn" onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <p class="kpi-label">จำนวนรถในระบบ</p>
        <p class="kpi-val">${kpis.totalVehicles} คัน</p>
        <p class="sub">ปกติ ${kpis.normalCount} · เตือน ${kpis.warningCount} · วิกฤต ${kpis.criticalCount}</p>
      </div>
      <div class="kpi">
        <p class="kpi-label">ค่าน้ำมันสูญเสียที่ป้องกันได้/เดือน</p>
        <p class="kpi-val" style="color:#A15C07;">฿${kpis.totalMonthlyWasteThb.toLocaleString('th-TH')}</p>
        <p class="sub">จากข้อมูลเบิก ${claims.length} รายการ</p>
      </div>
      <div class="kpi">
        <p class="kpi-label">ศักยภาพลด CO₂/เดือน (Scope 1 &amp; 3)</p>
        <p class="kpi-val" style="color:#0F6E4F;">${kpis.totalMonthlyCo2Kg.toLocaleString('th-TH')} กก.</p>
        <p class="sub">≈ ${Math.round(kpis.totalMonthlyCo2Kg * 12).toLocaleString('th-TH')} กก./ปี</p>
      </div>
      <div class="kpi">
        <p class="kpi-label">รายการที่ต้องเฝ้าระวัง</p>
        <p class="kpi-val" style="color:#B42318;">${kpis.attentionClaimsCount} รายการ</p>
        <p class="sub">รวมตรวจจับควันดำ/คนขับ/บิลผิดปกติ</p>
      </div>
    </div>

    <h2>1. สรุปสถานะรถรายคัน ประสิทธิภาพน้ำมัน และวงจรซ่อมบำรุง (Before / After)</h2>
    <table>
      <thead>
        <tr>
          <th>ทะเบียน / รุ่นรถ</th>
          <th>คนขับล่าสุด</th>
          <th class="num">ควันดำล่าสุด</th>
          <th class="num">เฉลี่ย (กม./ลิตร)</th>
          <th class="num">น้ำมันสูญเสีย/เดือน</th>
          <th class="num">ลด CO₂/เดือน</th>
          <th class="num">บิลผิดปกติ</th>
          <th>สถานะปิดงานซ่อม</th>
        </tr>
      </thead>
      <tbody>
        ${vehicleRowsHtml}
      </tbody>
    </table>

    <h2>2. ตารางวิเคราะห์ความคุ้มค่า (3-Scenario ROI สำหรับฟลีท 10 คัน · ฐานดีเซล ฿49,500/คัน/ด. · ค่าบริการ ฿299/คัน/เดือน)</h2>
    <table>
      <thead>
        <tr>
          <th>สมมติฐานการประหยัดน้ำมัน</th>
          <th class="num">อัตราสูญเสียที่กู้คืนได้</th>
          <th class="num">ประหยัดต่อเดือน (ฟลีท 10 คัน)</th>
          <th class="num">อัตราผลตอบแทน (ROI)</th>
        </tr>
      </thead>
      <tbody>
        ${scenarios
          .map(
            (s) => `
          <tr>
            <td>${s.name}</td>
            <td class="num">${s.wastePct}%</td>
            <td class="num">฿${s.save10Trucks.toLocaleString('th-TH')}/เดือน</td>
            <td class="num">${s.roiRatio}x</td>
          </tr>
        `,
          )
          .join('')}
      </tbody>
    </table>
    <div class="note-box">
      <strong>จุดคุ้มทุน (Breakeven):</strong> ค่าบริการ ฿${subscriptionPerTruck}/คัน/เดือน คุ้มทุนทันทีเมื่อช่วยประหยัดน้ำมันได้เพียง <strong>9.1 ลิตร/คัน/เดือน</strong> (~฿300 ที่ราคาน้ำมัน 33 บ./ลิตร)
      และสำหรับฟลีทปัจจุบัน (${fleetScale} คัน) ค่าบริการรวมอยู่ที่ ฿${(fleetScale * subscriptionPerTruck).toLocaleString('th-TH')}/เดือน เทียบค่าน้ำมันสูญเสียที่ตรวจพบ ฿${kpis.totalMonthlyWasteThb.toLocaleString('th-TH')}/เดือน
    </div>

    <div class="footer">
      <span>หมายเหตุ: FleetPulso เป็นเครื่องมือคัดกรองเบื้องต้น (Pre-Screening &amp; Fleet Intelligence) ไม่ใช่ใบรับรองแทนการตรวจวัดของ ตรอ.</span>
      <span>PDPA Compliance: คลิปวิดีโอ/เสียงคนขับลบอัตโนมัติภายใน 90 วัน และใช้เพื่อความปลอดภัยในการเดินรถเท่านั้น</span>
    </div>
  </div>
</body>
</html>`;

  const reportWindow = window.open('', '_blank', 'width=1024,height=840');
  if (reportWindow) {
    reportWindow.document.open();
    reportWindow.document.write(html);
    reportWindow.document.close();
    return 'opened';
  }

  // Popup blocked fallback: download standalone printable HTML report
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = `FleetPulso_Monthly_ESG_Report_${now.toISOString().slice(0, 10)}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  return 'downloaded';
}
