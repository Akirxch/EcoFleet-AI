# EcoFleet AI
**Zero-Hardware Fleet Emission, Combustion & Driver Safety Intelligence**

> โครงการเข้าร่วมการแข่งขัน **AI for Future Workforce Competition (True x Google)** — รอบคัดเลือก มหาวิทยาลัยศรีนครินทรวิโรฒ (มศว)  
> **Track 4:** Sustainability & Environment (ความยั่งยืนและสิ่งแวดล้อม)

---

## ภาพรวมโซลูชัน (Project Overview)
**EcoFleet AI** คือระบบตรวจสอบสุขภาพเครื่องยนต์ ลดการปล่อยก๊าซเรือนกระจก/ฝุ่น PM2.5 และคัดกรองความพร้อมของคนขับสำหรับฟลีทรถบรรทุกเชิงพาณิชย์แบบ **ไม่ต้องติดฮาร์ดแวร์เพิ่ม (Zero-Hardware Multimodal AI)** โดยผูกการใช้งานเข้ากับ **ขั้นตอนการเบิกบิลค่าน้ำมันบริษัท** เพื่อปิด "ช่องว่างตาบอด 180–365 วัน" ระหว่างรอบตรวจสภาพ ตรอ./ขนส่งฯ

1. **Driver Check-in & Fuel Claim:** คนขับส่งคลิปท่อไอเสียขณะเร่งเครื่องอิสระ (8 วิ อ้างอิงมาตรฐานกรมการขนส่งทางบกและ ตรอ. `≤ 30%`) + คลิปเสียง/วิดีโอยืนยันตัวตนเช็กอาการมึนเมา (5 วิ) + รูปใบเสร็จค่าน้ำมันและเลขไมล์
2. **Multi-Tier Gemini Multimodal Architecture:** เลือกใช้โมเดล Gemini ให้เหมาะกับแต่ละขั้น (`gemini-3.5-flash-lite` คัดกรองและ OCR → `gemini-4-hydrogen` วิเคราะห์วิดีโอ+เสียงข้ามมิติ → `gemini-4-neon` Batch สรุปรายงาน Scope 3 และจับทุจริตข้ามคัน)
3. **Central Fleet Command Dashboard & ESG Verification:** ติดตามสถานะรถทุกคันแบบเรียลไทม์ (เขียว/เหลือง/แดง), กดดูคลิปย้อนหลังเพื่อตรวจสอบทุจริตบิลน้ำมัน (Historical Audit Log) และออกใบรับรอง **Green & Safe Fleet Certificate** รองรับรายงาน **56-1 One Report (Scope 3)** และ **Digital Maintenance Logbook**

---

## ตัวเลขสำคัญของโครงการ (Verified Key Metrics)
* **ราคาแพ็กเกจ (B2B SaaS):** `299 บาท / คัน / เดือน` (CapEx `0 บาท` เทียบกับติดเซนเซอร์วัดน้ำมัน + กล้อง AI DMS ที่มีค่าติดตั้ง `20,000–32,000 บาท/คัน`)
* **ความคุ้มค่าฝั่งลูกค้า (Customer ROI):** ประหยัดค่าน้ำมันจากเครื่องยนต์เผาไหม้ไม่สมบูรณ์ `~5,940 บาท/คัน/เดือน` (**ROI ~20x**, คืนทุนค่าบริการใน `1.5 วัน`, ประหยัดดีเซลแค่ `9.1 ลิตร/เดือน` ก็คุ้มทุนแล้ว)
* **ต้นทุน Gemini Multimodal API (Smart Routing):** `~5.80 – 6.32 บาท/คัน/เดือน` (เติมน้ำมัน 10 ครั้ง/เดือน) → **Gross Margin ~92%**, จุดคุ้มทุนบริษัท `128–510 คัน` (`<0.05%` ของรถบรรทุกไทย)
* **ขนาดตลาดไทย:** TAM `3.15 ล้านคัน` (`~11,302 ล้านบาท/ปี`) | SAM `420,000 คัน` (`~1,507 ล้านบาท/ปี`) | SOM ปีที่ 1 `1,000 คัน` (`ARR 3.59 ล้านบาท/ปี`)
* **ผลกระทบด้านสิ่งแวดล้อม (ที่ 1,000 คัน):** ประหยัดดีเซล `2.16 ล้านลิตร/ปี`, ลดก๊าซเรือนกระจก `5,832 ตัน CO₂/ปี` (`5,848.85 tCO₂e` ตามค่า อบก./TGO `2.7078 kgCO₂e/ลิตร`) เทียบเท่าปลูกต้นไม้ใหญ่ `~614,000 ต้น`

---

## โครงสร้างเอกสารและไฟล์งานใน Repo (Repository Map)

```text
EcoFleet-AI/
├── README.md
└── docs/
    ├── business/
    │   ├── EcoFleet_AI_Business_and_Impact_Model.xlsx        # ตาราง Excel ผูกสูตร 6 ชีต (ROI, API Cost, Sensitivity, ESG, TAM/SAM/SOM)
    │   ├── EcoFleet_AI_Business_Standards_and_Impact_Guide.md # คู่มือสรุปตัวเลขขึ้นสไลด์, กฎหมายควันดำ ตรอ. 30%, ต้นทุน API และ Q&A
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
* **สำหรับคนทำ Prototype:** เปิดอ่าน [AI_Model_Selection_and_Guardrails.md](docs/business/AI_Model_Selection_and_Guardrails.md) — มี System Prompt และ JSON Schema ที่ปรับเกณฑ์ควันดำให้ตรงกฎหมาย ตรอ. **30%** (`0–20% เขียว`, `21–29% เหลือง`, `≥30% แดง`) พร้อมฝังหน้า [Green_Safe_Fleet_Certificate.html](docs/assets/Green_Safe_Fleet_Certificate.html) ในปุ่ม Export Certificate ได้ทันที
* **สำหรับคนทำสไลด์และซ้อมพูด:** เปิดอ่าน [Pitch_Deck_Blueprint_and_Script.md](docs/pitch/Pitch_Deck_Blueprint_and_Script.md) คู่กับตารางตัวเลขพร้อมแปะใน [EcoFleet_AI_Business_Standards_and_Impact_Guide.md](docs/business/EcoFleet_AI_Business_Standards_and_Impact_Guide.md) และเปิดไฟล์ `Green_Safe_Fleet_Certificate.html` ในเบราว์เซอร์เพื่อแคปภาพใบรับรองไปแปะสไลด์หน้า 7
* **สำหรับคนคุมตัวเลขและเก็บข้อมูล Validation:** แก้ไขตัวแปรในชีตที่ 1 ของ [EcoFleet_AI_Business_and_Impact_Model.xlsx](docs/business/EcoFleet_AI_Business_and_Impact_Model.xlsx) และบันทึกผลสัมภาษณ์จริงลงใน [Customer_Validation_Tracker.md](docs/business/Customer_Validation_Tracker.md)
