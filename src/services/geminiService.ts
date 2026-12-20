import { GoogleGenAI, Type } from '@google/genai';
import { MOCK_SCENARIO_PRESETS } from '../data/mockFleetData';
import {
  compressImageToJpegBase64,
  fileToBase64,
  normalizeMediaMimeType,
  prepareMediaPartsForProxy,
} from './mediaCompressor';
import type {
  DriverStatus,
  EcoFleetAnalysisResult,
  EngineStatus,
  FatigueIndicator,
  FuelBillInput,
  FuelClaimApproval,
  FuelType,
  GeminiModelOption,
  IntoxicationRisk,
} from '../types/ecofleet';

const INLINE_LIMIT_BYTES = 12 * 1024 * 1024;
const SERVERLESS_PROXY_RAW_LIMIT_BYTES = 2_700_000;
const SERVERLESS_PROXY_JSON_HARD_LIMIT_BYTES = 4_250_000;
const FILE_POLL_INTERVAL_MS = 1500;
const FILE_POLL_TIMEOUT_MS = 60000;
const DIESEL_PRICE_THB_PER_LITER = 33;
const TGO_CO2_KG_PER_LITER = 2.7;
const GASOLINE_PRICE_THB_PER_LITER = 36;
const TGO_GASOLINE_CO2_KG_PER_LITER = 2.31;

