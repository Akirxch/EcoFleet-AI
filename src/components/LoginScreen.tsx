import { useState } from 'react';
import { Lock, ShieldCheck, Truck, UserCheck } from 'lucide-react';
import { authenticateUser, DEMO_USERS } from '../services/authService';
import type { AuthUser } from '../types/ecofleet';

interface LoginScreenProps {
  onLoginSuccess: (user: AuthUser) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const user = authenticateUser(username, password);
    if (!user) {
      setError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (ลองใช้บัญชีทดสอบด้านล่าง)');
      return;
    }
    setError(null);
    onLoginSuccess(user);
  };

  const handleQuickLogin = (demoUsername: string, demoPassword: string) => {
    const user = authenticateUser(demoUsername, demoPassword);
    if (user) {
      onLoginSuccess(user);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--color-bg)] px-4 py-10 text-[var(--color-ink)]">
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <svg
            width="36"
            height="36"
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
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              FleetPulso
            </h1>
            <p className="text-xs text-[var(--color-muted)]">
              Zero-Hardware Fleet Emission, Fuel Audit &amp; Driver Intelligence
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              ชื่อผู้ใช้ (Username)
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="เช่น manager หรือ drv104"
              className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              รหัสผ่าน (Password)
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="mt-1.5 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-[#F3C5C1] bg-[#FDECEB] px-3 py-2 text-xs font-medium text-[#B42318]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)]"
          >
            <Lock className="h-4 w-4" />
            <span>เข้าสู่ระบบ</span>
          </button>
        </form>

        <div className="mt-6 border-t border-[var(--color-border)] pt-5">
          <p className="text-xs font-semibold text-[var(--color-muted)]">
            เข้าสู่ระบบด่วนสำหรับเดโม (Role-Based Access)
          </p>
          <div className="mt-2.5 space-y-2">
            <button
              type="button"
              onClick={() => handleQuickLogin(DEMO_USERS[0].username, DEMO_USERS[0].password)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 px-3.5 py-2.5 text-left transition-colors hover:bg-[#E6F4EE]"
            >
              <div className="flex items-center gap-2.5">
                <UserCheck className="h-5 w-5 shrink-0 text-[var(--color-accent)]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    เข้าสู่ระบบเป็นผู้จัดการฟลีท
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    manager / fleet1234 · เห็นแดชบอร์ด, รายงาน PDF และอนุมัติบิล
                  </p>
                </div>
              </div>
              <span className="rounded bg-[#E6F4EE] px-2 py-0.5 text-xs font-semibold text-[#0F6E4F]">
                Manager
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleQuickLogin(DEMO_USERS[1].username, DEMO_USERS[1].password)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-subtle)]/70 px-3.5 py-2.5 text-left transition-colors hover:bg-[#E6F4EE]"
            >
              <div className="flex items-center gap-2.5">
                <Truck className="h-5 w-5 shrink-0 text-[#1E5AA8]" />
                <div>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    เข้าสู่ระบบเป็นคนขับ (สมชาย · 70-1234)
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    drv104 / 1234 · หน้าส่งหลักฐานเบิกน้ำมันและคิวออฟไลน์เท่านั้น
                  </p>
                </div>
              </div>
              <span className="rounded bg-[#E8F0FE] px-2 py-0.5 text-xs font-semibold text-[#1E5AA8]">
                Driver
              </span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-[var(--color-muted)]">
          <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" />
          <span>Zero-Hardware · เกณฑ์ควันดำใหม่ ตรอ. ≤ 20% · PDPA 90 วัน</span>
        </div>
      </div>
    </div>
  );
}
