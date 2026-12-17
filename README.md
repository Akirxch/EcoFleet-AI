# FleetPulso
**Zero-Hardware Fleet Emission, Combustion & Driver Safety Intelligence**

> โครงการเข้าร่วมการแข่งขัน **AI for Future Workforce Competition (True x Google)** — ตัวแทนมหาวิทยาลัยศรีนครินทรวิโรฒ (มศว) รอบระดับประเทศ (National Stage)  
> **Track 4:** Sustainability & Environment (ความยั่งยืนและสิ่งแวดล้อม)

---

## ภาพรวมโซลูชัน (Project Overview)
**FleetPulso** *(ชื่อเดิม EcoFleet AI)* คือระบบคัดกรองสุขภาพเครื่องยนต์ (Pre-Screening & Fuel-Audit Intelligence) ลดการปล่อยก๊าซเรือนกระจก/ฝุ่น PM2.5 และคัดกรองความพร้อมของคนขับสำหรับฟลีทรถบรรทุกเชิงพาณิชย์แบบ **ไม่ต้องติดฮาร์ดแวร์เพิ่ม (Zero-Hardware Multimodal AI)** โดยผูกการใช้งานเข้ากับ **ขั้นตอนการเบิกบิลค่าน้ำมันบริษัท** เพื่อปิด "ช่องว่างตาบอด 180–365 วัน" ระหว่างรอบตรวจสภาพ ตรอ./ขนส่งฯ

1. **Driver Check-in & Fuel Claim:** ระบบ Login แยกสิทธิ์ (คนขับ/ผู้จัดการ) + คลิปท่อไอเสียขณะเร่งเครื่อง (6 วิ อ้างอิงเกณฑ์ควันดำใหม่ ตรอ. **`≤ 20%`** บังคับใช้ 1 พ.ย. 2568 และเพดานวิกฤต **`30%`**) + คลิปพูดยืนยันตัวตน (6 วิ) + รูปบิล/เลขไมล์ พร้อม **Rule-Based Fuel Audit**, **ไกด์มุมกล้อง/แสงเรียลไทม์**, **โหมด Offline Queue** และ **PDPA 90 วัน**
2. **Backend Proxy & Multi-Tier Gemini Multimodal Architecture:** เก็บ API Key ฝั่ง Server (`/api/analyze`) และเลือกใช้โมเดล Gemini ให้เหมาะกับแต่ละขั้น (`gemini-3.5-flash-lite` คัดกรองและ OCR → `gemini-4-hydrogen` วิเคราะห์วิดีโอ+เสียงข้ามมิติ → `gemini-4-neon` Batch สรุปรายงาน Scope 3 และจับทุจริตข้ามคัน)
3. **Central Fleet Command Dashboard & ESG Verification:** กราฟควันดำ (เส้นเกณฑ์ใหม่ 20% + วิกฤต 30%) คู่เส้น กม./ลิตร, วงจรปิดงานซ่อม **Before/After** คำนวณระยะคืนทุนจริง, ออก **รายงานผู้บริหาร & ESG Scope 3 (PDF)** และใบรับรอง **Green & Safe Fleet Certificate (A4)**

---

## ตัวเลขสำคัญของโครงการ (Verified Key Metrics — ฐานดีเซล 49,500 บ./คัน/ด.)
* **ราคาแพ็กเกจ (B2B SaaS):** `299 บาท / คัน / เดือน` (CapEx `0 บาท` เทียบกับติดเซนเซอร์วัดน้ำมัน + กล้อง AI DMS ที่มีค่าติดตั้ง `20,000–32,000 บาท/คัน`)
* **ความคุ้มค่าฝั่งลูกค้า (3-Scenario ROI · ฟลีท 10 คัน · ฐานดีเซล 1,500 ลิตร × 33 บ. = 49,500 บ./คัน/ด.):**
  * **Conservative (3%):** ประหยัด `14,850 บ./ด.` (**ROI `5.0x`**)
  * **Base Case (6%):** ประหยัด `29,700 บ./ด.` (**ROI `9.9x`**)
  * **Aggressive รถเริ่มโทรม (12%):** ประหยัด `59,400 บ./ด.` (**ROI `19.9x`**, คืนทุนใน `1.5 วัน`)
  * **จุดคุ้มทุนลูกค้า:** ประหยัดดีเซลเพียง `9.1 ลิตร/คัน/เดือน` (`0.6%`) ก็คุ้มค่าบริการ `299 บ.` คืนทันที
