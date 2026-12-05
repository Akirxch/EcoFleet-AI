import type {
  DriverStatus,
  EngineStatus,
  FatigueIndicator,
  FuelClaimApproval,
  IntoxicationRisk,
} from '../types/ecofleet';

type StatusTone = 'pass' | 'warning' | 'critical';

const TONE_CLASSES: Record<StatusTone, string> = {
  pass: 'bg-[#E6F4EE] text-[#0F7653]',
  warning: 'bg-[#FEF3E2] text-[#A15C07]',
  critical: 'bg-[#FDECEB] text-[#B42318]',
};

export function EngineStatusCell({ status }: { status: EngineStatus }) {
  const map: Record<EngineStatus, { label: string; tone: StatusTone }> = {
    NORMAL: { label: 'ปกติ', tone: 'pass' },
    WARNING: { label: 'เตือนซ่อมบำรุง', tone: 'warning' },
    CRITICAL: { label: 'วิกฤต', tone: 'critical' },
  };
  const item = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2.5 py-1 text-sm font-medium ${TONE_CLASSES[item.tone]}`}
    >
      {item.label}
    </span>
  );
}

export function DriverStatusCell({ status }: { status: DriverStatus }) {
  const map: Record<DriverStatus, { label: string; tone: StatusTone }> = {
    PASS: { label: 'ผ่านเกณฑ์', tone: 'pass' },
    REVIEW_REQUIRED: { label: 'รอตรวจสอบ', tone: 'warning' },
    FAIL: { label: 'ไม่พร้อมขับขี่', tone: 'critical' },
  };
  const item = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2.5 py-1 text-sm font-medium ${TONE_CLASSES[item.tone]}`}
    >
      {item.label}
    </span>
  );
}

export function ApprovalStatusCell({ status }: { status: FuelClaimApproval }) {
  const map: Record<FuelClaimApproval, { label: string; tone: StatusTone }> = {
    APPROVED: { label: 'อนุมัติเบิกเงิน', tone: 'pass' },
    APPROVED_WITH_MAINTENANCE_ALERT: {
      label: 'อนุมัติพร้อมแจ้งซ่อม',
      tone: 'warning',
    },
    HOLD_FOR_SAFETY_REVIEW: {
      label: 'ระงับเพื่อตรวจความปลอดภัย',
      tone: 'critical',
    },
    REJECTED: { label: 'ไม่อนุมัติ', tone: 'critical' },
  };
  const item = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-md px-2.5 py-1 text-sm font-medium ${TONE_CLASSES[item.tone]}`}
    >
      {item.label}
    </span>
  );
}

export function getIntoxicationLabel(risk: IntoxicationRisk): string {
  if (risk === 'HIGH') return 'สูง';
  if (risk === 'MEDIUM') return 'ปานกลาง';
  return 'ต่ำ';
}

export function getFatigueLabel(fatigue: FatigueIndicator): string {
  if (fatigue === 'HIGH') return 'อ่อนล้าสูง';
  if (fatigue === 'MODERATE') return 'อ่อนล้าปานกลาง';
  return 'ปกติ';
}
