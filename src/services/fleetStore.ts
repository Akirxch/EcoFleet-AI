import { INITIAL_MOCK_CLAIMS } from '../data/mockFleetData';
import type {
  ApiConfig,
  FleetClaimRecord,
  FleetKpis,
  FuelClaimApproval,
  MaintenanceRecord,
  VehicleSummary,
} from '../types/ecofleet';

const CLAIMS_STORAGE_KEY = 'ecofleet_claims_v2';
const API_CONFIG_STORAGE_KEY = 'ecofleet_api_config_v1';

export function loadClaims(): FleetClaimRecord[] {
  try {
    const raw = localStorage.getItem(CLAIMS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(INITIAL_MOCK_CLAIMS));
      return INITIAL_MOCK_CLAIMS;
    }
    const parsed = JSON.parse(raw) as FleetClaimRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return INITIAL_MOCK_CLAIMS;
    }
    return parsed;
  } catch {
    return INITIAL_MOCK_CLAIMS;
  }
}

export function saveClaims(claims: FleetClaimRecord[]): void {
  try {
    localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(claims));
  } catch {
    // Ignore storage quota errors in prototype mode
  }
}

export function resetClaimsToMock(): FleetClaimRecord[] {
  saveClaims(INITIAL_MOCK_CLAIMS);
  return INITIAL_MOCK_CLAIMS;
}

const VALID_MODELS: ReadonlySet<string> = new Set([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
]);

export function loadApiConfig(): ApiConfig {
  const envKey =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_GEMINI_API_KEY
      ? String(import.meta.env.VITE_GEMINI_API_KEY)
      : '';

  try {
    const raw = localStorage.getItem(API_CONFIG_STORAGE_KEY);
    if (!raw) {
      return { apiKey: envKey, model: 'gemini-4-hydrogen' };
    }
    const parsed = JSON.parse(raw) as Partial<ApiConfig>;
    const model =
      typeof parsed.model === 'string' && VALID_MODELS.has(parsed.model)
        ? (parsed.model as ApiConfig['model'])
        : 'gemini-4-hydrogen';
    return {
      apiKey: typeof parsed.apiKey === 'string' && parsed.apiKey.length > 0 ? parsed.apiKey : envKey,
      model,
    };
  } catch {
    return { apiKey: envKey, model: 'gemini-4-hydrogen' };
  }
}

export function saveApiConfig(config: ApiConfig): void {
  try {
    localStorage.setItem(API_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function getVehicleSummaries(claims: FleetClaimRecord[]): VehicleSummary[] {
  const grouped = new Map<string, FleetClaimRecord[]>();

  for (const record of claims) {
    const id = record.analysis.vehicle_id;
    const list = grouped.get(id) ?? [];
    list.push(record);
    grouped.set(id, list);
  }

  const summaries: VehicleSummary[] = [];
  for (const [vehicleId, records] of grouped.entries()) {
    const sorted = [...records].sort(
      (a, b) =>
        new Date(b.analysis.timestamp).getTime() - new Date(a.analysis.timestamp).getTime(),
    );
    const latest = sorted[0];
    const totalEff = sorted.reduce((acc, item) => acc + item.fuel_efficiency_km_per_l, 0);

    summaries.push({
      vehicle_id: vehicleId,
      vehicle_model: latest.vehicle_model,
      driver_id: latest.analysis.driver_id,
      driver_name: latest.driver_name,
      latest_claim: latest,
      history: sorted,
      total_claims: sorted.length,
      avg_fuel_efficiency_km_per_l: Number((totalEff / sorted.length).toFixed(2)),
    });
  }

  return summaries.sort((a, b) => {
    const severityOrder = { CRITICAL: 0, WARNING: 1, NORMAL: 2 };
    const diff =
      severityOrder[a.latest_claim.analysis.vehicle_analysis.engine_status] -
      severityOrder[b.latest_claim.analysis.vehicle_analysis.engine_status];
    if (diff !== 0) return diff;
    return a.vehicle_id.localeCompare(b.vehicle_id);
  });
}

export function getFleetKpis(
  vehicles: VehicleSummary[],
  claims: FleetClaimRecord[],
): FleetKpis {
  let normalCount = 0;
  let warningCount = 0;
  let criticalCount = 0;
  let totalMonthlyWasteThb = 0;
  let totalMonthlyCo2Kg = 0;

  for (const v of vehicles) {
    const va = v.latest_claim.analysis.vehicle_analysis;
    const repair = v.latest_claim.maintenance_record;
    const isRepairedToNormal =
      repair?.status === 'COMPLETED' && repair.post_repair_smoke_percent <= 20;

    if (isRepairedToNormal || va.engine_status === 'NORMAL') {
      normalCount += 1;
    } else if (va.engine_status === 'WARNING') {
      warningCount += 1;
    } else {
      criticalCount += 1;
    }

    if (!isRepairedToNormal) {
      totalMonthlyWasteThb += va.estimated_fuel_waste_thb_per_month;
    }
    totalMonthlyCo2Kg += va.potential_co2_reduction_kg_per_month;
  }

  const attentionClaimsCount = claims.filter(
    (c) => c.analysis.fuel_claim_approval !== 'APPROVED',
  ).length;

  return {
    totalVehicles: vehicles.length,
    normalCount,
    warningCount,
    criticalCount,
    totalMonthlyWasteThb,
    totalMonthlyCo2Kg,
    attentionClaimsCount,
  };
}

export function updateClaimApprovalInList(
  claims: FleetClaimRecord[],
  claimId: string,
  approval: FuelClaimApproval,
): FleetClaimRecord[] {
  return claims.map((record) => {
    if (record.analysis.claim_id !== claimId) return record;
    return {
      ...record,
      manager_reviewed: true,
      analysis: {
        ...record.analysis,
        fuel_claim_approval: approval,
      },
    };
  });
}

export function closeMaintenanceInList(
  claims: FleetClaimRecord[],
  claimId: string,
  maintenance: MaintenanceRecord,
): FleetClaimRecord[] {
  return claims.map((record) => {
    if (record.analysis.claim_id !== claimId) return record;
    return {
      ...record,
      manager_reviewed: true,
      maintenance_record: maintenance,
      analysis: {
        ...record.analysis,
        fuel_claim_approval: 'APPROVED',
      },
    };
  });
}
