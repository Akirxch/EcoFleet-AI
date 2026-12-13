import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Car,
  Check,
  CloudOff,
  Copy,
  FileImage,
  Loader2,
  Lock,
  PenLine,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MOCK_SCENARIO_PRESETS } from '../data/mockFleetData';
import { auditFuelBill } from '../services/fuelAuditService';
import {
  analyzeWithGemini,
  buildVerificationPhrase,
  runMockSimulation,
} from '../services/geminiService';
import type {
  ApiConfig,
  AuthUser,
  EcoFleetAnalysisResult,
  FleetClaimRecord,
  FuelBillInput,
  FuelType,
  PendingOfflineClaim,
  VehicleCategory,
} from '../types/ecofleet';
import {
  ApprovalStatusCell,
  DriverStatusCell,
  EngineStatusCell,
  getFatigueLabel,
  getIntoxicationLabel,
} from './StatusPill';
import { VideoCaptureCard } from './VideoCaptureCard';

interface DriverUploadTabProps {
  apiConfig: ApiConfig;
  claims: FleetClaimRecord[];
  currentUser: AuthUser;
  backendApiReady: boolean;
  isOffline: boolean;
  offlineQueue: PendingOfflineClaim[];
  onOpenSettings: () => void;
  onClaimRecorded: (record: FleetClaimRecord) => void;
  onEnqueueOffline: (item: PendingOfflineClaim) => void;
  onSyncOfflineQueue: () => Promise<void>;
  onGoToDashboard: (vehicleId: string) => void;
}

const CUSTOM_PRESET_ID = 'custom-vehicle';

const DEFAULT_CUSTOM_BILL_INPUT: FuelBillInput = {
  vehicle_id: '',
  vehicle_model: '',
  driver_id: 'TEST-01',
  driver_name: '',
  previous_odometer_km: 45000,
  odometer_km: 45420,
  fuel_liters: 35,
  fuel_cost_thb: 1260,
  vehicle_category: 'PERSONAL_CAR',
  fuel_type: 'GASOLINE',
};

