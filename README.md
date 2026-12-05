# EcoFleet AI
**Zero-Hardware Fleet Emission, Combustion & Driver Safety Intelligence**

> โครงการเข้าร่วมการแข่งขัน **AI for Future Workforce Competition (True x Google)** — รอบคัดเลือก มหาวิทยาลัยศรีนครินทรวิโรฒ (มศว)  
> **Track 4:** Sustainability & Environment (ความยั่งยืนและสิ่งแวดล้อม)

---

## ภาพรวมโซลูชัน (Project Overview)
**EcoFleet AI** คือระบบตรวจสอบสุขภาพเครื่องยนต์ ลดการปล่อยก๊าซเรือนกระจก/ฝุ่น PM2.5 และคัดกรองความพร้อมของคนขับสำหรับฟลีทรถบรรทุกเชิงพาณิชย์แบบ **ไม่ต้องติดฮาร์ดแวร์เพิ่ม (Zero-Hardware Multimodal AI)** โดยผูกการใช้งานเข้ากับ **ขั้นตอนการเบิกบิลค่าน้ำมันบริษัท**

1. **Driver Check-in & Fuel Claim:** คนขับส่งคลิปท่อไอเสียขณะเร่งเครื่องอิสระ (5–10 วิ อ้างอิงมาตรฐานกรมการขนส่งทางบกและ ตรอ.) + คลิปเสียง/วิดีโอยืนยันตัวตนเช็กอาการมึนเมา (5 วิ) + รูปใบเสร็จค่าน้ำมันและเลขไมล์
2. **Gemini Multimodal Analysis:** วิเคราะห์ภาพควันดำ + เสียงเครื่องยนต์ + เสียงพูดคนขับ + อัตรากินน้ำมัน พร้อมกันใน API Call เดียวและส่งออกเป็น Structured JSON
3. **Central Fleet Command Dashboard:** ติดตามสถานะรถทุกคันแบบเรียลไทม์ (เขียว/เหลือง/แดง), ดูคลิปย้อนหลังเพื่อตรวจสอบทุจริตบิลน้ำมัน (Historical Audit Log) และออกใบรับรอง **Green & Safe Fleet Certificate** รองรับมาตรฐาน **ESG / Scope 3 (56-1 One Report)**

---

## ตัวเลขสำคัญของโครงการ (Key Metrics)
* **ราคาแพ็กเกจ (B2B SaaS):** `299 บาท / คัน / เดือน` (CapEx `0 บาท` เทียบกับติดเซนเซอร์วัดน้ำมัน + กล้อง AI DMS ที่มีค่าติดตั้ง `20,000–32,000 บาท/คัน`)
* **ความคุ้มค่าฝั่งลูกค้า (Customer ROI):** ประหยัดค่าน้ำมันจากเครื่องยนต์เผาไหม้ไม่สมบูรณ์ `~5,940 บาท/คัน/เดือน` (**ROI ~20x**, คืนทุนค่าบริการใน `1.5 วัน`)
* **ต้นทุน Gemini Multimodal API:** `~0.63 บาท/ครั้ง` (`~6.32 บาท/คัน/เดือน` เมื่อเติมน้ำมัน 10 ครั้ง/เดือน) → **Gross Margin ~92%**
* **ผลกระทบด้านสิ่งแวดล้อม (เมื่อขยายผล 1,000 คัน):** ประหยัดดีเซล `2.16 ล้านลิตร/ปี`, ลดก๊าซเรือนกระจก `5,832 ตัน CO₂/ปี` (อ้างอิงค่า EF ของ อบก./TGO) เทียบเท่าปลูกต้นไม้ใหญ่ `~614,000 ต้น`

---

## สารบัญเอกสารใน Repo (Repository Contents)
* **`docs/business/`** — ข้อมูลสายธุรกิจ มาตรฐาน ตรอ./ขนส่งฯ และผลกระทบสิ่งแวดล้อม
  * [EcoFleet_AI_Business_Standards_and_Impact_Guide.md](docs/business/EcoFleet_AI_Business_Standards_and_Impact_Guide.md) — คู่มือสรุปตัวเลขพร้อมขึ้นสไลด์, เกณฑ์ควันดำ ตรอ. ล่าสุด (`≤ 30%`), ต้นทุน Gemini API, สคริปต์สัมภาษณ์ Customer Validation และโพยตอบคำถาม Q&A
  * [EcoFleet_AI_Business_and_Impact_Model.xlsx](docs/business/EcoFleet_AI_Business_and_Impact_Model.xlsx) — ไฟล์ตารางคำนวณ Excel ผูกสูตรอัตโนมัติ 5 ชีต (Assumptions, Customer ROI, Unit Economics, Sensitivity Analysis, ESG & ตรอ.)
