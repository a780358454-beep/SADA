import { useState } from 'react';
import { Fingerprint, KeyRound, ShieldAlert, X } from 'lucide-react';

interface BiometricPromptModalProps {
  pendingAction: {
    id: string;
    tool: string;
    parameters: Record<string, string | number | boolean>;
    impactDescription: string;
  } | null;
  onSuccess: (method: 'fingerprint' | 'device_pin') => void;
  onCancel: () => void;
}

export function BiometricPromptModal({
  pendingAction,
  onSuccess,
  onCancel,
}: BiometricPromptModalProps) {
  const [pinMode, setPinMode] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  if (!pendingAction) return null;

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) {
      setPinError('أدخل رمز قفل الجهاز (4 أرقام على الأقل).');
      return;
    }
    setPinError(null);
    setPinInput('');
    setPinMode(false);
    onSuccess('device_pin');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="biometric-prompt-title"
    >
      <div className="w-full max-w-md bg-[#0B1430] border border-blue-500/30 rounded-2xl p-6 space-y-5 shadow-2xl text-white">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 id="biometric-prompt-title" className="text-base font-bold text-white">
                تحقق النظام الأمني
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                إجراء حساس غير قابل للتراجع يتطلب تأكيد المالك
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[#070E27] border border-blue-500/20 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 text-slate-400">
            <span>العملية المطلوبة</span>
            <span className="font-mono-tabular font-semibold text-cyan-300">
              {pendingAction.tool}
            </span>
          </div>
          <div className="pt-2 border-t border-blue-500/15 text-sm font-semibold text-white">
            {pendingAction.impactDescription}
          </div>
        </div>

        {!pinMode ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => onSuccess('fingerprint')}
              className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Fingerprint className="w-5 h-5" />
              التأكيد ببصمة الإصبع
            </button>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setPinMode(true)}
                className="flex-1 py-2.5 px-3 rounded-xl border border-blue-500/25 text-xs font-medium text-slate-200 hover:bg-white/5 flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5" />
                رمز القفل
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200 whitespace-nowrap"
              >
                إلغاء العملية
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePinSubmit} className="space-y-3">
            <label className="block text-xs font-medium text-slate-300">
              أدخل رمز قفل الجهاز للتحقق
            </label>
            <input
              type="password"
              inputMode="numeric"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="••••"
              autoFocus
              className="w-full px-3.5 py-2.5 text-center tracking-widest font-mono-tabular text-base bg-[#070E27] border border-blue-500/30 rounded-xl text-white focus:outline-none focus:border-blue-400"
            />
            {pinError && <p className="text-xs text-rose-300">{pinError}</p>}
            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
              >
                تحقق وتنفيذ
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinMode(false);
                  setPinError(null);
                }}
                className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-slate-200"
              >
                رجوع
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
