import { useEffect, useState } from 'react';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { DriverUploadTab } from './components/DriverUploadTab';
import { FleetDashboardTab } from './components/FleetDashboardTab';
import { Header, type ActiveTab } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { clearAuthUser, loadAuthUser, saveAuthUser } from './services/authService';
import {
  closeMaintenanceInList,
  loadApiConfig,
  loadClaims,
  resetClaimsToMock,
  saveApiConfig,
  saveClaims,
  updateClaimApprovalInList,
} from './services/fleetStore';
import { checkBackendApiStatus, runMockSimulation } from './services/geminiService';
import {
  clearOfflineQueue,
  enqueueOfflineClaim,
  loadOfflineQueue,
} from './services/offlineQueueService';
import type {
  ApiConfig,
  AuthUser,
  FleetClaimRecord,
  FuelClaimApproval,
  MaintenanceRecord,
  PendingOfflineClaim,
} from './types/ecofleet';

export function App() {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => loadAuthUser());
  const [activeTab, setActiveTab] = useState<ActiveTab>('driver');
  const [claims, setClaims] = useState<FleetClaimRecord[]>(() => loadClaims());
  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => loadApiConfig());
  const [backendApiReady, setBackendApiReady] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('70-1234');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isBrowserOnline, setIsBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [forceOfflineDemo, setForceOfflineDemo] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<PendingOfflineClaim[]>(() => loadOfflineQueue());

  const isOffline = !isBrowserOnline || forceOfflineDemo;

  useEffect(() => {
    void checkBackendApiStatus().then(setBackendApiReady);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsBrowserOnline(true);
    const onOffline = () => setIsBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 3500);
  };

  const handleLoginSuccess = (user: AuthUser) => {
    saveAuthUser(user);
    setCurrentUser(user);
    setActiveTab(user.role === 'MANAGER' ? 'dashboard' : 'driver');
    if (user.assigned_vehicle_id) {
      setSelectedVehicleId(user.assigned_vehicle_id);
    }
    showToast(`เข้าสู่ระบบสำเร็จ: ${user.name}`);
  };

  const handleLogout = () => {
    clearAuthUser();
    setCurrentUser(null);
    setActiveTab('driver');
    setIsSettingsOpen(false);
  };

  const handleSaveApiConfig = (nextConfig: ApiConfig) => {
    setApiConfig(nextConfig);
    saveApiConfig(nextConfig);
    showToast('บันทึกการตั้งค่า Gemini API แล้ว');
  };

  const handleResetMockData = () => {
    const restored = resetClaimsToMock();
    setClaims(restored);
    setSelectedVehicleId('70-1234');
    showToast('รีเซ็ตข้อมูลรถตัวอย่าง 3 คันเรียบร้อยแล้ว');
  };

  const handleClaimRecorded = (newRecord: FleetClaimRecord) => {
    setClaims((prev) => {
      const next = [newRecord, ...prev];
      saveClaims(next);
      return next;
    });
    setSelectedVehicleId(newRecord.analysis.vehicle_id);
    showToast(`บันทึกผลตรวจ ${newRecord.analysis.claim_id} เข้าสู่ฐานข้อมูลกลางแล้ว`);
  };

  const handleEnqueueOffline = (item: PendingOfflineClaim) => {
    const next = enqueueOfflineClaim(item);
    setOfflineQueue(next);
    showToast(`บันทึกคิวออฟไลน์แล้ว (${next.length} รายการรอซิงก์)`);
  };

  const handleSyncOfflineQueue = async () => {
    if (offlineQueue.length === 0) return;
    const syncedRecords: FleetClaimRecord[] = [];
    for (const item of [...offlineQueue].reverse()) {
      const analysis = await runMockSimulation(item.billInput, item.presetId);
      const distanceKm = Math.max(0, item.billInput.odometer_km - item.billInput.previous_odometer_km);
      const eff =
        item.billInput.fuel_liters > 0
          ? Number((distanceKm / item.billInput.fuel_liters).toFixed(2))
          : 0;
      syncedRecords.push({
        analysis,
        vehicle_model: item.billInput.vehicle_model,
        driver_name: item.billInput.driver_name,
        previous_odometer_km: item.billInput.previous_odometer_km,
        odometer_km: item.billInput.odometer_km,
        fuel_liters: item.billInput.fuel_liters,
        fuel_cost_thb: item.billInput.fuel_cost_thb,
        fuel_efficiency_km_per_l: eff,
        analysis_source: 'MOCK_SIMULATION',
        exhaust_file_name: item.exhaust_file_name,
        driver_file_name: item.driver_file_name,
        receipt_file_name: item.receipt_file_name,
        manager_reviewed: false,
        bill_anomalies: item.bill_anomalies,
        pdpa_consented_at: item.pdpa_consented_at,
      });
    }

    setClaims((prev) => {
      const next = [...syncedRecords.reverse(), ...prev];
      saveClaims(next);
      return next;
    });
    clearOfflineQueue();
    setOfflineQueue([]);
    showToast(`ซิงก์ข้อมูลออฟไลน์เข้าสู่แดชบอร์ดสำเร็จ ${syncedRecords.length} รายการ`);
  };

  const handleUpdateClaimApproval = (claimId: string, approval: FuelClaimApproval) => {
    setClaims((prev) => {
      const next = updateClaimApprovalInList(prev, claimId, approval);
      saveClaims(next);
      return next;
    });
    showToast(`อัปเดตสถานะบิล ${claimId} เรียบร้อยแล้ว`);
  };

  const handleCloseMaintenance = (claimId: string, maintenance: MaintenanceRecord) => {
    setClaims((prev) => {
      const next = closeMaintenanceInList(prev, claimId, maintenance);
      saveClaims(next);
      return next;
    });
    showToast(`ปิดงานซ่อม ${claimId} และบันทึกผล Before/After แล้ว`);
  };

  if (!currentUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const effectiveTab: ActiveTab =
    currentUser.role === 'DRIVER' ? 'driver' : activeTab;

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-ink)]">
      <Header
        activeTab={effectiveTab}
        onTabChange={(tab) => {
          if (currentUser.role === 'DRIVER' && tab === 'dashboard') return;
          setActiveTab(tab);
        }}
        hasApiKey={apiConfig.apiKey.trim().length > 0}
        backendApiReady={backendApiReady}
        currentUser={currentUser}
        onLogout={handleLogout}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isOffline={isOffline}
        offlineQueueCount={offlineQueue.length}
        onToggleOfflineDemo={() => {
          setForceOfflineDemo((prev) => {
            const next = !prev;
            showToast(next ? 'สลับเข้าสู่โหมดออฟไลน์จำลอง' : 'กลับสู่ออนไลน์แล้ว');
            return next;
          });
        }}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {effectiveTab === 'driver' ? (
          <DriverUploadTab
            apiConfig={apiConfig}
            claims={claims}
            currentUser={currentUser}
            backendApiReady={backendApiReady}
            isOffline={isOffline}
            offlineQueue={offlineQueue}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onClaimRecorded={handleClaimRecorded}
            onEnqueueOffline={handleEnqueueOffline}
            onSyncOfflineQueue={handleSyncOfflineQueue}
            onGoToDashboard={(vehicleId) => {
              if (currentUser.role === 'MANAGER') {
                setSelectedVehicleId(vehicleId);
                setActiveTab('dashboard');
              }
            }}
          />
        ) : (
          <FleetDashboardTab
            claims={claims}
            selectedVehicleId={selectedVehicleId}
            onSelectVehicleId={setSelectedVehicleId}
            onUpdateClaimApproval={handleUpdateClaimApproval}
            onCloseMaintenance={handleCloseMaintenance}
          />
        )}
      </main>

      {currentUser.role === 'MANAGER' && (
        <ApiSettingsModal
          isOpen={isSettingsOpen}
          config={apiConfig}
          backendApiReady={backendApiReady}
          onSave={handleSaveApiConfig}
          onResetMockData={handleResetMockData}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-40 rounded-lg border border-[var(--color-border)] bg-[#111C18] px-4 py-2.5 text-sm font-medium text-white shadow-md"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default App;
