import { GoogleGenAI, Type } from '@google/genai';

interface AnalyzePayload {
  model?: string;
  systemPrompt?: string;
  mediaParts?: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  >;
}

interface MinimalRequest {
  method?: string;
  body?: AnalyzePayload | string;
}

interface MinimalResponse {
  status: (code: number) => MinimalResponse;
  json: (body: unknown) => void;
}

const VALID_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
]);

interface ServiceAccountCredentials {
  project_id?: string;
  client_email: string;
  private_key: string;
}

type BackendConfig =
  | {
      mode: 'vertex-ai';
      project: string;
      location: string;
      credentials: ServiceAccountCredentials;
    }
  | {
      mode: 'vertex-ai-invalid';
      error: string;
    }
  | {
      mode: 'ai-studio';
      apiKey: string;
    }
  | {
      mode: 'unconfigured';
    };

function resolveBackendConfig(): BackendConfig {
  const rawServiceAccount = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  const envProject = process.env.GOOGLE_CLOUD_PROJECT?.trim();
  const location = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'global';

  if (rawServiceAccount) {
    try {
      const jsonText = rawServiceAccount.startsWith('{')
        ? rawServiceAccount
        : Buffer.from(rawServiceAccount, 'base64').toString('utf8');
      const parsed = JSON.parse(jsonText) as Partial<ServiceAccountCredentials>;

      if (typeof parsed.client_email !== 'string' || typeof parsed.private_key !== 'string') {
        return {
          mode: 'vertex-ai-invalid',
          error: 'GOOGLE_SERVICE_ACCOUNT_JSON ไม่มี client_email หรือ private_key',
        };
      }

      const project = envProject || (typeof parsed.project_id === 'string' ? parsed.project_id.trim() : '');
      if (!project) {
        return {
          mode: 'vertex-ai-invalid',
          error: 'ไม่พบ GOOGLE_CLOUD_PROJECT และไม่พบ project_id ใน Service Account JSON',
        };
      }

      return {
        mode: 'vertex-ai',
        project,
        location,
        credentials: {
          project_id: project,
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, '\n'),
        },
      };
    } catch {
      return {
        mode: 'vertex-ai-invalid',
        error: 'ไม่สามารถอ่าน GOOGLE_SERVICE_ACCOUNT_JSON ได้ (ตรวจสอบรูปแบบ JSON หรือ Base64)',
      };
    }
  }

  const serverApiKey = process.env.GEMINI_API_KEY?.trim();
  if (serverApiKey) {
    return {
      mode: 'ai-studio',
      apiKey: serverApiKey,
    };
  }

  return { mode: 'unconfigured' };
}

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const backendConfig = resolveBackendConfig();
  if (backendConfig.mode === 'vertex-ai-invalid') {
    res.status(503).json({ error: backendConfig.error });
    return;
  }
  if (backendConfig.mode === 'unconfigured') {
    res.status(503).json({
      error: 'ยังไม่ได้ตั้งค่า Vertex AI (GOOGLE_SERVICE_ACCOUNT_JSON) หรือ GEMINI_API_KEY บน Server',
    });
    return;
  }

  const rawBody = req.body;
  let body: AnalyzePayload = {};
  if (typeof rawBody === 'string') {
    try {
      body = JSON.parse(rawBody) as AnalyzePayload;
    } catch {
      res.status(400).json({ error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' });
      return;
    }
  } else if (rawBody && typeof rawBody === 'object') {
    body = rawBody;
  }
  const systemPrompt = typeof body.systemPrompt === 'string' ? body.systemPrompt : '';
  const mediaParts = Array.isArray(body.mediaParts) ? body.mediaParts : [];
  const requestedModel = typeof body.model === 'string' && VALID_MODELS.has(body.model)
    ? body.model
    : 'gemini-4-hydrogen';

  if (!systemPrompt) {
    res.status(400).json({ error: 'คำขอไม่สมบูรณ์ (ไม่พบ systemPrompt)' });
    return;
  }

  try {
    const ai = backendConfig.mode === 'vertex-ai'
      ? new GoogleGenAI({
          vertexai: true,
          project: backendConfig.project,
          location: backendConfig.location,
          googleAuthOptions: {
            credentials: backendConfig.credentials,
          },
        })
      : new GoogleGenAI({ apiKey: backendConfig.apiKey });

    const response = await ai.models.generateContent({
      model: requestedModel,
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

    res.status(200).json({ rawText: response.text ?? '', mode: backendConfig.mode });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดฝั่ง Backend Gemini API';
    const location = backendConfig.mode === 'vertex-ai' ? backendConfig.location : undefined;
    console.error('[api/analyze]', {
      mode: backendConfig.mode,
      model: requestedModel,
      location,
      error: rawMessage.slice(0, 600),
    });

    if (/403|PERMISSION_DENIED|SERVICE_DISABLED|has not been used/i.test(rawMessage)) {
      res.status(403).json({
        error:
          backendConfig.mode === 'vertex-ai'
            ? `สิทธิ์ Vertex AI ไม่เพียงพอ หรือยังไม่ได้เปิด Vertex AI API บนโปรเจกต์ ${backendConfig.project} (ตรวจสอบ role Vertex AI User)`
            : `ไม่มีสิทธิ์เรียกใช้ Gemini API (${rawMessage.slice(0, 180)})`,
      });
      return;
    }
    if (/404|NOT_FOUND/i.test(rawMessage) && backendConfig.mode === 'vertex-ai') {
      res.status(404).json({
        error: `ไม่พบโมเดล ${requestedModel} บน Vertex AI ที่ location "${backendConfig.location}"`,
      });
      return;
    }
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
      res.status(429).json({
        error:
          backendConfig.mode === 'vertex-ai'
            ? `โควตาหรือการชำระเงิน Vertex AI สำหรับรุ่น ${requestedModel} ไม่เพียงพอ/ติดจำกัด (ตรวจสอบ Billing Account และ Quotas บน Google Cloud)`
            : `โควตา Gemini API สำหรับรุ่น ${requestedModel} เต็มหรือไม่รองรับ Free Tier แนะนำสลับเป็นรุ่น gemini-4-hydrogen ในเมนูตั้งค่า หรือเปิด Billing บน Google AI Studio`,
      });
      return;
    }
    if (/503|UNAVAILABLE|high demand/i.test(rawMessage)) {
      res.status(503).json({
        error: `โมเดล ${requestedModel} กำลังมีผู้ใช้งานหนาแน่นชั่วคราว (503) กรุณารอสักครู่แล้วกดวิเคราะห์ใหม่อีกครั้ง`,
      });
      return;
    }
    res.status(502).json({ error: rawMessage });
  }
}
