import { Settings } from 'lucide-react';

export type ActiveTab = 'driver' | 'dashboard';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  hasApiKey: boolean;
  onOpenSettings: () => void;
}

export function Header({
  activeTab,
  onTabChange,
  hasApiKey,
  onOpenSettings,
}: HeaderProps) {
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
          <span className="text-xl font-bold tracking-tight text-[var(--color-ink)]">
            EcoFleet AI
          </span>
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
        </nav>

        <button
          type="button"
          onClick={onOpenSettings}
          className="order-2 inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)] sm:order-3"
        >
          <Settings className="h-4 w-4 text-[var(--color-muted)]" />
          <span>{hasApiKey ? 'Gemini API พร้อมใช้' : 'ตั้งค่า Gemini API'}</span>
        </button>
      </div>
    </header>
  );
}
