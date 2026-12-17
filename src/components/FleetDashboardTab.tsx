import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Search,
  Wrench,
} from 'lucide-react';
import { getFleetKpis, getVehicleSummaries } from '../services/fleetStore';
import { auditFuelBill } from '../services/fuelAuditService';
import { openMonthlyFleetReport } from '../services/reportGenerator';
import type {
  EngineStatus,
  FleetClaimRecord,
  FuelClaimApproval,
  MaintenanceRecord,
} from '../types/ecofleet';
import { SmokeTrendChart } from './SmokeTrendChart';
import {
  ApprovalStatusCell,
  DriverStatusCell,
  EngineStatusCell,
  getFatigueLabel,
  getIntoxicationLabel,
} from './StatusPill';

interface FleetDashboardTabProps {
  claims: FleetClaimRecord[];
  selectedVehicleId: string;
  onSelectVehicleId: (vehicleId: string) => void;
  onUpdateClaimApproval: (claimId: string, approval: FuelClaimApproval) => void;
  onCloseMaintenance: (claimId: string, maintenance: MaintenanceRecord) => void;
}

type DashboardViewMode = 'vehicles' | 'all_claims';

function formatThaiDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function FleetDashboardTab({
  claims,
  selectedVehicleId,
  onSelectVehicleId,
  onUpdateClaimApproval,
  onCloseMaintenance,
}: FleetDashboardTabProps) {
  const [viewMode, setViewMode] = useState<DashboardViewMode>('vehicles');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EngineStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  const vehicles = useMemo(() => getVehicleSummaries(claims), [claims]);
  const kpis = useMemo(() => getFleetKpis(vehicles, claims), [vehicles, claims]);

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vehicles.filter((v) => {
      const statusMatch =
        statusFilter === 'ALL' ||
        v.latest_claim.analysis.vehicle_analysis.engine_status === statusFilter;
      const queryMatch =
        q.length === 0 ||
        v.vehicle_id.toLowerCase().includes(q) ||
        v.driver_name.toLowerCase().includes(q) ||
        v.driver_id.toLowerCase().includes(q) ||
        v.vehicle_model.toLowerCase().includes(q);
      return statusMatch && queryMatch;
    });
  }, [vehicles, statusFilter, searchQuery]);

  const activeVehicle =
    vehicles.find((v) => v.vehicle_id === selectedVehicleId) ??
    filteredVehicles[0] ??
    vehicles[0] ??
    null;

  const sortedAllClaims = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...claims]
      .sort(
        (a, b) =>
          new Date(b.analysis.timestamp).getTime() -
          new Date(a.analysis.timestamp).getTime(),
      )
      .filter((c) => {
        const statusMatch =
          statusFilter === 'ALL' ||
          c.analysis.vehicle_analysis.engine_status === statusFilter;
        const queryMatch =
          q.length === 0 ||
          c.analysis.claim_id.toLowerCase().includes(q) ||
          c.analysis.vehicle_id.toLowerCase().includes(q) ||
          c.driver_name.toLowerCase().includes(q) ||
          c.analysis.driver_id.toLowerCase().includes(q);
        return statusMatch && queryMatch;
      });
  }, [claims, statusFilter, searchQuery]);

  const activeClaim: FleetClaimRecord | null = useMemo(() => {
    if (selectedClaimId) {
      const found = claims.find((c) => c.analysis.claim_id === selectedClaimId);
      if (found) return found;
    }
    if (viewMode === 'vehicles' && activeVehicle) {
      return activeVehicle.latest_claim;
    }
    return sortedAllClaims[0] ?? null;
  }, [claims, selectedClaimId, viewMode, activeVehicle, sortedAllClaims]);

  const handleCopyJson = async () => {
    if (!activeClaim) return;
    await navigator.clipboard.writeText(JSON.stringify(activeClaim.analysis, null, 2));
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 1800);
  };

  const certificateHref = useMemo(() => {
    const params = new URLSearchParams({
      liveVehicles: String(kpis.totalVehicles),
      liveCo2KgMonth: String(kpis.totalMonthlyCo2Kg),
      liveWasteThbMonth: String(kpis.totalMonthlyWasteThb),
      liveClaims: String(claims.length),
    });
    return `${import.meta.env.BASE_URL}certificate/Green_Safe_Fleet_Certificate.html?${params.toString()}`;
  }, [kpis.totalVehicles, kpis.totalMonthlyCo2Kg, kpis.totalMonthlyWasteThb, claims.length]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[var(--color-border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
            ศูนย์ติดตามสุขภาพฟลีท คาร์บอน และประวัติการเบิกน้ำมัน
          </h1>
          <p className="mt-1 text-base text-[var(--color-muted)]">
            ติดตามค่าควันดำย้อนหลัง ประมาณการลดก๊าซ CO2 และตรวจสอบสถานะความพร้อมของคนขับทุกคันในระบบ
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const result = openMonthlyFleetReport(vehicles, claims, kpis);
              if (result === 'downloaded') {
                setReportNotice(
                  'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป — ระบบดาวน์โหลดไฟล์รายงาน HTML ให้แล้ว สามารถเปิดไฟล์แล้วกดพิมพ์/บันทึกเป็น PDF ได้ทันที',
                );
                window.setTimeout(() => setReportNotice(null), 9000);
              } else {
                setReportNotice(null);
              }
            }}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] shadow-xs transition-colors hover:bg-[var(--color-surface-subtle)]"
          >
            <FileText className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
            <span>ออกรายงานรายเดือน / Scope 3 (PDF)</span>
          </button>
          <a
            href={certificateHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-accent-hover)]"
          >
            <Award className="h-4 w-4" aria-hidden="true" />
            <span>ออกใบรับรอง Green &amp; Safe Fleet</span>
            <ExternalLink className="h-3.5 w-3.5 opacity-85" aria-hidden="true" />
          </a>
        </div>
      </div>

      {reportNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-[#A6D8BF] bg-[#E6F4EE] px-4 py-2.5 text-sm text-[#0B4F38]"
        >
          <span>{reportNotice}</span>
          <button
            type="button"
            onClick={() => setReportNotice(null)}
            className="shrink-0 font-semibold text-[#0F6E4F] hover:underline"
          >
            ปิด
          </button>
        </div>
      )}

      {/* 4 KPI Summary Strip */}
      <section
        aria-label="ตัวชี้วัดหลักของฟลีท"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-sm font-medium text-[var(--color-muted)]">รถทั้งหมดในระบบ</p>
          <p className="mt-1.5 text-2xl font-bold text-[var(--color-ink)] tabular-nums">
            {kpis.totalVehicles} คัน
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)] tabular-nums">
            ปกติ {kpis.normalCount} · เตือน {kpis.warningCount} · วิกฤต {kpis.criticalCount}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-sm font-medium text-[var(--color-muted)]">
            ค่าน้ำมันสูญเสียที่ป้องกันได้/เดือน
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#A15C07] tabular-nums">
            ฿{kpis.totalMonthlyWasteThb.toLocaleString('th-TH')}
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            หากนำรถที่ผิดปกติเข้าซ่อมบำรุง
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-sm font-medium text-[var(--color-muted)]">
            ศักยภาพลดก๊าซ CO2/เดือน
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#0F6E4F] tabular-nums">
            {kpis.totalMonthlyCo2Kg.toLocaleString('th-TH')} กก.
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            ตัวชี้วัด ESG Scope 1 &amp; Scope 3 (TGO 2.70)
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <p className="text-sm font-medium text-[var(--color-muted)]">
            บิลที่ต้องเฝ้าระวังหรือระงับ
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#B42318] tabular-nums">
            {kpis.attentionClaimsCount} รายการ
          </p>
          <p className="mt-1 text-sm text-[var(--color-muted)] tabular-nums">
            จากประวัติทั้งหมด {claims.length} รายการ
          </p>
        </div>
      </section>

      {/* Filter & View Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="รูปแบบตาราง"
          className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'vehicles'}
            onClick={() => setViewMode('vehicles')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              viewMode === 'vehicles'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            ภาพรวมรายคัน ({vehicles.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'all_claims'}
            onClick={() => setViewMode('all_claims')}
            className={`rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${
              viewMode === 'all_claims'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            ประวัติการเบิกทั้งหมด ({claims.length})
          </button>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]" />
            <input
              id="fleet-search"
              name="fleetSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาทะเบียน คนขับ หรือเคลม"
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
            />
          </div>

          <select
            id="engine-status-filter"
            name="engineStatusFilter"
            aria-label="กรองตามสถานะเครื่องยนต์"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | EngineStatus)}
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none sm:w-auto"
          >
            <option value="ALL">ทุกสถานะเครื่องยนต์</option>
            <option value="NORMAL">ปกติ</option>
            <option value="WARNING">เตือนซ่อมบำรุง</option>
            <option value="CRITICAL">วิกฤต</option>
          </select>
        </div>
      </div>

      {viewMode === 'vehicles' ? (
        <div className="space-y-6">
          {/* Fleet Vehicle Table */}
          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">ทะเบียน / รุ่นรถ</th>
                  <th className="px-4 py-3 font-semibold">คนขับล่าสุด</th>
                  <th className="px-4 py-3 font-semibold">ควันดำล่าสุด</th>
                  <th className="px-4 py-3 font-semibold">สถานะเครื่องยนต์</th>
                  <th className="px-4 py-3 font-semibold">ความพร้อมคนขับ</th>
                  <th className="px-4 py-3 font-semibold">ค่าน้ำมันสูญเสีย/เดือน</th>
                  <th className="px-4 py-3 font-semibold">จำนวนประวัติ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredVehicles.map((v) => {
                  const isSelected = activeVehicle?.vehicle_id === v.vehicle_id;
                  const latest = v.latest_claim.analysis;
                  return (
                    <tr
                      key={v.vehicle_id}
                      onClick={() => {
                        onSelectVehicleId(v.vehicle_id);
                        setSelectedClaimId(latest.claim_id);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#E6F4EE]/55'
                          : 'hover:bg-[var(--color-surface-subtle)]/50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--color-ink)]">
                          {v.vehicle_id}
                        </p>
                        <p className="text-sm text-[var(--color-muted)]">{v.vehicle_model}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--color-ink)]">{v.driver_name}</p>
                        <p className="text-sm text-[var(--color-muted)]">{v.driver_id}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--color-ink)] tabular-nums">
                        {latest.vehicle_analysis.smoke_opacity_percent}%
                      </td>
                      <td className="px-4 py-3">
                        <EngineStatusCell status={latest.vehicle_analysis.engine_status} />
                      </td>
                      <td className="px-4 py-3">
                        <DriverStatusCell
                          status={latest.driver_sobriety_analysis.driver_status}
                        />
                      </td>
                      <td className="px-4 py-3 font-medium text-[var(--color-ink)] tabular-nums">
                        ฿
                        {latest.vehicle_analysis.estimated_fuel_waste_thb_per_month.toLocaleString(
                          'th-TH',
                        )}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-muted)] tabular-nums">
                        {v.total_claims} ครั้ง
                      </td>
                    </tr>
                  );
                })}
                {filteredVehicles.length === 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-sm text-[var(--color-muted)]"
                    >
                      ไม่พบข้อมูลรถที่ตรงกับเงื่อนไขการค้นหา
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Selected Vehicle History + Claim Inspector */}
          {activeVehicle && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-lg font-semibold text-[var(--color-ink)]">
                    ประวัติย้อนหลังรถทะเบียน {activeVehicle.vehicle_id} ({activeVehicle.vehicle_model})
                  </h2>
                  <p className="text-sm text-[var(--color-muted)] tabular-nums">
                    อัตราสิ้นเปลืองเฉลี่ย {activeVehicle.avg_fuel_efficiency_km_per_l} กม./ลิตร
                  </p>
                </div>

                <SmokeTrendChart history={activeVehicle.history} />

                <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 text-[var(--color-muted)]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">วันเวลา</th>
                        <th className="px-4 py-2.5 font-semibold">ควันดำ</th>
                        <th className="px-4 py-2.5 font-semibold">กม./ลิตร</th>
                        <th className="px-4 py-2.5 font-semibold">ความชัดพูด</th>
                        <th className="px-4 py-2.5 font-semibold">คำตัดสิน</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {activeVehicle.history.map((item) => {
                        const isPicked = activeClaim?.analysis.claim_id === item.analysis.claim_id;
                        return (
                          <tr
                            key={item.analysis.claim_id}
                            onClick={() => setSelectedClaimId(item.analysis.claim_id)}
                            className={`cursor-pointer transition-colors ${
                              isPicked
                                ? 'bg-[#E6F4EE]/55'
                                : 'hover:bg-[var(--color-surface-subtle)]/50'
                            }`}
                          >
                            <td className="px-4 py-2.5 text-[var(--color-ink)] tabular-nums">
                              {formatThaiDateTime(item.analysis.timestamp)}
                            </td>
                            <td className="px-4 py-2.5 font-semibold text-[var(--color-ink)] tabular-nums">
                              {item.analysis.vehicle_analysis.smoke_opacity_percent}%
                            </td>
                            <td className="px-4 py-2.5 text-[var(--color-ink)] tabular-nums">
                              {item.fuel_efficiency_km_per_l.toFixed(1)}
                            </td>
                            <td className="px-4 py-2.5 text-[var(--color-ink)] tabular-nums">
                              {item.analysis.driver_sobriety_analysis.speech_clarity_score}
                            </td>
                            <td className="px-4 py-2.5">
                              <ApprovalStatusCell status={item.analysis.fuel_claim_approval} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-5">
                {activeClaim && (
                  <ClaimDetailInspector
                    claim={activeClaim}
                    allClaims={claims}
                    copiedJson={copiedJson}
                    onCopyJson={handleCopyJson}
                    onUpdateApproval={onUpdateClaimApproval}
                    onCloseMaintenance={onCloseMaintenance}
                  />
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] lg:col-span-7">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3 font-semibold">รหัสเคลม / เวลา</th>
                  <th className="px-4 py-3 font-semibold">รถ / คนขับ</th>
                  <th className="px-4 py-3 font-semibold">ควันดำ</th>
                  <th className="px-4 py-3 font-semibold">ยอดเบิก</th>
                  <th className="px-4 py-3 font-semibold">สถานะบิล</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {sortedAllClaims.map((item) => {
                  const isPicked = activeClaim?.analysis.claim_id === item.analysis.claim_id;
                  return (
                    <tr
                      key={item.analysis.claim_id}
                      onClick={() => {
                        setSelectedClaimId(item.analysis.claim_id);
                        onSelectVehicleId(item.analysis.vehicle_id);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isPicked
                          ? 'bg-[#E6F4EE]/55'
                          : 'hover:bg-[var(--color-surface-subtle)]/50'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--color-ink)] tabular-nums">
                          {item.analysis.claim_id}
                        </p>
                        <p className="text-sm text-[var(--color-muted)] tabular-nums">
                          {formatThaiDateTime(item.analysis.timestamp)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[var(--color-ink)]">
                          {item.analysis.vehicle_id}
                        </p>
                        <p className="text-sm text-[var(--color-muted)]">{item.driver_name}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[var(--color-ink)] tabular-nums">
                        {item.analysis.vehicle_analysis.smoke_opacity_percent}%
                      </td>
                      <td className="px-4 py-3 text-[var(--color-ink)] tabular-nums">
                        ฿{item.fuel_cost_thb.toLocaleString('th-TH')}
                      </td>
                      <td className="px-4 py-3">
                        <ApprovalStatusCell status={item.analysis.fuel_claim_approval} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5">
            {activeClaim && (
              <ClaimDetailInspector
                claim={activeClaim}
                allClaims={claims}
                copiedJson={copiedJson}
                onCopyJson={handleCopyJson}
                onUpdateApproval={onUpdateClaimApproval}
                onCloseMaintenance={onCloseMaintenance}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

interface ClaimDetailInspectorProps {
  claim: FleetClaimRecord;
  allClaims: FleetClaimRecord[];
  copiedJson: boolean;
  onCopyJson: () => void;
  onUpdateApproval: (claimId: string, approval: FuelClaimApproval) => void;
  onCloseMaintenance: (claimId: string, maintenance: MaintenanceRecord) => void;
}

function ClaimDetailInspector({
  claim,
  allClaims,
  copiedJson,
  onCopyJson,
  onUpdateApproval,
  onCloseMaintenance,
}: ClaimDetailInspectorProps) {
  const { analysis } = claim;
  const [isRepairFormOpen, setIsRepairFormOpen] = useState(false);
  const [workshopName, setWorkshopName] = useState('อู่ช่างเอ ดีเซล เซอร์วิส');
  const [repairNote, setRepairNote] = useState('ล้างหัวฉีด + เปลี่ยนไส้กรองอากาศและเช็กท่ออินเตอร์คูลเลอร์');
  const [repairCostThb, setRepairCostThb] = useState(4500);
  const [postRepairSmoke, setPostRepairSmoke] = useState(14);

  const detectedAnomalies = useMemo(() => {
    if (claim.bill_anomalies) return claim.bill_anomalies;
    return auditFuelBill(
      {
        vehicle_id: analysis.vehicle_id,
        vehicle_model: claim.vehicle_model,
        driver_id: analysis.driver_id,
        driver_name: claim.driver_name,
        previous_odometer_km: claim.previous_odometer_km,
        odometer_km: claim.odometer_km,
        fuel_liters: claim.fuel_liters,
        fuel_cost_thb: claim.fuel_cost_thb,
      },
      allClaims.filter((c) => c.analysis.claim_id !== analysis.claim_id),
    );
  }, [claim, allClaims, analysis.claim_id, analysis.driver_id, analysis.vehicle_id]);

  const showRepairSection =
    analysis.vehicle_analysis.engine_status !== 'NORMAL' || Boolean(claim.maintenance_record);
  const monthlyWaste = analysis.vehicle_analysis.estimated_fuel_waste_thb_per_month;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--color-border)] pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--color-ink)]">
            รายละเอียดการตรวจ {analysis.claim_id}
          </h3>
          <p className="mt-0.5 text-sm text-[var(--color-muted)] tabular-nums">
            {formatThaiDateTime(analysis.timestamp)} · ทะเบียน {analysis.vehicle_id}
          </p>
        </div>
        <ApprovalStatusCell status={analysis.fuel_claim_approval} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-[var(--color-muted)]">เลขไมล์</dt>
          <dd className="font-medium text-[var(--color-ink)] tabular-nums">
            {claim.previous_odometer_km.toLocaleString('th-TH')} ถึง{' '}
            {claim.odometer_km.toLocaleString('th-TH')} กม.
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">ค่าน้ำมัน / ปริมาณ</dt>
          <dd className="font-medium text-[var(--color-ink)] tabular-nums">
            ฿{claim.fuel_cost_thb.toLocaleString('th-TH')} ({claim.fuel_liters} ลิตร)
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">ความทึบแสงควันดำ</dt>
          <dd className="font-semibold text-[var(--color-ink)] tabular-nums">
            {analysis.vehicle_analysis.smoke_opacity_percent}%
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">ความชัดเสียง / เสี่ยงมึนเมา</dt>
          <dd className="font-medium text-[var(--color-ink)] tabular-nums">
            {analysis.driver_sobriety_analysis.speech_clarity_score}/100 ·{' '}
            {getIntoxicationLabel(analysis.driver_sobriety_analysis.intoxication_risk)} (
            {getFatigueLabel(analysis.driver_sobriety_analysis.fatigue_indicator)})
          </dd>
        </div>
      </dl>

      <div className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4 text-sm">
        <p className="text-[var(--color-ink)]">
          <span className="font-medium text-[var(--color-muted)]">ผลวิเคราะห์เครื่องยนต์: </span>
          {analysis.vehicle_analysis.suspected_issue}
        </p>
        <p className="text-[var(--color-ink)]">
          <span className="font-medium text-[var(--color-muted)]">การดำเนินการที่แนะนำ: </span>
          {analysis.vehicle_analysis.recommended_action}
        </p>
        <p className="text-[var(--color-ink)]">
          <span className="font-medium text-[var(--color-muted)]">บันทึกสภาพคนขับ: </span>
          {analysis.driver_sobriety_analysis.notes}
        </p>
      </div>

      {detectedAnomalies.length > 0 && (
        <div className="mt-4 rounded-lg border border-[#F3C5C1] bg-[#FDECEB] p-3 text-xs text-[#7A1B12]">
          <div className="flex items-center gap-1.5 font-semibold text-[#B42318]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>ตรวจพบบิลน้ำมันผิดปกติ ({detectedAnomalies.length} รายการ)</span>
          </div>
          <ul className="mt-1.5 space-y-1">
            {detectedAnomalies.map((item, idx) => (
              <li key={`${item.code}-${idx}`}>
                • <strong>{item.title}:</strong> {item.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {showRepairSection && (
        <div className="mt-4 border-t border-[var(--color-border)] pt-4">
          {claim.maintenance_record?.status === 'COMPLETED' ? (
            <div className="rounded-lg border border-[#A6D8BF] bg-[#E6F4EE] p-3.5 text-xs text-[#0B4F38]">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#0F6E4F]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>ปิดงานซ่อมแล้ว (หลักฐาน Before / After)</span>
              </div>
              <p className="mt-1.5">
                <strong>อู่/ศูนย์บริการ:</strong> {claim.maintenance_record.workshop_name}
              </p>
              <p className="mt-0.5">
                <strong>รายการซ่อม:</strong> {claim.maintenance_record.repair_note}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2 rounded-md bg-white/80 p-2 text-[#111C18]">
                <div>
                  <span className="block text-[11px] text-[var(--color-muted)]">ควันดำ Before → After</span>
                  <strong className="tabular-nums">
                    {analysis.vehicle_analysis.smoke_opacity_percent}% →{' '}
                    {claim.maintenance_record.post_repair_smoke_percent}%
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--color-muted)]">ค่าซ่อมจริง</span>
                  <strong className="tabular-nums">
                    ฿{claim.maintenance_record.repair_cost_thb.toLocaleString('th-TH')}
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--color-muted)]">คืนทุนจากค่าน้ำมัน</span>
                  <strong className="tabular-nums">
                    {monthlyWaste > 0
                      ? `${Math.max(0.1, claim.maintenance_record.repair_cost_thb / monthlyWaste).toFixed(1)} เดือน`
                      : 'คุ้มค่าทันที'}
                  </strong>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-[var(--color-muted)]">
                  วงจรซ่อมบำรุง (Maintenance Loop)
                </span>
                <button
                  type="button"
                  onClick={() => setIsRepairFormOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition-colors hover:bg-[#DFE5E2]"
                >
                  <Wrench className="h-3.5 w-3.5 text-[var(--color-accent)]" />
                  <span>{isRepairFormOpen ? 'ยกเลิก' : 'บันทึกปิดงานซ่อม (Before / After)'}</span>
                </button>
              </div>

              {isRepairFormOpen && (
                <div className="mt-3 space-y-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3 text-xs">
                  <div>
                    <label className="block font-medium text-[var(--color-ink)]">ชื่ออู่ / ศูนย์บริการ</label>
                    <input
                      type="text"
                      value={workshopName}
                      onChange={(e) => setWorkshopName(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[var(--color-ink)]">รายละเอียดการซ่อม</label>
                    <input
                      type="text"
                      value={repairNote}
                      onChange={(e) => setRepairNote(e.target.value)}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-medium text-[var(--color-ink)]">ค่าซ่อมจริง (บาท)</label>
                      <input
                        type="number"
                        value={repairCostThb}
                        onChange={(e) => setRepairCostThb(Number(e.target.value) || 0)}
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-[var(--color-ink)]">ควันดำหลังซ่อม (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={postRepairSmoke}
                        onChange={(e) => setPostRepairSmoke(Number(e.target.value) || 0)}
                        className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onCloseMaintenance(analysis.claim_id, {
                        status: 'COMPLETED',
                        workshop_name: workshopName.trim() || 'อู่มาตรฐาน',
                        repair_note: repairNote.trim() || 'ตรวจซ่อมระบบเผาไหม้',
                        repair_cost_thb: Math.max(0, repairCostThb),
                        post_repair_smoke_percent: Math.max(0, Math.min(100, postRepairSmoke)),
                        completed_at: new Date().toISOString(),
                      });
                      setIsRepairFormOpen(false);
                    }}
                    className="w-full rounded-md bg-[var(--color-accent)] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)]"
                  >
                    ยืนยันปิดงานซ่อมและบันทึกผล Before / After
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-[var(--color-border)] pt-4">
        <p className="text-sm font-medium text-[var(--color-muted)]">
          คำสั่งผู้จัดการฟลีท (อัปเดตสถานะบิล)
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onUpdateApproval(analysis.claim_id, 'APPROVED')}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-medium text-[#0F7653] transition-colors hover:bg-[#E6F4EE]"
          >
            อนุมัติเบิกเงิน
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateApproval(analysis.claim_id, 'APPROVED_WITH_MAINTENANCE_ALERT')
            }
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-medium text-[#A15C07] transition-colors hover:bg-[#FEF3E2]"
          >
            อนุมัติพร้อมแจ้งซ่อม
          </button>
          <button
            type="button"
            onClick={() => onUpdateApproval(analysis.claim_id, 'HOLD_FOR_SAFETY_REVIEW')}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-medium text-[#B42318] transition-colors hover:bg-[#FDECEB]"
          >
            ระงับตรวจสอบ
          </button>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-[var(--color-border)] bg-[#111C18] p-3 text-[#E6F4EE]">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-mono text-sm text-[#9FB5AC]">Gemini Structured JSON</span>
          <button
            type="button"
            onClick={onCopyJson}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm text-white transition-colors hover:bg-white/10"
          >
            {copiedJson ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>คัดลอกแล้ว</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>คัดลอก</span>
              </>
            )}
          </button>
        </div>
        <pre className="max-h-56 overflow-auto font-mono text-sm leading-relaxed">
          {JSON.stringify(analysis, null, 2)}
        </pre>
      </div>
    </div>
  );
}
