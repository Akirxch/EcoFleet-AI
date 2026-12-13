import { Cloud, CloudOff, LogOut, Settings, ShieldCheck } from 'lucide-react';
import type { AuthUser } from '../types/ecofleet';

export type ActiveTab = 'driver' | 'dashboard';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  hasApiKey: boolean;
  backendApiReady: boolean;
  currentUser: AuthUser;
  onLogout: () => void;
  onOpenSettings: () => void;
  isOffline: boolean;
  offlineQueueCount: number;
  onToggleOfflineDemo: () => void;
}

export function Header({
  activeTab,
  onTabChange,
  hasApiKey,
  backendApiReady,
  currentUser,
  onLogout,
  onOpenSettings,
  isOffline,
  offlineQueueCount,
  onToggleOfflineDemo,
}: HeaderProps) {
  const isManager = currentUser.role === 'MANAGER';

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#0F6E4F" />
            <path
              d="M8.5 20.5C8.5 14.5 13 10 21.5 9.5C21 17.5 17 21.5 11.5 21.5"
              stroke="#FFFFFF"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M8.5 22.5L15.5 15.5"
              stroke="#A7E3CC"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <span className="block text-xl leading-none font-bold tracking-tight text-[var(--color-ink)]">
              FleetPulso
            </span>
            <span className="mt-0.5 block text-[11px] text-[var(--color-muted)]">
              {currentUser.company_name}
            </span>
          </div>
        </div>

        <nav
          aria-label="มุมมองระบบ"
          className="order-3 flex w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] p-1 sm:order-2 sm:w-auto"
        >
          <button
            type="button"
            onClick={() => onTabChange('driver')}
            className={`flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors sm:flex-initial ${
              activeTab === 'driver'
                ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            1. คนขับส่งหลักฐานเบิกน้ำมัน
          </button>
          {isManager && (
            <button
              type="button"
              onClick={() => onTabChange('dashboard')}
              className={`flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors sm:flex-initial ${
                activeTab === 'dashboard'
                  ? 'bg-[var(--color-surface)] text-[var(--color-ink)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              2. แดชบอร์ดศูนย์กลางฟลีท
            </button>
          )}
        </nav>

        <div className="order-2 flex flex-wrap items-center gap-2 sm:order-3">
          <button
            type="button"
            onClick={onToggleOfflineDemo}
            title="สลับโหมดจำลองสถานะเน็ต (Offline Mode)"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              isOffline
                ? 'border-[#D97706]/50 bg-[#FEF3E2] text-[#A15C07]'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            {isOffline ? (
              <CloudOff className="h-3.5 w-3.5 text-[#D97706]" />
            ) : (
              <Cloud className="h-3.5 w-3.5 text-[#0F6E4F]" />
            )}
            <span>{isOffline ? 'ออฟไลน์' : 'ออนไลน์'}</span>
            {offlineQueueCount > 0 && (
              <span className="rounded-full bg-[#B42318] px-1.5 py-0.2 text-[10px] text-white tabular-nums">
                {offlineQueueCount}
              </span>
            )}
          </button>

          {isManager && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)]"
            >
              {backendApiReady ? (
                <ShieldCheck className="h-3.5 w-3.5 text-[#0F6E4F]" />
              ) : (
                <Settings className="h-3.5 w-3.5 text-[var(--color-muted)]" />
              )}
              <span>
                {backendApiReady
                  ? 'Backend API พร้อมใช้'
                  : hasApiKey
                    ? 'Local API พร้อมใช้'
                    : 'ตั้งค่า API'}
              </span>
            </button>
          )}

          <div className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs">
            <span className="font-semibold text-[var(--color-ink)]">{currentUser.name}</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                isManager ? 'bg-[#E6F4EE] text-[#0F6E4F]' : 'bg-[#E8F0FE] text-[#1E5AA8]'
              }`}
            >
              {isManager ? 'ผู้จัดการ' : 'คนขับ'}
            </span>
            <button
              type="button"
              onClick={onLogout}
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
              className="rounded p-1 text-[var(--color-muted)] transition-colors hover:bg-white hover:text-[#B42318]"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