* **ต้นทุน Gemini Multimodal API (Smart Routing):** `~5.80 – 6.32 บาท/คัน/เดือน` (เติมน้ำมัน 10 ครั้ง/เดือน) → **Gross Margin ~92%**, จุดคุ้มทุนบริษัท `128–510 คัน` (`<0.05%` ของรถบรรทุกไทย)
* **ขนาดตลาดไทย:** TAM `3.15 ล้านคัน` (`~11,302 ล้านบาท/ปี`) | SAM `420,000 คัน` (`~1,507 ล้านบาท/ปี`) | SOM ปีที่ 1 `1,000 คัน` (`ARR 3.59 ล้านบาท/ปี`)
* **ผลกระทบด้านสิ่งแวดล้อม (ที่ 1,000 คัน · TGO 2.70 kg CO₂/L · 2.7078 kgCO₂e/L):**
  * **กรณีกลาง (6%):** ประหยัดดีเซล `1.08 ล้านลิตร/ปี`, ลด `2,916 ตัน CO₂/ปี` (`2,924 tCO₂e/ปี`)
  * **กรณีรถโทรม (12%):** ประหยัดดีเซล `2.16 ล้านลิตร/ปี`, ลด `5,832 ตัน CO₂/ปี` (`5,848.85 tCO₂e/ปี`) เทียบเท่าปลูกต้นไม้ใหญ่ `~614,000 ต้น`

---

## โครงสร้างเอกสารและไฟล์งานใน Repo (Repository Map)

```text
EcoFleet-AI/
├── README.md
└── docs/
    ├── business/
    │   ├── EcoFleet_AI_Business_and_Impact_Model.xlsx        # ตาราง Excel ผูกสูตร 6 ชีต (ROI, API Cost, Sensitivity, ESG, TAM/SAM/SOM)
    │   ├── EcoFleet_AI_Business_Standards_and_Impact_Guide.md # คู่มือสรุปตัวเลขขึ้นสไลด์, กฎหมายควันดำใหม่ ตรอ. ≤ 20%, ต้นทุน API และ Q&A
    │   ├── Competitor_and_GTM_Strategy.md                     # ตารางเปรียบเทียบคู่แข่ง, ขนาดตลาด, แผน GTM เชื่อม True x Google และ Risk Matrix
    │   ├── AI_Model_Selection_and_Guardrails.md               # สถาปัตยกรรมเลือกโมเดล Gemini 3 ชั้น, ข้อจำกัด AI, Guardrails และ JSON Schema
    │   └── Customer_Validation_Tracker.md                     # แบบสอบถาม Google Form และตารางบันทึกผลสัมภาษณ์คนหน้างานจริง
    ├── assets/
    │   ├── Green_Safe_Fleet_Certificate.html                  # Mockup ใบรับรอง Green & Safe Fleet (เปิดในเบราว์เซอร์ ปรับตัวเลข และพิมพ์ PDF A4 ได้)
    │   └── ecofleet_esg_seal.jpg                              # ตราสัญลักษณ์ Official Green & Safe Fleet Verified ESG 2026
    └── pitch/
        └── Pitch_Deck_Blueprint_and_Script.md                 # โครงสร้างสไลด์ 9 หน้า, บทพูด 5 นาทีเป๊ะแบ่งบท 3 คน และโพย Q&A 12 ข้อ
```

---

## คู่มือเริ่มใช้งานด่วนสำหรับสมาชิกทีม (Teammate Quick-Start)
* **สำหรับคนทำ Prototype:** เปิดอ่าน [AI_Model_Selection_and_Guardrails.md](docs/business/AI_Model_Selection_and_Guardrails.md) — มี System Prompt และ JSON Schema ที่ปรับเกณฑ์ควันดำให้ตรงกฎหมายใหม่ ตรอ. **`≤ 20%`** (`0–20% เขียว`, `21–29% เหลือง เกินเกณฑ์ใหม่`, `≥30% แดง วิกฤต`) พร้อมฝังหน้า [Green_Safe_Fleet_Certificate.html](public/certificate/Green_Safe_Fleet_Certificate.html) ในปุ่ม Export Certificate ได้ทันที
* **สำหรับคนทำสไลด์และซ้อมพูด:** เปิดอ่าน [National_Stage_Pitch_Playbook_and_QA.md](docs/pitch/National_Stage_Pitch_Playbook_and_QA.md) และ [Canva_DAHcxTmIL4Q_Copy_Updates.md](docs/pitch/Canva_DAHcxTmIL4Q_Copy_Updates.md) คู่กับ [EcoFleet_AI_Business_Standards_and_Impact_Guide.md](docs/business/EcoFleet_AI_Business_Standards_and_Impact_Guide.md) และเปิดไฟล์ `public/certificate/Green_Safe_Fleet_Certificate.html` ในเบราว์เซอร์เพื่อพิมพ์เป็น PDF A4
* **สำหรับคนคุมตัวเลขและเก็บข้อมูล Validation:** แก้ไขตัวแปรในชีตที่ 1 ของ [EcoFleet_AI_Business_and_Impact_Model.xlsx](docs/business/EcoFleet_AI_Business_and_Impact_Model.xlsx) และบันทึกผลสัมภาษณ์จริงลงใน [Customer_Validation_Tracker.md](docs/business/Customer_Validation_Tracker.md)
