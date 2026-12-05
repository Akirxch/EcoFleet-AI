# EcoFleet AI — สถาปัตยกรรมเลือกใช้โมเดล AI (Multi-Tier Gemini Routing) และขีดจำกัดพร้อม Guardrails
**เอกสารสนับสนุนเกณฑ์ตัดสินอันดับ 1:** การใช้ AI และความเหมาะสมของ Solution (AI Application & Integration — น้ำหนัก 25%)  
**เกณฑ์พิจารณาสำคัญจากกรรมการ:** *"พิจารณาความชาญฉลาดและความเหมาะสมในการนำ AI มาเป็นแกนหลัก (Core Engine) ในการแก้ปัญหา มีความเข้าใจในขีดความสามารถและข้อจำกัดของ AI ที่เลือกใช้"*

---

## 1. ทำไมต้องใช้ "Multi-Tier Gemini Model Routing" แทนการโยนทุกอย่างให้โมเดลเดียว?

งานในระบบ EcoFleet AI มีระดับความซับซ้อนและความถี่ไม่เท่ากัน การออกแบบให้ระบบ **เลือกใช้โมเดล Gemini แต่ละรุ่นให้เหมาะกับงานแต่ละขั้น (Right Model for the Right Task)** ช่วยให้ได้ทั้ง **ความเร็วสูง (Low Latency)**, **ความแม่นยำสูง (High Reasoning)** และ **คุมต้นทุน AI ให้อยู่ระดับหลักไม่กี่บาทต่อคันต่อเดือน** ดังนี้:

| ขั้นตอนการทำงาน (Pipeline Stage) | โมเดลที่เลือกใช้ (Official Model ID) | ราคาทางการ (USD / 1M Tokens) | หน้าที่รับผิดชอบหลัก | เหตุผลที่เลือกโมเดลนี้ | ต้นทุนโดยประมาณ |
| :--- | :--- | :---: | :--- | :--- | :---: |
| **Stage 1: Fast Gatekeeper & Receipt OCR** *(ทำงานทันทีตอนคนขับกดส่ง)* | **`gemini-3.5-flash-lite`** *(Thinking: `minimal`)* | Input `$0.30` / Output `$2.50` | อ่าน OCR ใบเสร็จน้ำมัน (ลิตร, ยอดเงิน, ปั๊ม, เวลา) + เลขไมล์ + ตรวจเบื้องต้นว่าคลิปสว่างพอ/เห็นป้ายทะเบียน/มีเสียงชัดเจนไหม | เร็วที่สุดในตระกูล Gemini และถูกกว่าโมเดลใหญ่ 5–10 เท่า ช่วยคัดกรองคลิปเบลอให้ถ่ายใหม่ก่อนส่งไปขั้นวิเคราะห์หลัก (ไม่เปลือง Token ฟรี) | **`~0.04 บาท / ครั้ง`** |
| **Stage 2: Core Multimodal Diagnostic Engine** *(วิเคราะห์คลิปจริงทุกบิล)* | **`gemini-3.8-flash`** *(หรือ `gemini-4-hydrogen`)* *(Media Res: `high`)* | Input `$1.50` / Output `$7.50` *(โปรฯ ปี 2026: `$0.75`/`$3.75`)* | วิเคราะห์ข้ามมิติพร้อมกัน: คลิปท่อไอเสีย 8 วิ (ความทึบแสงควัน + เสียงเครื่องดีเซล) + คลิปคนขับ 5 วิ (เสียงพูดไม่ชัด/อาการอ่อนล้า) + เทียบประวัติอัตรากินน้ำมัน | เป็น Native Multimodal รุ่นเรือธงสายเร็ว เข้าใจความสัมพันธ์ของ **ภาพควัน + เสียงเร่งรอบ + น้ำเสียงคนขับ** พร้อมกันใน Call เดียว และรองรับ Structured Output JSON แม่นยำ | **`~0.63 บาท / ครั้ง`** *(หรือ `~0.32 บ.` เรทโปรฯ)* |
| **Stage 3: Monthly ESG Audit & Fraud Investigation** *(รันเบื้องหลังเดือนละ 1 ครั้ง/ฟลีท)* | **`gemini-4-neon`** *(Batch API ลด 50%)* | Batch: Input `$1.50` / Output `$7.50` *(Unified 1M Context)* | ป้อนประวัติ Check-in ทั้งเดือนของรถทุกคันในฟลีท (20–100 คัน) เข้า Context เดียว เพื่อตรวจจับทุจริตบิลน้ำมันข้ามคัน วางแผนเข้าอู่รวม และสรุป Executive Narrative สำหรับรายงาน Scope 3 | ต้องใช้ Frontier Reasoning ขั้นสูงวิเคราะห์ความผิดปกติข้ามข้อมูลหลายร้อยบิล และไม่ต้องรอผลแบบเรียลไทม์ จึงใช้ **Batch API ลดต้นทุนได้ 50%** | **`~2.50 บาท / ฟลีท / เดือน`** *(ตกคันละ `~0.13 บ.`)* |

