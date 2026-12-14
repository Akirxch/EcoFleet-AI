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

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const serverApiKey = process.env.GEMINI_API_KEY?.trim();
  if (!serverApiKey) {
    res.status(503).json({
      error: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY บน Server (Vercel Environment Variables)',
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
    const ai = new GoogleGenAI({ apiKey: serverApiKey });
    const response = await ai.models.generateContent({
      model: requestedModel,
      contents: [
        {
          role: 'user',
          parts: [{ text: systemPrompt }, ...mediaParts],
        },
      ],
      config: {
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
                engine_status: { type: Type.STRING },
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
                intoxication_risk: { type: Type.STRING },
                fatigue_indicator: { type: Type.STRING },
                driver_status: { type: Type.STRING },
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
            fuel_claim_approval: { type: Type.STRING },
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

    res.status(200).json({ rawText: response.text ?? '' });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดฝั่ง Backend Gemini API';
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
      res.status(429).json({
        error: `โควตา Gemini API สำหรับรุ่น ${requestedModel} เต็มหรือไม่รองรับ Free Tier แนะนำสลับเป็นรุ่น gemini-4-hydrogen ในเมนูตั้งค่า หรือเปิด Billing บน Google AI Studio`,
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
