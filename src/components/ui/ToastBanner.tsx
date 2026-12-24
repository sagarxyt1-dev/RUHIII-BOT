import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export interface ToastItem {
  id: number;
  kind: 'success' | 'error';
  message: string;
}

export function ToastBanner({
  toast,
  onClose,
}: {
  toast: ToastItem | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, 4200);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;

  return (
    <div
      className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#17171b] border border-[#2d2d35] rounded-lg px-4 py-3 flex items-start gap-3 animate-fenix-in"
      role="status"
      aria-live="polite"
    >
      {toast.kind === 'success' ? (
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
      ) : (
        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
      )}
      <p className="text-sm text-[#f4f4f5] leading-snug">{toast.message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        className="text-[#71717a] hover:text-[#f4f4f5] ml-1 shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
