import { useState } from 'react';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { DriverUploadTab } from './components/DriverUploadTab';
import { FleetDashboardTab } from './components/FleetDashboardTab';
import { Header, type ActiveTab } from './components/Header';
import {
  loadApiConfig,
  loadClaims,
  resetClaimsToMock,
  saveApiConfig,
  saveClaims,
  updateClaimApprovalInList,
} from './services/fleetStore';
import type { ApiConfig, FleetClaimRecord, FuelClaimApproval } from './types/ecofleet';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('driver');
  const [claims, setClaims] = useState<FleetClaimRecord[]>(() => loadClaims());
  const [apiConfig, setApiConfig] = useState<ApiConfig>(() => loadApiConfig());
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('70-1234');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 3500);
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

  const handleUpdateClaimApproval = (claimId: string, approval: FuelClaimApproval) => {
    setClaims((prev) => {
      const next = updateClaimApprovalInList(prev, claimId, approval);
      saveClaims(next);
      return next;
    });
    showToast(`อัปเดตสถานะบิล ${claimId} เรียบร้อยแล้ว`);
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-ink)]">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        hasApiKey={apiConfig.apiKey.trim().length > 0}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === 'driver' ? (
          <DriverUploadTab
            apiConfig={apiConfig}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onClaimRecorded={handleClaimRecorded}
            onGoToDashboard={(vehicleId) => {
              setSelectedVehicleId(vehicleId);
              setActiveTab('dashboard');
            }}
          />
        ) : (
          <FleetDashboardTab
            claims={claims}
            selectedVehicleId={selectedVehicleId}
            onSelectVehicleId={setSelectedVehicleId}
            onUpdateClaimApproval={handleUpdateClaimApproval}
          />
        )}
      </main>

      <ApiSettingsModal
        isOpen={isSettingsOpen}
        config={apiConfig}
        onSave={handleSaveApiConfig}
        onResetMockData={handleResetMockData}
        onClose={() => setIsSettingsOpen(false)}
      />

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