### สรุปต้นทุนรวมของสถาปัตยกรรม Multi-Tier Routing (ต่อรถ 1 คัน / เดือน, เติมน้ำมัน 10 ครั้ง)
* **Stage 1 (`gemini-3.5-flash-lite`):** `0.04 × 10` = `0.40 บาท/เดือน`
* **Stage 2 (`gemini-3.8-flash` / `gemini-4-hydrogen` Standard Rate):** `0.55–0.63 × 10` = `~5.50–6.32 บาท/เดือน` *(หากแยกงาน OCR ไปทำที่ Stage 1 แล้ว Input ของ Stage 2 จะลดจาก 7,205 เหลือ ~4,965 tokens ทำให้ค่า Stage 2 ลดเหลือเพียง **`~0.52 บาท/ครั้ง`**!)*
* **Stage 3 (`gemini-4-neon` Batch 1x/เดือน หาร 20 คัน):** `~0.13 บาท/คัน/เดือน`
* **รวมต้นทุน AI ทั้งระบบ 3 ชั้นแบบ Smart Routing:** **`~5.70 – 6.85 บาท / คัน / เดือน`** (ไม่ถึง **2.3%** ของค่าแพ็กเกจ 299 บาท!)

---

## 2. ความเข้าใจขีดความสามารถและข้อจำกัดของ AI + มาตรการป้องกัน (Limitations & Guardrails)

การยอมรับข้อจำกัดของ AI อย่างตรงไปตรงมาและมีระบบ **Engineering Guardrails** รองรับ จะช่วยให้ทีมได้คะแนนเต็มในเกณฑ์ **AI Application & Integration (25%)**:

