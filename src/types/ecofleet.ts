export type EngineStatus = 'NORMAL' | 'WARNING' | 'CRITICAL';

export type IntoxicationRisk = 'LOW' | 'MEDIUM' | 'HIGH';

export type FatigueIndicator = 'NORMAL' | 'MODERATE' | 'HIGH';

export type DriverStatus = 'PASS' | 'REVIEW_REQUIRED' | 'FAIL';

export type FuelClaimApproval =
  | 'APPROVED'
  | 'APPROVED_WITH_MAINTENANCE_ALERT'
  | 'HOLD_FOR_SAFETY_REVIEW'
  | 'REJECTED';

export interface VehicleAnalysis {
  smoke_opacity_percent: number;
  engine_status: EngineStatus;
  suspected_issue: string;
  estimated_fuel_waste_thb_per_month: number;
  potential_co2_reduction_kg_per_month: number;
  recommended_action: string;
}

export interface DriverSobrietyAnalysis {
  speech_clarity_score: number;
  intoxication_risk: IntoxicationRisk;
  fatigue_indicator: FatigueIndicator;
  driver_status: DriverStatus;
  notes: string;
}

export interface EcoFleetAnalysisResult {
  claim_id: string;
  timestamp: string;
  vehicle_id: string;
  driver_id: string;
  vehicle_analysis: VehicleAnalysis;
  driver_sobriety_analysis: DriverSobrietyAnalysis;
  fuel_claim_approval: FuelClaimApproval;
}

export type AnalysisSource = 'GEMINI_API' | 'MOCK_SIMULATION';

export type FuelAnomalySeverity = 'HIGH' | 'MEDIUM';

export type FuelAnomalyCode =
  | 'ODOMETER_ROLLBACK'
  | 'ZERO_DISTANCE_CLAIM'
  | 'OVER_TANK_CAPACITY'
  | 'EFFICIENCY_DROP'
  | 'PRICE_PER_LITER_OUTLIER';

export interface FuelBillAnomaly {
  code: FuelAnomalyCode;
  severity: FuelAnomalySeverity;
  title: string;
  detail: string;
}

export interface MaintenanceRecord {
  status: 'OPEN' | 'COMPLETED';
  workshop_name: string;
  repair_note: string;
  repair_cost_thb: number;
  post_repair_smoke_percent: number;
  completed_at: string;
}

export type VehicleCategory = 'COMMERCIAL_FLEET' | 'PERSONAL_CAR';

export type FuelType = 'DIESEL' | 'GASOLINE';

export interface FuelBillInput {
  vehicle_id: string;
  vehicle_model: string;
  driver_id: string;
  driver_name: string;
  previous_odometer_km: number;
  odometer_km: number;
  fuel_liters: number;
  fuel_cost_thb: number;
  vehicle_category?: VehicleCategory;
  fuel_type?: FuelType;
}

export interface FleetClaimRecord {
  analysis: EcoFleetAnalysisResult;
  vehicle_model: string;
  driver_name: string;
  odometer_km: number;
  previous_odometer_km: number;
  fuel_liters: number;
  fuel_cost_thb: number;
  fuel_efficiency_km_per_l: number;
  analysis_source: AnalysisSource;
  exhaust_file_name?: string;
  driver_file_name?: string;
  receipt_file_name?: string;
  manager_reviewed?: boolean;
  bill_anomalies?: FuelBillAnomaly[];
  maintenance_record?: MaintenanceRecord;
  pdpa_consented_at?: string;
}

export interface MockScenarioPreset {
  id: string;
  label: string;
  summary: string;
  billInput: FuelBillInput;
  exhaustSampleLabel: string;
  driverSampleLabel: string;
  simulatedTemplate: Omit<EcoFleetAnalysisResult, 'claim_id' | 'timestamp'>;
}

export interface VehicleSummary {
  vehicle_id: string;
  vehicle_model: string;
  driver_id: string;
  driver_name: string;
  latest_claim: FleetClaimRecord;
  history: FleetClaimRecord[];
  total_claims: number;
  avg_fuel_efficiency_km_per_l: number;
}

export interface FleetKpis {
  totalVehicles: number;
  normalCount: number;
  warningCount: number;
  criticalCount: number;
  totalMonthlyWasteThb: number;
  totalMonthlyCo2Kg: number;
  attentionClaimsCount: number;
}

export type GeminiModelOption = 'gemini-4-hydrogen' | 'gemini-4-carbon' | 'gemini-4-neon';

export interface ApiConfig {
  apiKey: string;
  model: GeminiModelOption;
}

export type UserRole = 'DRIVER' | 'MANAGER';

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  username: string;
  assigned_vehicle_id?: string;
  company_name: string;
}

export interface PendingOfflineClaim {
  id: string;
  queued_at: string;
  billInput: FuelBillInput;
  presetId: string;
  exhaust_file_name?: string;
  driver_file_name?: string;
  receipt_file_name?: string;
  bill_anomalies?: FuelBillAnomaly[];
  pdpa_consented_at?: string;
}