export async function checkBackendApiStatus(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { backendConfigured?: boolean };
    return Boolean(data?.backendConfigured);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

function calculateDeterministicCo2Kg(
  fuelWasteThbPerMonth: number,
  fuelType: FuelType = 'DIESEL',
): number {
  if (fuelWasteThbPerMonth <= 0 || Number.isNaN(fuelWasteThbPerMonth)) return 0;
  const pricePerLiter =
    fuelType === 'GASOLINE' ? GASOLINE_PRICE_THB_PER_LITER : DIESEL_PRICE_THB_PER_LITER;
  const tgoFactor =
    fuelType === 'GASOLINE' ? TGO_GASOLINE_CO2_KG_PER_LITER : TGO_CO2_KG_PER_LITER;
  return Math.round((fuelWasteThbPerMonth / pricePerLiter) * tgoFactor);
}

export function buildVerificationPhrase(billInput: FuelBillInput): string {
  const plate = billInput.vehicle_id.trim() || '(ระบุทะเบียนรถ)';
  if (billInput.vehicle_category === 'PERSONAL_CAR') {
    const driver = billInput.driver_name.trim() || 'ผู้ทดสอบ';
    return `ผู้ขับขี่ ${driver} ทะเบียน ${plate} พร้อมทดสอบระบบครับ`;
  }
  const driverId = billInput.driver_id.trim() || 'DRV-001';
  return `รหัสพนักงาน ${driverId} ทะเบียน ${plate} พร้อมปฏิบัติหน้าที่ครับ`;
}

export interface AnalyzeWithGeminiParams {
  apiKey: string;
  model: GeminiModelOption;
  billInput: FuelBillInput;
  exhaustFile: File | null;
  driverFile: File | null;
  receiptFile: File | null;
  useBackendProxy?: boolean;
  onProgress?: (stage: string) => void;
}

function generateClaimId(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const seq = String(Math.floor(100 + Math.random() * 900));
  return `CLM-${yyyy}${mm}${dd}-${seq}`;
}

function clamp(num: number, min: number, max: number): number {
  if (Number.isNaN(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function normalizeEngineStatus(_value: unknown, opacity: number): EngineStatus {
  if (opacity >= 30) return 'CRITICAL';
  if (opacity >= 21) return 'WARNING';
  return 'NORMAL';
}

function normalizeIntoxicationRisk(value: unknown, speechClarity: number): IntoxicationRisk {
  const normalized = String(value ?? '').trim().toUpperCase();
  let risk: IntoxicationRisk = 'LOW';
  if (normalized.includes('HIGH') || normalized.includes('สูง')) risk = 'HIGH';
  else if (normalized.includes('MED') || normalized.includes('MOD') || normalized.includes('กลาง')) risk = 'MEDIUM';

  // Deterministic clarity guardrail so slurred/unclear speech cannot slip through as LOW
  if (speechClarity < 60) return 'HIGH';
  if (speechClarity < 78 && risk === 'LOW') return 'MEDIUM';
  return risk;
}

function normalizeFatigueIndicator(value: unknown): FatigueIndicator {
  const normalized = String(value ?? '').trim().toUpperCase();
  if (normalized.includes('HIGH') || normalized.includes('สูง')) return 'HIGH';
  if (normalized.includes('MOD') || normalized.includes('MED') || normalized.includes('กลาง')) return 'MODERATE';
  return 'NORMAL';
}

function normalizeDriverStatus(
  _value: unknown,
  risk: IntoxicationRisk,
  fatigue: FatigueIndicator,
): DriverStatus {
  if (risk === 'HIGH' || fatigue === 'HIGH') return 'FAIL';
  if (risk === 'MEDIUM' || fatigue === 'MODERATE') return 'REVIEW_REQUIRED';
  return 'PASS';
}

function normalizeApproval(
  value: unknown,
  engineStatus: EngineStatus,
  driverStatus: DriverStatus,
): FuelClaimApproval {
  if (driverStatus === 'FAIL' || engineStatus === 'CRITICAL') {
    const normalized = String(value ?? '').trim().toUpperCase();
    return normalized === 'REJECTED' ? 'REJECTED' : 'HOLD_FOR_SAFETY_REVIEW';
  }
  if (engineStatus === 'WARNING' || driverStatus === 'REVIEW_REQUIRED') {
    return 'APPROVED_WITH_MAINTENANCE_ALERT';
  }
  const normalized = String(value ?? '').trim().toUpperCase();
  if (
    normalized === 'APPROVED' ||
    normalized === 'APPROVED_WITH_MAINTENANCE_ALERT' ||
    normalized === 'HOLD_FOR_SAFETY_REVIEW' ||
    normalized === 'REJECTED'
  ) {
    return normalized;
  }
  return 'APPROVED';
}

async function uploadAndWaitFile(ai: GoogleGenAI, file: File) {
  const mimeType = normalizeMediaMimeType(file.type, 'video/mp4');
  const uploaded = await ai.files.upload({
    file,
    config: { mimeType },
  });

  if (!uploaded.name) {
    throw new Error(`อัปโหลดไฟล์ ${file.name} ไม่สำเร็จ`);
  }

  const startTime = Date.now();
  let current = uploaded;
  while (current.state === 'PROCESSING') {
    if (Date.now() - startTime > FILE_POLL_TIMEOUT_MS) {
      throw new Error(`ไฟล์ ${file.name} ใช้เวลาประมวลผลนานเกินกำหนด`);
    }
    await new Promise((resolve) => setTimeout(resolve, FILE_POLL_INTERVAL_MS));
    current = await ai.files.get({ name: uploaded.name });
  }

  if (current.state === 'FAILED') {
    throw new Error(`Gemini ไม่สามารถประมวลผลไฟล์ ${file.name} ได้`);
  }

  if (!current.uri) {
    throw new Error(`ไม่พบ URI ของไฟล์ ${file.name}`);
  }

  return {
    fileData: {
      fileUri: current.uri,
      mimeType: current.mimeType || mimeType,
    },
  };
}

export async function analyzeWithGemini({
  apiKey,
  model,
  billInput,
  exhaustFile,
  driverFile,
  receiptFile,
  useBackendProxy = false,
  onProgress,
}: AnalyzeWithGeminiParams): Promise<EcoFleetAnalysisResult> {
  const trimmedKey = apiKey.trim();
  if (!exhaustFile || !driverFile) {
    throw new Error('กรุณาแนบทั้งวิดีโอท่อไอเสียและวิดีโอคนขับยืนยันตัวตน');
  }

  const distanceKm = Math.max(0, billInput.odometer_km - billInput.previous_odometer_km);
  const efficiencyKmPerL =
    billInput.fuel_liters > 0 ? Number((distanceKm / billInput.fuel_liters).toFixed(2)) : 0;

  const totalBytes =
    exhaustFile.size + driverFile.size + (receiptFile ? receiptFile.size : 0);
  const shouldUseProxy =
    useBackendProxy && (totalBytes <= SERVERLESS_PROXY_RAW_LIMIT_BYTES || !trimmedKey);
  const needsProxyCompaction =
    shouldUseProxy && totalBytes > SERVERLESS_PROXY_RAW_LIMIT_BYTES;

  if (!shouldUseProxy && !trimmedKey) {
    throw new Error('กรุณาระบุ Gemini API Key ในเมนูตั้งค่า หรือเปิดใช้ Backend API Key บน Server');
  }

  const ai = !shouldUseProxy ? new GoogleGenAI({ apiKey: trimmedKey }) : null;
  const useFilesApi = !shouldUseProxy && totalBytes > INLINE_LIMIT_BYTES;

  onProgress?.(
    needsProxyCompaction
      ? `ไฟล์รวมขนาด ${(totalBytes / (1024 * 1024)).toFixed(1)} MB — กำลังบีบอัดเฟรมภาพและเสียง 16 kHz อัตโนมัติสำหรับส่งเข้าเซิร์ฟเวอร์...`
      : shouldUseProxy
        ? 'กำลังส่งข้อมูลผ่าน Backend Server (API Key ฝั่งเซิร์ฟเวอร์)...'
        : useFilesApi
          ? 'กำลังอัปโหลดวิดีโอขนาดใหญ่ขึ้น Gemini Files API...'
          : 'กำลังเข้ารหัสวิดีโอและข้อมูลบิลน้ำมัน...',
  );

  const mediaParts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
    | { fileData: { fileUri: string; mimeType: string } }
  > = [];

  const attachMedia = async (label: string, file: File) => {
    if (shouldUseProxy) {
      const prepared = await prepareMediaPartsForProxy(label, file, needsProxyCompaction);
      mediaParts.push(...prepared.parts);
      return;
    }

    mediaParts.push({ text: label });
    if (useFilesApi && ai) {
      const part = await uploadAndWaitFile(ai, file);
      mediaParts.push(part);
    } else if (file.type.startsWith('image/') && file.size > 300_000) {
      const compressed = await compressImageToJpegBase64(file);
      mediaParts.push({ inlineData: compressed });
    } else {
      const base64 = await fileToBase64(file);
      mediaParts.push({
        inlineData: {
          mimeType: normalizeMediaMimeType(file.type, 'video/mp4'),
          data: base64,
        },
      });
    }
  };

  const verificationPhrase = buildVerificationPhrase(billInput);
  const vehicleCategory = billInput.vehicle_category ?? 'COMMERCIAL_FLEET';
  const fuelType: FuelType = billInput.fuel_type ?? 'DIESEL';
  const vehicleCategoryLabel =
    vehicleCategory === 'PERSONAL_CAR' ? 'รถยนต์ส่วนบุคคล' : 'รถเชิงพาณิชย์ในฟลีท';
  const fuelTypeLabel = fuelType === 'GASOLINE' ? 'เบนซิน / แก๊สโซฮอล์' : 'ดีเซล';
  const fuelPricePerLiter =
    fuelType === 'GASOLINE' ? GASOLINE_PRICE_THB_PER_LITER : DIESEL_PRICE_THB_PER_LITER;
  const tgoFactor =
    fuelType === 'GASOLINE' ? TGO_GASOLINE_CO2_KG_PER_LITER : TGO_CO2_KG_PER_LITER;

  await attachMedia(
    'หลักฐานที่ 1: คลิปวิดีโอท่อไอเสียขณะเร่งเครื่อง (Snap-Acceleration Test) ใช้ประเมินค่าความทึบแสงควันดำเทียบเกณฑ์ใหม่ ตรอ. ≤ 20% (บังคับใช้ 1 พ.ย. 2568) และเพดานวิกฤต 30% ร่วมกับเสียงเครื่องยนต์เพื่อวิเคราะห์อาการสึกหรอ',
    exhaustFile,
  );
  await attachMedia(
    `หลักฐานที่ 2: คลิปวิดีโอ/เสียงคนขับพูดประโยคยืนยันตัวตน ("${verificationPhrase}") ใช้ตรวจความชัดของการพูด อาการลิ้นพันกัน การสบตา และความเหนื่อยล้า`,
    driverFile,
  );
  if (receiptFile) {
    await attachMedia('หลักฐานที่ 3: ภาพใบเสร็จเติมน้ำมันสำหรับตรวจสอบประกอบบิล', receiptFile);
  }

  const systemPrompt = `คุณคือระบบ FleetPulso AI ผู้เชี่ยวชาญด้านการวิเคราะห์สุขภาพเครื่องยนต์${fuelType === 'GASOLINE' ? 'เบนซิน/รถยนต์ส่วนบุคคล และเครื่องยนต์' : 'ดีเซลเชิงพาณิชย์'} เกณฑ์ควันดำใหม่ ตรอ. ≤ 20% (บังคับใช้ 1 พ.ย. 2568) และเพดานวิกฤต 30% การประเมินความประหยัดน้ำมันและคาร์บอน รวมถึงการคัดกรองความพร้อมและความปลอดภัยของผู้ขับขี่ (Sobriety & Fatigue Detection)

ข้อมูลบิลน้ำมันและรถที่ส่งเข้ามา:
- ประเภทรถ: ${vehicleCategoryLabel} (เชื้อเพลิง: ${fuelTypeLabel})
- ทะเบียนรถ: ${billInput.vehicle_id} (${billInput.vehicle_model})
- รหัสพนักงาน/ผู้ทดสอบ: ${billInput.driver_id} (${billInput.driver_name})
- เลขไมล์ครั้งก่อน: ${billInput.previous_odometer_km} กม.
- เลขไมล์ปัจจุบัน: ${billInput.odometer_km} กม. (ระยะทางรอบนี้ ${distanceKm} กม.)
- ปริมาณน้ำมันที่เติม: ${billInput.fuel_liters} ลิตร (ยอดเงิน ${billInput.fuel_cost_thb} บาท, อัตราสิ้นเปลือง ${efficiencyKmPerL} กม./ลิตร)

ข้อกำหนดการประเมิน:
1. ประเมินค่าความทึบแสงควันดำ (smoke_opacity_percent 0-100): 0-20% จัดเป็น NORMAL (สีเขียว ผ่านเกณฑ์ใหม่ ตรอ. ≤ 20%), 21-29% จัดเป็น WARNING (สีเหลือง เกินเกณฑ์ใหม่ >20% เตือนซ่อมภายใน 7 วันก่อนถึงเพดานวิกฤต), >= 30% จัดเป็น CRITICAL (สีแดง วิกฤต เสี่ยงถูกปรับ 5,000 บ. และพ่นห้ามใช้)
2. คำนวณ estimated_fuel_waste_thb_per_month (บาท/เดือน ที่ราคาน้ำมัน${fuelTypeLabel}ราว ${fuelPricePerLiter} บาท/ลิตร) และ potential_co2_reduction_kg_per_month (กก. CO2/เดือน ที่ ${tgoFactor} กก. CO2/ลิตร ตามค่ามาตรฐาน อบก. / TGO) หากเครื่องยนต์เผาไหม้ไม่สมบูรณ์ให้ประเมินมูลค่าสูญเสียและความประหยัดที่เป็นไปได้ หากปกติให้เป็น 0 หรือต่ำมาก
3. ประเมินหลักฐานที่ 2 (ความพร้อมและอาการมึนเมาของผู้ขับขี่) ตามเกณฑ์คงที่:
   - เทียบเสียงพูดกับประโยคยืนยันตัวตน ("${verificationPhrase}"): ดูความชัดของพยางค์ จังหวะการพูด ลิ้นพัน/เสียงยาน การลากเสียง หรือพูดตก/สลับคำ
   - ดูภาพใบหน้าและท่าทาง: ตาปรือ ตาแดง ลืมตาไม่ขึ้น ศีรษะโงนเงน ยิ้ม/หัวเราะไม่สอดคล้อง หรือไม่สามารถมองกล้องได้นิ่ง
   - เกณฑ์ให้คะแนน speech_clarity_score (0-100):
     * 78-100: พูดชัดครบทุกคำ จังหวะปกติ -> intoxication_risk="LOW", driver_status="PASS"
     * 60-77: พูดไม่ชัดบางคำ เสียงเริ่มยาน หรือตกคำสำคัญ -> intoxication_risk="MEDIUM", driver_status="REVIEW_REQUIRED"
     * 0-59: ลิ้นพันชัด เสียงยานมาก พูดไม่เป็นประโยค หรือมีอาการเมา/โงนเงนชัดเจน -> intoxication_risk="HIGH", driver_status="FAIL"
   - หากมีสัญญาณเสี่ยงมึนเมาหรือแสดงอาการเมาแม้แต่ข้อเดียวชัดเจน ให้จัดเป็น MEDIUM หรือ HIGH ทันที (ห้ามประเมินเป็น LOW)
4. สรุป fuel_claim_approval เป็น APPROVED, APPROVED_WITH_MAINTENANCE_ALERT, HOLD_FOR_SAFETY_REVIEW หรือ REJECTED (หาก driver_status เป็น FAIL หรือ smoke_opacity_percent >= 30 ต้องเป็น HOLD_FOR_SAFETY_REVIEW หรือ REJECTED)
5. เขียนคำอธิบายใน suspected_issue, recommended_action และ notes เป็นภาษาไทยที่กระชับ ชัดเจน เชิงวิศวกรรมและความปลอดภัย`;

  let rawText = '';

  if (shouldUseProxy) {
    const requestBody = JSON.stringify({ model, systemPrompt, mediaParts });
    const requestBytes = new TextEncoder().encode(requestBody).length;
    if (requestBytes > SERVERLESS_PROXY_JSON_HARD_LIMIT_BYTES) {
      const sizeMb = (requestBytes / (1024 * 1024)).toFixed(2);
      throw new Error(
        `ข้อมูลสื่อหลังเตรียมส่งมีขนาด ${sizeMb} MB เกินขีดจำกัดของ Backend Server (4.5 MB) กรุณาลองถ่ายคลิปใหม่ 6 วินาทีจากกล้องในเว็บ หรือใส่ Gemini API Key ส่วนตัวในเมนูตั้งค่าเพื่ออัปโหลดไฟล์ใหญ่ตรงผ่าน Files API`,
      );
    }

    onProgress?.(
      needsProxyCompaction
        ? `กำลังส่งเฟรมภาพ+เสียงที่บีบอัดแล้ว (${(requestBytes / (1024 * 1024)).toFixed(2)} MB) วิเคราะห์ผ่าน ${model}...`
        : `กำลังวิเคราะห์ผ่าน Backend Proxy (${model})...`,
    );
    const proxyRes = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody,
    });
    const rawBody = await proxyRes.text();
    let payload: { rawText?: string; error?: string } = {};
    try {
      payload = rawBody ? (JSON.parse(rawBody) as { rawText?: string; error?: string }) : {};
    } catch {
      if (proxyRes.status === 413 || /Request Entity Too Large/i.test(rawBody)) {
        throw new Error(
          'ไฟล์สื่อมีขนาดใหญ่เกินขีดจำกัดของเซิร์ฟเวอร์ Vercel (4.5 MB) กรุณาลองถ่ายคลิปใหม่ 6 วินาที หรือกรอก Gemini API Key ส่วนตัวในเมนูตั้งค่าเพื่อใช้ Files API',
        );
      }
      if (proxyRes.status === 504 || /FUNCTION_INVOCATION_TIMEOUT|timed out/i.test(rawBody)) {
        throw new Error(
          'เซิร์ฟเวอร์ใช้เวลาวิเคราะห์นานเกินกำหนด (Timeout) กรุณากดลองใหม่อีกครั้ง หรือใช้คลิปที่สั้นลง',
        );
      }
      throw new Error(
        `เซิร์ฟเวอร์ตอบกลับผิดปกติ (HTTP ${proxyRes.status}): ${rawBody.slice(0, 140)}`,
      );
    }

    if (!proxyRes.ok) {
      throw new Error(
        payload.error || `เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Backend Gemini API (HTTP ${proxyRes.status})`,
      );
    }
    rawText = payload.rawText ?? '';
  } else if (ai) {
    onProgress?.(`กำลังวิเคราะห์ Multimodal Video ผ่าน ${model}...`);
    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [{ text: systemPrompt }, ...mediaParts],
        },
      ],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            claim_id: { type: Type.STRING },
            timestamp: { type: Type.STRING },
            vehicle_id: { type: Type.STRING },
            driver_id: { type: Type.STRING },
            vehicle_analysis: {
              type: Type.OBJECT,
              properties: {
                smoke_opacity_percent: { type: Type.NUMBER },
                engine_status: { type: Type.STRING, enum: ['NORMAL', 'WARNING', 'CRITICAL'] },
                suspected_issue: { type: Type.STRING },
                estimated_fuel_waste_thb_per_month: { type: Type.NUMBER },
                potential_co2_reduction_kg_per_month: { type: Type.NUMBER },
                recommended_action: { type: Type.STRING },
              },
              required: [
                'smoke_opacity_percent',
                'engine_status',
                'suspected_issue',
                'estimated_fuel_waste_thb_per_month',
                'potential_co2_reduction_kg_per_month',
                'recommended_action',
              ],
            },
            driver_sobriety_analysis: {
              type: Type.OBJECT,
              properties: {
                speech_clarity_score: { type: Type.NUMBER },
                intoxication_risk: { type: Type.STRING, enum: ['LOW', 'MEDIUM', 'HIGH'] },
                fatigue_indicator: { type: Type.STRING, enum: ['NORMAL', 'MODERATE', 'HIGH'] },
                driver_status: { type: Type.STRING, enum: ['PASS', 'REVIEW_REQUIRED', 'FAIL'] },
                notes: { type: Type.STRING },
              },
              required: [
                'speech_clarity_score',
                'intoxication_risk',
                'fatigue_indicator',
                'driver_status',
                'notes',
              ],
            },
            fuel_claim_approval: {
              type: Type.STRING,
              enum: [
                'APPROVED',
                'APPROVED_WITH_MAINTENANCE_ALERT',
                'HOLD_FOR_SAFETY_REVIEW',
                'REJECTED',
              ],
            },
          },
          required: [
            'claim_id',
            'timestamp',
            'vehicle_id',
            'driver_id',
            'vehicle_analysis',
            'driver_sobriety_analysis',
            'fuel_claim_approval',
          ],
        },
      },
    });
    rawText = response.text ?? '';
  }

  if (!rawText) {
    throw new Error('Gemini API ไม่ส่งข้อมูลตอบกลับ');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    throw new Error('รูปแบบ JSON จาก Gemini API ไม่ถูกต้อง');
  }

  const va = (parsed.vehicle_analysis as Record<string, unknown>) || {};
  const dsa = (parsed.driver_sobriety_analysis as Record<string, unknown>) || {};

  const smokeOpacity = Math.round(clamp(Number(va.smoke_opacity_percent ?? 0), 0, 100));
  const engineStatus = normalizeEngineStatus(va.engine_status, smokeOpacity);
  const speechClarity = Math.round(clamp(Number(dsa.speech_clarity_score ?? 85), 0, 100));
  const intoxicationRisk = normalizeIntoxicationRisk(dsa.intoxication_risk, speechClarity);
  const fatigueIndicator = normalizeFatigueIndicator(dsa.fatigue_indicator);
  const driverStatus = normalizeDriverStatus(
    dsa.driver_status,
    intoxicationRisk,
    fatigueIndicator,
  );

  const estimatedFuelWasteThb = Math.max(
    0,
    Math.round(Number(va.estimated_fuel_waste_thb_per_month ?? 0)),
  );
  const deterministicCo2ReductionKg = calculateDeterministicCo2Kg(
    estimatedFuelWasteThb,
    fuelType,
  );

  const now = new Date();
  return {
    claim_id: generateClaimId(now),
    timestamp: now.toISOString(),
    vehicle_id: billInput.vehicle_id,
    driver_id: billInput.driver_id,
    vehicle_analysis: {
      smoke_opacity_percent: smokeOpacity,
      engine_status: engineStatus,
      suspected_issue: String(va.suspected_issue || 'ตรวจสอบผลการเผาไหม้เรียบร้อยแล้ว'),
      estimated_fuel_waste_thb_per_month: estimatedFuelWasteThb,
      potential_co2_reduction_kg_per_month: deterministicCo2ReductionKg,
      recommended_action: String(va.recommended_action || 'ติดตามการใช้งานตามรอบบำรุงรักษา'),
    },
    driver_sobriety_analysis: {
      speech_clarity_score: speechClarity,
      intoxication_risk: intoxicationRisk,
      fatigue_indicator: fatigueIndicator,
      driver_status: driverStatus,
      notes: String(dsa.notes || 'บันทึกการตรวจยืนยันตัวตนและสภาพความพร้อมแล้ว'),
    },
    fuel_claim_approval: normalizeApproval(
      parsed.fuel_claim_approval,
      engineStatus,
      driverStatus,
    ),
  };
}

