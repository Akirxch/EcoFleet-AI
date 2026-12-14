import { useState } from 'react';
import { Eye, EyeOff, RotateCcw, Server, ShieldCheck, X } from 'lucide-react';
import type { ApiConfig, GeminiModelOption } from '../types/ecofleet';

interface ApiSettingsModalProps {
  isOpen: boolean;
  config: ApiConfig;
  backendApiReady: boolean;
  onSave: (config: ApiConfig) => void;
  onResetMockData: () => void;
  onClose: () => void;
}

export function ApiSettingsModal({
  isOpen,
  config,
  backendApiReady,
  onSave,
  onResetMockData,
  onClose,
}: ApiSettingsModalProps) {
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [model, setModel] = useState<GeminiModelOption>(config.model);
  const [showKey, setShowKey] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({ apiKey: apiKey.trim(), model });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111C18]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-lg">
        <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
          <h2 id="api-settings-title" className="text-lg font-semibold text-[var(--color-ink)]">
            การเชื่อมต่อ Gemini API และข้อมูลทดสอบ
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-md p-1.5 text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div
            className={`rounded-lg border p-3.5 text-xs ${
              backendApiReady
                ? 'border-[#A6D8BF] bg-[#E6F4EE] text-[#0B4F38]'
                : 'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-muted)]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
              {backendApiReady ? (
                <ShieldCheck className="h-4 w-4 text-[#0F6E4F]" />
              ) : (
                <Server className="h-4 w-4 text-[var(--color-muted)]" />
              )}
              <span>
                Backend API Proxy (/api/analyze):{' '}
                {backendApiReady
                  ? 'เชื่อมต่อแล้ว (ซ่อน API Key ฝั่ง Server)'
                  : 'ยังไม่พบคีย์ฝั่ง Server (ใช้โหมดสำรองฝั่งเบราว์เซอร์ได้)'}
              </span>
            </div>
            <p className="mt-1 leading-relaxed">
              เมื่อ Deploy บน Vercel สามารถตั้งค่า Environment Variable ชื่อ{' '}
              <code className="rounded bg-white/80 px-1 py-0.5 font-mono">GEMINI_API_KEY</code>{' '}
              ไว้หลังบ้านเพื่อให้คนขับทุกคนใช้งานได้โดยไม่ต้องกรอกคีย์ในเบราว์เซอร์
            </p>
          </div>

          <div>
            <label
              htmlFor="gemini-api-key"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              Gemini API Key (คีย์สำรองสำหรับทดสอบบนเครื่อง / Local Dev Fallback)
            </label>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              ใช้เฉพาะกรณีรันทดสอบในเครื่องที่ยังไม่ได้ตั้งค่า Backend Proxy (
              <code className="rounded bg-[var(--color-surface-subtle)] px-1 py-0.5 font-mono text-xs text-[var(--color-ink)]">
                /api/analyze
              </code>
              )
            </p>
            <div className="relative mt-2">
              <input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIza..."
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] py-2 pr-11 pl-3 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                aria-label={showKey ? 'ซ่อน API Key' : 'แสดง API Key'}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-[var(--color-muted)] transition-colors hover:text-[var(--color-ink)]"
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="gemini-model"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              โมเดล Gemini สำหรับวิเคราะห์วิดีโอ
            </label>
            <select
              id="gemini-model"
              value={model}
              onChange={(e) => setModel(e.target.value as GeminiModelOption)}
              className="mt-2 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-accent)] focus:outline-none"
            >
              <option value="gemini-4-hydrogen">
                gemini-4-hydrogen (แนะนำ — Free Tier ใช้ได้ เร็ว ประหยัด เหมาะกับวิดีโอฟลีท)
              </option>
              <option value="gemini-4-carbon">
                gemini-4-carbon (วิเคราะห์เชิงลึกและความเสี่ยงซับซ้อน · ต้องเปิด Billing)
              </option>
              <option value="gemini-4-neon">
                gemini-4-neon (Frontier Reasoning / Fleet Audit · ต้องเปิด Billing)
              </option>
            </select>
          </div>

          <div className="border-t border-[var(--color-border)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  รีเซ็ตข้อมูลตัวอย่าง 3 คัน
                </p>
                <p className="text-sm text-[var(--color-muted)]">
                  คืนค่าประวัติย้อนหลังเริ่มต้นทั้ง 10 รายการในฐานข้อมูลกลาง
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onResetMockData();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-3 py-2 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[#DFE5E2]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>คืนค่าข้อมูลเริ่มต้น</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-sm font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[var(--color-accent-hover)]"
            >
              บันทึกการตั้งค่า
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
