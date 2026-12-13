import type {
  FleetClaimRecord,
  FuelBillAnomaly,
  FuelBillInput,
  VehicleCategory,
} from '../types/ecofleet';

/**
 * Estimates reasonable fuel tank capacity (liters) from vehicle model and category.
 */
export function estimateTankCapacityLiters(
  vehicleModel: string,
  category?: VehicleCategory,
): number {
  if (category === 'PERSONAL_CAR') {
    return 75;
  }
  const normalized = vehicleModel.toLowerCase();
  if (normalized.includes('รถพ่วง') || normalized.includes('fn2527')) {
    return 400;
  }
  if (normalized.includes('10 ล้อ') || normalized.includes('500')) {
    return 300;
  }
  if (normalized.includes('6 ล้อ') || normalized.includes('frr')) {
    return 200;
  }
  return 300;
}

/**
 * Runs deterministic anti-fraud & anomaly checks on a fuel reimbursement bill.
 * Runs purely on odometer, liters, price, and historical vehicle efficiency without relying on AI.
 */
export function auditFuelBill(
  input: FuelBillInput,
  vehicleHistory: FleetClaimRecord[],
): FuelBillAnomaly[] {
  const anomalies: FuelBillAnomaly[] = [];
  const distanceKm = input.odometer_km - input.previous_odometer_km;
  const maxTankLiters = estimateTankCapacityLiters(input.vehicle_model, input.vehicle_category);

  // 1. Odometer rollback
  if (input.odometer_km < input.previous_odometer_km) {
    anomalies.push({
      code: 'ODOMETER_ROLLBACK',
      severity: 'HIGH',
      title: 'เลขไมล์ถอยหลังผิดปกติ',
      detail: `เลขไมล์ปัจจุบัน (${input.odometer_km.toLocaleString('th-TH')} กม.) น้อยกว่าครั้งก่อน (${input.previous_odometer_km.toLocaleString('th-TH')} กม.) เสี่ยงกรอกเลขไมล์ผิดหรือปลอมแปลงบิล`,
    });
  }

  // 2. Zero distance claim
  if (input.odometer_km === input.previous_odometer_km && input.fuel_liters > 5) {
    anomalies.push({
      code: 'ZERO_DISTANCE_CLAIM',
      severity: 'HIGH',
      title: 'เบิกน้ำมันโดยระยะทางเป็น 0 กม.',
      detail: `เลขไมล์ไม่ขยับจาก ${input.previous_odometer_km.toLocaleString('th-TH')} กม. แต่มีการเบิกน้ำมัน ${input.fuel_liters.toLocaleString('th-TH')} ลิตร`,
    });
  }

  // 3. Over tank capacity
  if (input.fuel_liters > maxTankLiters) {
    anomalies.push({
      code: 'OVER_TANK_CAPACITY',
      severity: 'HIGH',
      title: 'เติมเกินความจุถังมาตรฐาน',
      detail: `ยอดเติม ${input.fuel_liters.toLocaleString('th-TH')} ลิตร เกินความจุถังโดยประมาณของรถรุ่นนี้ (${maxTankLiters.toLocaleString('th-TH')} ลิตร) — อาจมีการเติมใส่แกลลอน`,
    });
  }

  // 4. Price per liter outlier
  if (input.fuel_liters > 0) {
    const pricePerLiter = input.fuel_cost_thb / input.fuel_liters;
    if (pricePerLiter < 24 || pricePerLiter > 48) {
      anomalies.push({
        code: 'PRICE_PER_LITER_OUTLIER',
        severity: 'MEDIUM',
        title: 'ราคาน้ำมันต่อลิตรผิดปกติ',
        detail: `คำนวณได้ ${pricePerLiter.toFixed(2)} บาท/ลิตร (ช่วงอ้างอิงปกติ 24–48 บาท/ลิตร) ควรตรวจสอบใบเสร็จฉบับจริง`,
      });
    }
  }

  // 5. Fuel efficiency drop vs vehicle baseline or plausible bounds
  if (distanceKm > 0 && input.fuel_liters > 0) {
    const currentEff = distanceKm / input.fuel_liters;
    const priorRecords = vehicleHistory.filter(
      (item) =>
        item.analysis.vehicle_id === input.vehicle_id && item.fuel_efficiency_km_per_l > 0,
    );

    if (priorRecords.length > 0) {
      const baselineEff =
        priorRecords.reduce((sum, r) => sum + r.fuel_efficiency_km_per_l, 0) / priorRecords.length;
      if (currentEff < baselineEff * 0.78) {
        const dropPct = Math.round(((baselineEff - currentEff) / baselineEff) * 100);
        anomalies.push({
          code: 'EFFICIENCY_DROP',
          severity: dropPct >= 30 ? 'HIGH' : 'MEDIUM',
          title: `อัตราสิ้นเปลืองตกฮวบ (-${dropPct}%)`,
          detail: `รอบนี้วิ่งได้ ${currentEff.toFixed(2)} กม./ลิตร เทียบค่าเฉลี่ยรถคันนี้ ${baselineEff.toFixed(2)} กม./ลิตร เสี่ยงน้ำมันรั่วไหลหรือเครื่องยนต์กินน้ำมันหนัก`,
        });
      }
    }

    if (currentEff < 2.2 || currentEff > 25) {
      const alreadyFlagged = anomalies.some((a) => a.code === 'EFFICIENCY_DROP');
      if (!alreadyFlagged) {
        anomalies.push({
          code: 'EFFICIENCY_DROP',
          severity: currentEff < 2.2 ? 'HIGH' : 'MEDIUM',
          title: 'อัตราสิ้นเปลืองอยู่นอกเกณฑ์ปกติ',
          detail: `คำนวณได้ ${currentEff.toFixed(2)} กม./ลิตร (เกณฑ์รถทั่วไป 2.2–25 กม./ลิตร) ควรตรวจซ้ำเลขไมล์และปริมาณลิตร`,
        });
      }
    }
  }

  return anomalies;
}