export function DriverUploadTab({
  apiConfig,
  claims,
  currentUser,
  backendApiReady,
  isOffline,
  offlineQueue,
  onOpenSettings,
  onClaimRecorded,
  onEnqueueOffline,
  onSyncOfflineQueue,
  onGoToDashboard,
}: DriverUploadTabProps) {
  const initialPreset =
    (currentUser.role === 'DRIVER' && currentUser.assigned_vehicle_id
      ? MOCK_SCENARIO_PRESETS.find(
          (item) => item.billInput.vehicle_id === currentUser.assigned_vehicle_id,
        )
      : undefined) ?? MOCK_SCENARIO_PRESETS[0];
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [billInput, setBillInput] = useState<FuelBillInput>(initialPreset.billInput);

  const [exhaustFile, setExhaustFile] = useState<File | null>(null);
  const [driverFile, setDriverFile] = useState<File | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressMessage, setProgressMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestRecord, setLatestRecord] = useState<FleetClaimRecord | null>(null);
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [strictLiveOnly, setStrictLiveOnly] = useState(false);
  const [pdpaAccepted, setPdpaAccepted] = useState(true);
  const [fraudSimulated, setFraudSimulated] = useState(false);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  const receiptInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(receiptFile);
    setReceiptPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [receiptFile]);

  const isCustomMode = selectedPresetId === CUSTOM_PRESET_ID;
  const selectedPreset =
    MOCK_SCENARIO_PRESETS.find((item) => item.id === selectedPresetId) ??
    MOCK_SCENARIO_PRESETS[0];

  const distanceKm = Math.max(0, billInput.odometer_km - billInput.previous_odometer_km);
  const efficiencyKmPerL =
    billInput.fuel_liters > 0 ? Number((distanceKm / billInput.fuel_liters).toFixed(2)) : 0;

  const liveAnomalies = useMemo(
    () => auditFuelBill(billInput, claims),
    [billInput, claims],
  );

  const handleSelectPreset = (presetId: string) => {
    setFraudSimulated(false);
    if (presetId === CUSTOM_PRESET_ID) {
      setSelectedPresetId(CUSTOM_PRESET_ID);
      setBillInput(DEFAULT_CUSTOM_BILL_INPUT);
      setErrorMessage(null);
      return;
    }
    const preset = MOCK_SCENARIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setSelectedPresetId(preset.id);
    setBillInput({
      ...preset.billInput,
      vehicle_category: preset.billInput.vehicle_category ?? 'COMMERCIAL_FLEET',
      fuel_type: preset.billInput.fuel_type ?? 'DIESEL',
    });
    setErrorMessage(null);
  };

  const getNormalizedBillInput = (): FuelBillInput | null => {
    const trimmedVehicleId = billInput.vehicle_id.trim();
    if (!trimmedVehicleId) {
      setErrorMessage('กรุณากรอกทะเบียนรถก่อนเริ่มวิเคราะห์ (เช่น 1กข-1234 กทม.)');
      return null;
    }

    const category: VehicleCategory = billInput.vehicle_category ?? 'COMMERCIAL_FLEET';
    const fuelType: FuelType = billInput.fuel_type ?? 'DIESEL';

    return {
      ...billInput,
      vehicle_id: trimmedVehicleId,
      vehicle_model:
        billInput.vehicle_model.trim() ||
        (category === 'PERSONAL_CAR' ? 'รถยนต์ส่วนบุคคล' : 'รถเชิงพาณิชย์'),
      driver_id: billInput.driver_id.trim() || 'CUSTOM-01',
      driver_name: billInput.driver_name.trim() || 'ผู้ทดสอบ (Custom)',
      vehicle_category: category,
      fuel_type: fuelType,
    };
  };

  const buildRecord = (
    input: FuelBillInput,
    analysis: EcoFleetAnalysisResult,
    source: 'GEMINI_API' | 'MOCK_SIMULATION',
  ): FleetClaimRecord => ({
    analysis,
    vehicle_model: input.vehicle_model,
    driver_name: input.driver_name,
    previous_odometer_km: input.previous_odometer_km,
    odometer_km: input.odometer_km,
    fuel_liters: input.fuel_liters,
    fuel_cost_thb: input.fuel_cost_thb,
    fuel_efficiency_km_per_l: efficiencyKmPerL,
    analysis_source: source,
    exhaust_file_name:
      exhaustFile?.name ?? (isCustomMode ? 'custom_exhaust_video' : selectedPreset.exhaustSampleLabel),
    driver_file_name:
      driverFile?.name ?? (isCustomMode ? 'custom_driver_video' : selectedPreset.driverSampleLabel),
    receipt_file_name: receiptFile?.name,
    manager_reviewed: false,
    bill_anomalies: auditFuelBill(input, claims),
    pdpa_consented_at: new Date().toISOString(),
  });

  const handleToggleFraudSimulation = () => {
    if (fraudSimulated) {
      handleSelectPreset(selectedPresetId);
      return;
    }
    setBillInput((prev) => ({
      ...prev,
      fuel_liters: 450,
      fuel_cost_thb: 14850,
    }));
    setFraudSimulated(true);
  };

  const handleAnalyzeWithGemini = async () => {
    setErrorMessage(null);

    if (isOffline) {
      setErrorMessage('ขณะนี้อยู่ในโหมดออฟไลน์ กรุณากด "บันทึกคิวออฟไลน์" เพื่อรอซิงก์เมื่อมีสัญญาณเน็ต');
      return;
    }

    const normalizedInput = getNormalizedBillInput();
    if (!normalizedInput) return;

    if (!backendApiReady && !apiConfig.apiKey.trim()) {
      setErrorMessage(
        currentUser.role === 'MANAGER'
          ? 'ยังไม่ได้เชื่อมต่อ Backend API หรือ Gemini API Key กรุณากดปุ่มตั้งค่าด้านบนขวา หรือเลือกทดสอบด้วยข้อมูลจำลองด้านล่าง'
          : 'ยังไม่ได้ตั้งค่า Backend API Key กรุณาติดต่อผู้จัดการฟลีท หรือกดทดสอบข้อมูลจำลองด้านล่าง',
      );
      return;
    }
    if (!exhaustFile || !driverFile) {
      setErrorMessage(
        'การวิเคราะห์ด้วย Gemini API จริงจำเป็นต้องแนบทั้งคลิปวิดีโอท่อไอเสียและคลิปวิดีโอคนขับพูดยืนยันตัวตน',
      );
      return;
    }

    setIsAnalyzing(true);
    setProgressMessage('กำลังเตรียมข้อมูลส่งเข้า Gemini Multimodal API...');
    try {
      const result = await analyzeWithGemini({
        apiKey: apiConfig.apiKey,
        model: apiConfig.model,
        billInput: normalizedInput,
        exhaustFile,
        driverFile,
        receiptFile,
        useBackendProxy: backendApiReady,
        onProgress: setProgressMessage,
      });
      const record = buildRecord(normalizedInput, result, 'GEMINI_API');
      setLatestRecord(record);
      onClaimRecorded(record);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Gemini API';
      setErrorMessage(message);
    } finally {
      setIsAnalyzing(false);
      setProgressMessage('');
    }
  };

  const handleQueueOffline = () => {
    setErrorMessage(null);
    const normalizedInput = getNormalizedBillInput();
    if (!normalizedInput) return;

    onEnqueueOffline({
      id: `OFF-${Date.now()}`,
      queued_at: new Date().toISOString(),
      billInput: normalizedInput,
      presetId: selectedPresetId,
      exhaust_file_name:
        exhaustFile?.name ??
        (isCustomMode ? 'custom_exhaust_offline.mp4' : selectedPreset.exhaustSampleLabel),
      driver_file_name:
        driverFile?.name ??
        (isCustomMode ? 'custom_driver_offline.mp4' : selectedPreset.driverSampleLabel),
      receipt_file_name: receiptFile?.name,
      bill_anomalies: liveAnomalies,
      pdpa_consented_at: new Date().toISOString(),
    });
  };

  const handleTriggerSyncQueue = async () => {
    setIsSyncingQueue(true);
    try {
      await onSyncOfflineQueue();
    } finally {
      setIsSyncingQueue(false);
    }
  };

  const handleMockSimulate = async () => {
    setErrorMessage(null);
    const normalizedInput = getNormalizedBillInput();
    if (!normalizedInput) return;

    setIsAnalyzing(true);
    setProgressMessage('กำลังจำลองการวิเคราะห์จากชุดข้อมูลตัวอย่าง...');
    try {
      const result = await runMockSimulation(
        normalizedInput,
        selectedPresetId,
        setProgressMessage,
      );
      const record = buildRecord(normalizedInput, result, 'MOCK_SIMULATION');
      setLatestRecord(record);
      onClaimRecorded(record);
    } finally {
      setIsAnalyzing(false);
      setProgressMessage('');
    }
  };

  const handleCopyJson = async () => {
    if (!latestRecord) return;
    await navigator.clipboard.writeText(JSON.stringify(latestRecord.analysis, null, 2));
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 1800);
  };

  const latestAnalysis = latestRecord?.analysis;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
            ส่งหลักฐานตรวจควันดำ ความพร้อมคนขับ และเบิกบิลน้ำมัน
          </h1>
          <p className="mt-1 text-base text-[var(--color-muted)]">
            บันทึกข้อมูลการเติมน้ำมันคู่กับคลิปเร่งเครื่องและคลิปพูดยืนยันตัวตนเพื่อส่งวิเคราะห์และอนุมัติเบิกจ่ายอัตโนมัติ
          </p>
        </div>

        <div className="w-full lg:w-auto">
          <p className="mb-1.5 text-sm font-medium text-[var(--color-muted)]">
            เลือกรถตัวอย่าง 3 คัน หรือกำหนดข้อมูลรถเอง (Custom)
          </p>
          <div
            role="radiogroup"
            aria-label="เลือกรถตัวอย่างหรือกำหนดเอง"
            className="flex flex-col flex-wrap gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1 sm:flex-row"
          >
            {MOCK_SCENARIO_PRESETS.map((preset) => {
              const active = preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleSelectPreset(preset.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm font-medium transition-colors ${
                    active
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {preset.billInput.vehicle_id} · {preset.billInput.driver_name}
                </button>
              );
            })}
            <button
              type="button"
              role="radio"
              aria-checked={isCustomMode}
              onClick={() => handleSelectPreset(CUSTOM_PRESET_ID)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-left text-sm font-medium transition-colors ${
                isCustomMode
                  ? 'bg-[var(--color-accent)] text-white shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <PenLine className="h-3.5 w-3.5" />
              <span>กำหนดเอง (Custom)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Inputs */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[var(--color-ink)]">
                ข้อมูลรถ คนขับ และบิลเติมน้ำมัน
              </h2>
              {isCustomMode && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EE] px-2.5 py-0.5 text-xs font-semibold text-[#0F6E4F]">
                  <Car className="h-3.5 w-3.5" />
                  <span>โหมดกรอกข้อมูลรถเอง (รองรับรถยนต์ส่วนบุคคล)</span>
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {isCustomMode
                ? 'กรอกทะเบียน รุ่นรถ ชื่อผู้ขับขี่ และเลือกประเภทเชื้อเพลิงของรถที่ต้องการทดสอบ (เช่น รถยนต์ส่วนบุคคลของเพื่อน) ระบบจะส่งบริบทนี้ให้ Gemini วิเคราะห์พร้อมบันทึกเข้าแดชบอร์ด'
                : selectedPreset.summary}
            </p>

            {isCustomMode && (
              <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-3.5 sm:grid-cols-2">
                <div>
                  <span className="block text-xs font-semibold text-[var(--color-muted)]">
                    ประเภทรถ
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setBillInput({ ...billInput, vehicle_category: 'PERSONAL_CAR' })
                      }
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        (billInput.vehicle_category ?? 'PERSONAL_CAR') === 'PERSONAL_CAR'
                          ? 'bg-[var(--color-accent)] text-white shadow-xs'
                          : 'bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      รถยนต์ส่วนบุคคล
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBillInput({ ...billInput, vehicle_category: 'COMMERCIAL_FLEET' })
                      }
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        billInput.vehicle_category === 'COMMERCIAL_FLEET'
                          ? 'bg-[var(--color-accent)] text-white shadow-xs'
                          : 'bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      รถบรรทุก / ฟลีท
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[var(--color-muted)]">
                    ประเภทเชื้อเพลิง
                  </span>
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBillInput({ ...billInput, fuel_type: 'GASOLINE' })}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        (billInput.fuel_type ?? 'GASOLINE') === 'GASOLINE'
                          ? 'bg-[var(--color-accent)] text-white shadow-xs'
                          : 'bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      เบนซิน / แก๊สโซฮอล์
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillInput({ ...billInput, fuel_type: 'DIESEL' })}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                        billInput.fuel_type === 'DIESEL'
                          ? 'bg-[var(--color-accent)] text-white shadow-xs'
                          : 'bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      ดีเซล
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="vehicle-id"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  ทะเบียนรถ
                </label>
                <input
                  id="vehicle-id"
                  type="text"
                  placeholder="เช่น 1กข-1234 กทม."
                  value={billInput.vehicle_id}
                  onChange={(e) =>
                    setBillInput({ ...billInput, vehicle_id: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="vehicle-model"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  รุ่นและประเภทรถ
                </label>
                <input
                  id="vehicle-model"
                  type="text"
                  placeholder="เช่น Honda Civic / Toyota Yaris (รถยนต์ส่วนบุคคล)"
                  value={billInput.vehicle_model}
                  onChange={(e) =>
                    setBillInput({ ...billInput, vehicle_model: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="driver-id"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  {billInput.vehicle_category === 'PERSONAL_CAR'
                    ? 'รหัสอ้างอิง / ผู้ทดสอบ'
                    : 'รหัสพนักงาน'}
                </label>
                <input
                  id="driver-id"
                  type="text"
                  placeholder="เช่น TEST-01"
                  value={billInput.driver_id}
                  onChange={(e) =>
                    setBillInput({ ...billInput, driver_id: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="driver-name"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  {billInput.vehicle_category === 'PERSONAL_CAR'
                    ? 'ชื่อผู้ขับขี่ / เจ้าของรถ'
                    : 'ชื่อคนขับ'}
                </label>
                <input
                  id="driver-name"
                  type="text"
                  placeholder="เช่น ชื่อคนขับ / ผู้ทดสอบ"
                  value={billInput.driver_name}
                  onChange={(e) =>
                    setBillInput({ ...billInput, driver_name: e.target.value })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="prev-odometer"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  เลขไมล์ครั้งก่อน (กม.)
                </label>
                <input
                  id="prev-odometer"
                  type="number"
                  value={billInput.previous_odometer_km}
                  onChange={(e) =>
                    setBillInput({
                      ...billInput,
                      previous_odometer_km: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] tabular-nums focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="curr-odometer"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  เลขไมล์ปัจจุบัน (กม.)
                </label>
                <input
                  id="curr-odometer"
                  type="number"
                  value={billInput.odometer_km}
                  onChange={(e) =>
                    setBillInput({
                      ...billInput,
                      odometer_km: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] tabular-nums focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="fuel-liters"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  ปริมาณน้ำมันที่เติม (ลิตร)
                </label>
                <input
                  id="fuel-liters"
                  type="number"
                  step="0.1"
                  value={billInput.fuel_liters}
                  onChange={(e) =>
                    setBillInput({
                      ...billInput,
                      fuel_liters: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] tabular-nums focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="fuel-cost"
                  className="block text-sm font-medium text-[var(--color-ink)]"
                >
                  ยอดเงินตามบิล (บาท)
                </label>
                <input
                  id="fuel-cost"
                  type="number"
                  value={billInput.fuel_cost_thb}
                  onChange={(e) =>
                    setBillInput({
                      ...billInput,
                      fuel_cost_thb: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-ink)] tabular-nums focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--color-border)] pt-4 text-sm">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <span className="text-[var(--color-muted)]">ระยะทางรอบนี้: </span>
                  <strong className="font-semibold text-[var(--color-ink)] tabular-nums">
                    {distanceKm.toLocaleString('th-TH')} กม.
                  </strong>
                </div>
                <div>
                  <span className="text-[var(--color-muted)]">อัตราสิ้นเปลืองเฉลี่ย: </span>
                  <strong className="font-semibold text-[var(--color-ink)] tabular-nums">
                    {efficiencyKmPerL.toFixed(2)} กม./ลิตร
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleFraudSimulation}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    fraudSimulated
                      ? 'border-[#B42318]/40 bg-[#FDECEB] text-[#B42318]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {fraudSimulated ? (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>คืนค่าบิลปกติ</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                      <span>จำลองบิลผิดปกติ</span>
                    </>
                  )}
                </button>
                {receiptPreviewUrl && receiptFile ? (
                  <div className="flex items-center gap-2">
                    <img
                      src={receiptPreviewUrl}
                      alt="ตัวอย่างใบเสร็จน้ำมัน"
                      className="h-9 w-9 rounded border border-[var(--color-border)] object-cover"
                    />
                    <span className="max-w-36 truncate text-sm text-[var(--color-ink)]">
                      {receiptFile.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setReceiptFile(null)}
                      aria-label="ลบใบเสร็จ"
                      className="rounded p-1 text-[#B42318] transition-colors hover:bg-[#FDECEB]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => receiptInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-1.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[#DFE5E2]"
                  >
                    <FileImage className="h-4 w-4" />
                    <span>แนบภาพใบเสร็จน้ำมัน (ถ้ามี)</span>
                  </button>
                )}
                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    setReceiptFile(picked);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
            </div>

            {liveAnomalies.length > 0 && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-[#F3C5C1] bg-[#FDECEB] p-3.5 text-sm"
              >
                <div className="flex items-center gap-2 font-semibold text-[#B42318]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    ตรวจพบบิลน้ำมันผิดปกติ ({liveAnomalies.length} รายการ) — ระบบกฎตายตัว (ไม่ต้องรอ AI)
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {liveAnomalies.map((anomaly, idx) => (
                    <li key={`${anomaly.code}-${idx}`} className="text-xs text-[#7A1B12]">
                      <span className="mr-1.5 inline-block rounded bg-[#B42318] px-1.5 py-0.5 font-semibold text-white">
                        {anomaly.severity === 'HIGH' ? 'เสี่ยงสูง' : 'เฝ้าระวัง'}
                      </span>
                      <strong>{anomaly.title}:</strong> {anomaly.detail}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                {strictLiveOnly ? (
                  <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-accent)]" />
                ) : (
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-muted)]" />
                )}
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    โหมดการส่งหลักฐานวิดีโอ (Anti-Spoofing Control)
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                    {strictLiveOnly
                      ? 'โหมดใช้งานจริง: ปิดปุ่มอัปโหลดไฟล์จากเครื่อง บังคับถ่ายสด 6 วินาที + ฝัง GPS และเวลาปัจจุบันเพื่อป้องกันการสวมคลิปเก่า'
                      : 'โหมดทดสอบ/เดโม: อนุญาตให้อัปโหลดไฟล์ตัวอย่างเพื่อทดสอบระบบ และสลับเป็นโหมดกันโกงได้ทุกเมื่อ'}
                  </p>
                </div>
              </div>
              <div
                role="group"
                aria-label="เลือกโหมดการส่งหลักฐาน"
                className="inline-flex shrink-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1"
              >
                <button
                  type="button"
                  aria-pressed={!strictLiveOnly}
                  onClick={() => setStrictLiveOnly(false)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    !strictLiveOnly
                      ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  โหมดทดสอบ (Demo)
                </button>
                <button
                  type="button"
                  aria-pressed={strictLiveOnly}
                  onClick={() => setStrictLiveOnly(true)}
                  className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    strictLiveOnly
                      ? 'bg-[var(--color-accent)] text-white shadow-xs'
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <Lock className="h-3 w-3" />
                  <span>โหมดจริง (กันโกง)</span>
                </button>
              </div>
            </div>

            <VideoCaptureCard
              title="คลิปที่ 1: วิดีโอท่อไอเสียขณะเร่งเครื่อง (Snap-Acceleration Test)"
              description="ถ่ายคลิป 6 วินาทีขณะเบิ้ลเครื่อง (หรืออัปโหลดไฟล์ในโหมดทดสอบ) เพื่อตรวจความทึบแสงควันดำเทียบเกณฑ์ใหม่ ตรอ. ≤ 20% (วิกฤต 30%) และเสียงเครื่องยนต์แบบ Raw"
              file={exhaustFile}
              onFileChange={setExhaustFile}
              accept="video/mp4,video/webm,video/quicktime,video/*"
              strictLiveOnly={strictLiveOnly}
              audioMode="engine"
              sampleLabel={isCustomMode ? undefined : selectedPreset.exhaustSampleLabel}
              facingMode="environment"
            />

            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--color-border)] bg-[#E6F4EE]/55 px-4 py-3">
                <p className="text-sm font-medium text-[var(--color-muted)]">
                  ประโยคยืนยันตัวตนที่คนขับต้องพูดในคลิปที่ 2
                </p>
                <p className="mt-1 text-base font-semibold text-[var(--color-ink)]">
                  "{buildVerificationPhrase(billInput)}"
                </p>
              </div>

              <VideoCaptureCard
                title="คลิปที่ 2: วิดีโอหรือเสียงคนขับพูดรายงานตัว (Sobriety & Liveness)"
                description="ถ่ายคลิปหน้าตรง 6 วินาที (หรืออัปโหลดไฟล์ในโหมดทดสอบ) เพื่อวิเคราะห์ความชัดของการพูด สบตา อาการมึนเมา และความอ่อนล้า"
                file={driverFile}
                onFileChange={setDriverFile}
                accept="video/mp4,video/webm,video/quicktime,video/*,audio/*"
                strictLiveOnly={strictLiveOnly}
                audioMode="speech"
                sampleLabel={isCustomMode ? undefined : selectedPreset.driverSampleLabel}
                facingMode="user"
              />
            </div>
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C5C1] bg-[#FDECEB] p-4 text-sm text-[#B42318]"
            >
              <p className="font-medium">{errorMessage}</p>
              {!backendApiReady &&
                !apiConfig.apiKey.trim() &&
                currentUser.role === 'MANAGER' && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="mt-2 font-semibold underline"
                >
                  เปิดหน้าต่างใส่ Gemini API Key
                </button>
              )}
            </div>
          )}

          {isOffline && (
            <div
              role="status"
              className="rounded-xl border border-[#F2C97D] bg-[#FEF3E2] p-4 text-sm text-[#8F4F04]"
            >
              <div className="flex items-center gap-2 font-semibold">
                <CloudOff className="h-4 w-4 shrink-0 text-[#D97706]" />
                <span>โหมดออฟไลน์ (Offline Queue Mode): สัญญาณเน็ตขาดหาย</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed">
                สามารถถ่ายคลิป กรอกเลขไมล์ และตรวจบิลผิดปกติในเครื่องได้ตามปกติ
                แล้วกดบันทึกเข้าคิวไว้ เมื่อกลับมามีสัญญาณเน็ต ระบบพร้อมซิงก์ขึ้นแดชบอร์ดทันที
              </p>
            </div>
          )}

          {!isOffline && offlineQueue.length > 0 && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#A6D8BF] bg-[#E6F4EE] p-4 text-sm text-[#0B4F38]"
            >
              <div>
                <p className="font-semibold">
                  มีรายการรอซิงก์จากโหมดออฟไลน์ ({offlineQueue.length} รายการ)
                </p>
                <p className="text-xs">
                  เชื่อมต่ออินเทอร์เน็ตแล้ว สามารถส่งข้อมูลค้างส่งเข้าแดชบอร์ดส่วนกลางได้ทันที
                </p>
              </div>
              <button
                type="button"
                disabled={isSyncingQueue}
                onClick={handleTriggerSyncQueue}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F6E4F] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B553D] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingQueue ? 'animate-spin' : ''}`} />
                <span>ซิงก์คิวทั้งหมดทันที</span>
              </button>
            </div>
          )}

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={pdpaAccepted}
                onChange={(e) => setPdpaAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--color-border)] accent-[var(--color-accent)]"
              />
              <span className="text-xs leading-relaxed text-[var(--color-muted)]">
                <strong className="text-[var(--color-ink)]">
                  ยินยอมให้ประมวลผลคลิปวิดีโอและเสียงตาม PDPA:
                </strong>{' '}
                ระบบใช้คลิปท่อไอเสียและคลิปยืนยันตัวตนเพื่อคัดกรองควันดำและความพร้อมเบื้องต้นเท่านั้น (Human-in-the-loop) และ{' '}
                <strong className="text-[var(--color-ink)]">ลบไฟล์วิดีโอ/เสียงต้นฉบับอัตโนมัติภายใน 90 วัน</strong>
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            {isOffline ? (
              <button
                type="button"
                disabled={isAnalyzing || !pdpaAccepted}
                onClick={handleQueueOffline}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#B45309] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <CloudOff className="h-4 w-4" />
                <span>บันทึกคิวออฟไลน์ (รอซิงก์เมื่อมีเน็ต)</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isAnalyzing || !pdpaAccepted}
                onClick={handleAnalyzeWithGemini}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isAnalyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>วิเคราะห์วิดีโอด้วย Gemini AI</span>
              </button>
            )}

            <button
              type="button"
              disabled={isAnalyzing || !pdpaAccepted || isOffline}
              onClick={handleMockSimulate}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>ทดสอบผลวิเคราะห์จากข้อมูลจำลองทันที</span>
            </button>
          </div>
        </div>

        {/* Right Column: Structured Analysis Output */}
        <div className="lg:col-span-5">
          <div className="sticky top-24 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-5">
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">
              ผลการประเมินและคำตัดสินการเบิกบิล
            </h2>

            {isAnalyzing ? (
              <div className="mt-6 flex flex-col items-center justify-center py-12 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-[var(--color-accent)]" />
                <p className="mt-3 text-base font-medium text-[var(--color-ink)]">
                  กำลังประมวลผลข้อมูล Multimodal
                </p>
                <p className="mt-1 text-sm text-[var(--color-muted)]">{progressMessage}</p>
              </div>
            ) : !latestAnalysis || !latestRecord ? (
              <div className="mt-4 border-t border-[var(--color-border)] pt-5 text-sm text-[var(--color-muted)]">
                <p>
                  เลือกตัวอย่างรถด้านบนแล้วแนบคลิปวิดีโอทั้ง 2 ส่วนเพื่อวิเคราะห์ผ่าน{' '}
                  <span className="font-medium text-[var(--color-ink)]">@google/genai</span>{' '}
                  หรือกด "ทดสอบผลวิเคราะห์จากข้อมูลจำลองทันที" เพื่อดูผลลัพธ์และบันทึกเข้าแดชบอร์ดศูนย์กลาง
                </p>
                <dl className="mt-4 space-y-2 border-t border-[var(--color-border)] pt-4">
                  <div className="flex justify-between">
                    <dt>เกณฑ์ควันดำใหม่ ตรอ.</dt>
                    <dd className="font-medium text-[var(--color-ink)] tabular-nums">
                      ≤ 20% (วิกฤต ≥ 30%)
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt>การเชื่อมต่อ API</dt>
                    <dd className="font-medium text-[var(--color-ink)]">
                      {backendApiReady ? `Server Proxy (${apiConfig.model})` : apiConfig.model}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-4">
                  <div>
                    <p className="text-sm text-[var(--color-muted)] tabular-nums">
                      รหัสเคลม {latestAnalysis.claim_id} ·{' '}
                      {latestRecord.analysis_source === 'GEMINI_API'
                        ? 'วิเคราะห์จริงผ่าน Gemini API'
                        : 'ผลจำลองจากชุดข้อมูลตัวอย่าง'}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[var(--color-ink)]">
                      ทะเบียน {latestAnalysis.vehicle_id} · พนักงาน {latestAnalysis.driver_id}
                    </p>
                  </div>
                  <ApprovalStatusCell status={latestAnalysis.fuel_claim_approval} />
                </div>

                {latestRecord.bill_anomalies && latestRecord.bill_anomalies.length > 0 && (
                  <div className="rounded-lg border border-[#F3C5C1] bg-[#FDECEB] p-3 text-xs text-[#7A1B12]">
                    <p className="font-semibold text-[#B42318]">
                      คำเตือนจากระบบตรวจจับบิลผิดปกติ ({latestRecord.bill_anomalies.length} ข้อ)
                    </p>
                    <ul className="mt-1 space-y-1">
                      {latestRecord.bill_anomalies.map((item, idx) => (
                        <li key={`${item.code}-${idx}`}>
                          • <strong>{item.title}:</strong> {item.detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Engine & Emission Analysis */}
                <div className="border-t border-[var(--color-border)] pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[var(--color-ink)]">
                      สุขภาพเครื่องยนต์และควันดำ
                    </h3>
                    <EngineStatusCell status={latestAnalysis.vehicle_analysis.engine_status} />
                  </div>

                  <div className="mt-3">
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="text-[var(--color-muted)]">
                        ค่าความทึบแสงควันดำ (เกณฑ์ใหม่ ตรอ. ≤ 20% / วิกฤต 30%)
                      </span>
                      <span className="text-base font-bold text-[var(--color-ink)] tabular-nums">
                        {latestAnalysis.vehicle_analysis.smoke_opacity_percent}%
                      </span>
                    </div>
                    <div className="relative mt-2 h-3 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                      <div
                        className={`h-full rounded-full transition-transform ${
                          latestAnalysis.vehicle_analysis.smoke_opacity_percent >= 30
                            ? 'bg-[#B42318]'
                            : latestAnalysis.vehicle_analysis.smoke_opacity_percent > 20
                              ? 'bg-[#D97706]'
                              : 'bg-[#0F7653]'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            latestAnalysis.vehicle_analysis.smoke_opacity_percent,
                          )}%`,
                        }}
                      />
                      <div
                        aria-hidden="true"
                        title="เกณฑ์ใหม่ ตรอ. 20%"
                        className="absolute top-0 bottom-0 left-[20%] w-0.5 bg-[#D97706]"
                      />
                      <div
                        aria-hidden="true"
                        title="เพดานวิกฤต 30%"
                        className="absolute top-0 bottom-0 left-[30%] w-0.5 bg-[#B42318]"
                      />
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-[var(--color-ink)]">
                    <span className="font-medium text-[var(--color-muted)]">ข้อสันนิษฐาน: </span>
                    {latestAnalysis.vehicle_analysis.suspected_issue}
                  </p>
                  <p className="mt-1.5 text-sm text-[var(--color-ink)]">
                    <span className="font-medium text-[var(--color-muted)]">คำแนะนำ: </span>
                    {latestAnalysis.vehicle_analysis.recommended_action}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-3 rounded-lg bg-[var(--color-surface-subtle)] p-3">
                    <div>
                      <p className="text-sm text-[var(--color-muted)]">น้ำมันสูญเสีย/เดือน</p>
                      <p className="mt-0.5 text-base font-bold text-[var(--color-ink)] tabular-nums">
                        ฿
                        {latestAnalysis.vehicle_analysis.estimated_fuel_waste_thb_per_month.toLocaleString(
                          'th-TH',
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-[var(--color-muted)]">ลด CO2 ได้/เดือน</p>
                      <p className="mt-0.5 text-base font-bold text-[#0F6E4F] tabular-nums">
                        {latestAnalysis.vehicle_analysis.potential_co2_reduction_kg_per_month.toLocaleString(
                          'th-TH',
                        )}{' '}
                        กก.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Driver Sobriety Analysis */}
                <div className="border-t border-[var(--color-border)] pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-[var(--color-ink)]">
                      ความพร้อมและสติสัมปชัญญะคนขับ
                    </h3>
                    <DriverStatusCell
                      status={latestAnalysis.driver_sobriety_analysis.driver_status}
                    />
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                    <div className="rounded-lg bg-[var(--color-surface-subtle)] p-2.5">
                      <dt className="text-[var(--color-muted)]">ความชัดการพูด</dt>
                      <dd className="mt-0.5 font-bold text-[var(--color-ink)] tabular-nums">
                        {latestAnalysis.driver_sobriety_analysis.speech_clarity_score}/100
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--color-surface-subtle)] p-2.5">
                      <dt className="text-[var(--color-muted)]">เสี่ยงมึนเมา</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                        {getIntoxicationLabel(
                          latestAnalysis.driver_sobriety_analysis.intoxication_risk,
                        )}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-[var(--color-surface-subtle)] p-2.5">
                      <dt className="text-[var(--color-muted)]">ความอ่อนล้า</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                        {getFatigueLabel(
                          latestAnalysis.driver_sobriety_analysis.fatigue_indicator,
                        )}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-2.5 text-sm text-[var(--color-ink)]">
                    {latestAnalysis.driver_sobriety_analysis.notes}
                  </p>
                </div>

                {/* JSON Output + Go to Dashboard */}
                <div className="border-t border-[var(--color-border)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRawJson((prev) => !prev)}
                      className="text-sm font-medium text-[var(--color-accent)] hover:underline"
                    >
                      {showRawJson ? 'ซ่อนโครงสร้าง JSON' : 'ดูโครงสร้าง JSON (SPEC.md)'}
                    </button>

                    {currentUser.role === 'MANAGER' && (
                      <button
                        type="button"
                        onClick={() => onGoToDashboard(latestAnalysis.vehicle_id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
                      >
                        <span>ดูประวัติรถคันนี้ในแดชบอร์ด</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {showRawJson && (
                    <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[#111C18] p-3 text-[#E6F4EE]">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-mono text-sm text-[#9FB5AC]">
                          Structured JSON Output
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyJson}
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
                      <pre className="max-h-72 overflow-auto font-mono text-sm leading-relaxed">
                        {JSON.stringify(latestAnalysis, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