| ข้อจำกัดของ AI ในการใช้งานจริง (Known AI Limitation) | ผลกระทบหากไม่มีการป้องกัน | มาตรการป้องกันเชิงวิศวกรรม (Engineering Guardrails) |
| :--- | :--- | :--- |
| **1. สภาพแสงและมุมกล้องมือถือมีผลต่อการประเมินควันดำ** *(เช่น ถ่ายย้อนแสง หรือถ่ายกลางคืนมืด)* | AI อาจประเมิน `% Opacity` คลาดเคลื่อนจากเครื่อง Opacimeter ของ ตรอ. | **Cross-Modal Triangulation:** ไม่ตัดสินจากสีควันอย่างเดียว แต่บังคับให้ AI ถ่วงน้ำหนัก 3 สัญญาณร่วมกันเสมอ คือ **(1) Contrast ของควันเทียบฉากหลัง**, **(2) เสียงเครื่องยนต์ขณะเร่งรอบ**, และ **(3) อัตราสิ้นเปลือง กม./ลิตร จริงจากบิลน้ำมัน** + Stage 1 ตรวจค่าแสงก่อน ถ้ามืดเกินไปสั่งให้เปิดแฟลช/ถ่ายใหม่ และย้ำจุดยืนว่าเป็น *Early Screening Tool* ไม่ใช่เครื่องออกใบ ตรอ. แทนรัฐ |
| **2. เสียงลมหรือเสียงรถคันอื่นในปั๊มน้ำมันรบกวนไมโครโฟน** | วิเคราะห์เสียงหัวฉีด/เสียงพูดคนขับไม่ชัด ทำให้เกิด False Positive | แยกจังหวะถ่ายชัดเจน: **(1) คลิปคนขับพูดรายงานตัว 5 วิ ให้ถ่ายภายในห้องโดยสารปิดกระจก** (ลดเสียงรบกวนได้ >70%) **(2) คลิปท่อไอเสียให้ถือกล้องห่างปลายท่อ ~1.5 เมตรด้านข้าง** พร้อมเช็กคุณภาพเสียงใน Stage 1 |
| **3. AI ไม่สามารถวัดระดับแอลกอฮอล์ในเลือด (BAC) แทนเครื่องเป่าได้** | เสี่ยงเกิดปัญหาด้านจริยธรรมแรงงานหากระบบสั่งพักงาน/หักเงินคนขับผิดพลาด | **Human-in-the-Loop & Non-Medical Disclaimer:** AI มีหน้าที่แจ้ง **ความเสี่ยงเบื้องต้น (`LOW` / `MEDIUM` / `HIGH`)** เท่านั้น เมื่อพบ `HIGH` ระบบจะส่งคลิปให้ **ผู้จัดการฟลีท (มนุษย์)** กดฟังย้อนหลังและโทรยืนยัน/ให้เป่าเครื่องวัดแอลกอฮอล์ซ้ำก่อนตัดสินใจระงับการออกรถ |
| **4. ความเสี่ยง AI คิดเลขคลาดเคลื่อน (LLM Math Hallucination)** | ตัวเลขค่าน้ำมันที่ประหยัดได้หรือปริมาณ `kgCO₂e` ในรายงาน ESG เพี้ยนจน Audit ไม่ผ่าน | **Hybrid Deterministic Architecture:** ใช้ Gemini เฉพาะงาน **Perception & Extraction** (อ่านเลขไมล์, ลิตร, ประเมินควัน/เสียง) แล้วส่งตัวเลขเข้า **สูตรคำนวณฝั่ง Backend Code** ที่ล็อกค่า TGO Emission Factor (`2.7078 kgCO₂e/ลิตร`) เพื่อรับประกันความถูกต้อง 100% ระดับตรวจสอบบัญชีได้ |
| **5. ความเสี่ยงคนขับพยายามหลอกระบบ (Spoofing / Fraud)** | เอาคลิปเก่าที่ควันไม่ดำ หรือไปถ่ายรถคันอื่นมาส่งเบิกเงิน | **Anti-Spoofing 3 ชั้น:** (1) เวอร์ชันใช้งานจริงล็อก Live Camera Capture เท่านั้น (ปิดอัปโหลดจาก Gallery) (2) บังคับแพนกล้องจากป้ายทะเบียนท้ายรถมาท่อไอเสียในช็อตเดียว (3) เช็กพิกัด GPS + Timestamp เทียบชื่อปั๊มบนใบเสร็จผ่าน **Google Maps Grounding** |

---

## 3. สเปกเกณฑ์ตัดสินและ JSON Schema ฉบับอัปเกรด (สำหรับเพื่อนคนทำ Prototype)

เพื่อให้ผลลัพธ์ใน Live Demo สอดคล้องกับ **กฎหมายควันดำ ตรอ. ล่าสุด (ไม่เกิน 30%)** และสูตรในไฟล์ Excel 100% แนะนำให้คนทำ Prototype ใช้ Logic แบ่งสี 3 ระดับและโครงสร้าง JSON ดังนี้:

### เกณฑ์ตัดสินสถานะ (Traffic Light Decision Matrix)
* 🟢 **`NORMAL` (เขียว):** `smoke_opacity_percent <= 20` **และ** `intoxication_risk == "LOW"` → `fuel_claim_approval: "APPROVED"`
* 🟡 **`WARNING` (เหลือง):** `21 <= smoke_opacity_percent <= 29` **และ** `intoxication_risk != "HIGH"` → `fuel_claim_approval: "APPROVED_WITH_MAINTENANCE_ALERT"` *(เริ่มเผาไหม้ไม่สมบูรณ์ กินน้ำมันเพิ่ม ~12% แจ้งเข้าอู่ภายใน 7 วันก่อนเกินกฎหมาย 30%)*
* 🔴 **`CRITICAL` (แดง):** `smoke_opacity_percent >= 30` **หรือ** `intoxication_risk == "HIGH"` → `fuel_claim_approval: "HOLD_FOR_MANAGER_REVIEW"` *(เกินเกณฑ์กฎหมาย ตรอ. 30% เสี่ยงโดนปรับ 5,000 บ. + พ่นห้ามใช้ หรือคนขับไม่พร้อมปฏิบัติงาน → แจ้งเตือนผู้จัดการทันที)*