export async function runMockSimulation(
  billInput: FuelBillInput,
  presetId?: string,
  onProgress?: (stage: string) => void,
): Promise<EcoFleetAnalysisResult> {
  onProgress?.('กำลังโหลดคลังตัวอย่างวิดีโอและข้อมูลบิล...');
  await new Promise((resolve) => setTimeout(resolve, 420));
  onProgress?.('กำลังจำลองการวิเคราะห์ควันดำ เสียงเครื่องยนต์ และสภาพคนขับ...');
  await new Promise((resolve) => setTimeout(resolve, 680));

  const matchedPreset =
    MOCK_SCENARIO_PRESETS.find((item) => item.id === presetId) ??
    MOCK_SCENARIO_PRESETS.find(
      (item) => item.billInput.vehicle_id === billInput.vehicle_id,
    ) ??
    MOCK_SCENARIO_PRESETS[0];

  const baseLiters = matchedPreset.billInput.fuel_liters || 120;
  const scaleFactor =
    billInput.fuel_liters > 0 ? clamp(billInput.fuel_liters / baseLiters, 0.5, 2.0) : 1;

  const now = new Date();
  const tpl = matchedPreset.simulatedTemplate;
  const scaledFuelWasteThb = Math.round(
    tpl.vehicle_analysis.estimated_fuel_waste_thb_per_month * scaleFactor,
  );

  const fuelType: FuelType = billInput.fuel_type ?? 'DIESEL';
  return {
    claim_id: generateClaimId(now),
    timestamp: now.toISOString(),
    vehicle_id: billInput.vehicle_id,
    driver_id: billInput.driver_id,
    vehicle_analysis: {
      ...tpl.vehicle_analysis,
      estimated_fuel_waste_thb_per_month: scaledFuelWasteThb,
      potential_co2_reduction_kg_per_month: calculateDeterministicCo2Kg(
        scaledFuelWasteThb,
        fuelType,
      ),
    },
    driver_sobriety_analysis: {
      ...tpl.driver_sobriety_analysis,
    },
    fuel_claim_approval: tpl.fuel_claim_approval,
  };
}