### ตัวอย่าง Structured JSON Output (เคสสีเหลือง `WARNING` — ปรับค่าความทึบแสงจาก 38% เป็น 27% ให้ตรงกฎหมาย 30%)
```json
{
  "claim_id": "CLM-20261205-001",
  "timestamp": "2026-12-05T14:30:00+07:00",
  "vehicle_id": "70-1234",
  "driver_id": "DRV-104",
  "ai_routing_metadata": {
    "gatekeeper_model": "gemini-3.5-flash-lite",
    "diagnostic_model": "gemini-3.8-flash",
    "lighting_quality": "GOOD",
    "audio_clarity": "GOOD",
    "estimated_api_cost_thb": 0.63
  },
  "receipt_and_odometer": {
    "odometer_km": 184520,
    "distance_since_last_fill_km": 600,
    "diesel_liters": 168.0,
    "fuel_cost_thb": 5544.0,
    "actual_km_per_liter": 3.57,
    "baseline_km_per_liter": 4.00,
    "fuel_waste_percent": 12.0
  },
  "vehicle_analysis": {
    "smoke_opacity_percent": 27,
    "dlt_legal_limit_percent": 30,
    "engine_status": "WARNING",
    "acoustic_anomaly": "พบเสียงเครื่องยนต์อั้นช่วงเร่งรอบสูงสุด คาดว่าหัวฉีดเริ่มสกปรกหรือกรองอากาศอุดตัน",
    "estimated_fuel_waste_thb_per_month": 5940,
    "potential_co2_reduction_kg_per_month": 486,
    "potential_co2e_tgo_kg_per_month": 487.4,
    "recommended_action": "นำรถเข้าอู่เพื่อเปลี่ยนกรองอากาศหรือเช็กล้างหัวฉีดภายใน 7 วัน ก่อนค่าควันดำเกินเกณฑ์กฎหมาย 30%"
  },
  "driver_sobriety_analysis": {
    "speech_clarity_score": 92,
    "intoxication_risk": "LOW",
    "fatigue_indicator": "NORMAL",
    "driver_status": "PASS",
    "human_review_required": false,
    "notes": "ออกเสียงรหัสพนักงานและทะเบียนรถชัดเจน สบตาปกติ ไม่พบสัญญาณอาการมึนเมาหรืออ่อนล้ารุนแรง"
  },
  "fuel_claim_approval": "APPROVED_WITH_MAINTENANCE_ALERT"
}
```

### คำแนะนำ System Prompt สำหรับคนทำ Prototype (ก๊อปใส่ API ได้เลย)
```text
You are EcoFleet AI, an expert Thai diesel commercial fleet diagnostic and driver safety screening engine aligned with Thailand's Department of Land Transport (DLT / ตรอ.) snap-acceleration smoke opacity limit (30% maximum legal limit; 20% strict roadside benchmark).

Analyze the uploaded exhaust snap-acceleration video (visual smoke opacity + engine revving acoustics), driver verification video (speech clarity, slurred speech, severe fatigue cues), and fuel receipt/odometer data.

Rules:
1. Classify engine_status strictly using Thailand's DLT 30% threshold:
   - 0-20%: NORMAL (Green)
   - 21-29%: WARNING (Yellow - early incomplete combustion, recommend preventive maintenance within 7 days)
   - >=30%: CRITICAL (Red - exceeds Thailand 30% legal limit, risk of 5,000 THB fine and "ห้ามใช้" prohibition order)
2. Never make medical/BAC legal conclusions for driver sobriety; output risk tier (LOW / MEDIUM / HIGH) and set human_review_required=true if MEDIUM or HIGH.
3. Return ONLY valid JSON strictly matching the EcoFleet schema in Thai language for human-readable diagnostic notes.
```
