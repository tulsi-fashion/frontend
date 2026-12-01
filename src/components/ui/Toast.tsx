'use client';
import { useState, useEffect } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info';
let _showToast: ((msg: string, type?: ToastType) => void) | null = null;

export function showToast(msg: string, type: ToastType = 'success') {
  _showToast?.(msg, type);
}

const VISIBLE_MS = 3000;
const EXIT_MS = 220;

const STYLE: Record<ToastType, { icon: typeof Info; cls: string }> = {
  success: { icon: CheckCircle2, cls: 'text-success' },
  error: { icon: XCircle, cls: 'text-danger' },
  info: { icon: Info, cls: 'text-primary' },
};

export default function Toast() {
  const [toasts, setToasts] = useState<{ id: number; msg: string; type: ToastType; closing?: boolean }[]>([]);

  function dismiss(id: number) {
    setToasts(t => t.map(x => (x.id === id ? { ...x, closing: true } : x)));
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), EXIT_MS);
  }

  useEffect(() => {
    _showToast = (msg, type = 'success') => {
      const id = Date.now() + Math.random();
      setToasts(t => [...t.slice(-3), { id, msg, type }]);
      setTimeout(() => dismiss(id), VISIBLE_MS);
    };
    return () => { _showToast = null; };
  }, []);

  return (
    <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-[200] flex flex-col items-end gap-2 pointer-events-none">
      {toasts.map(t => {
        const { icon: Icon, cls } = STYLE[t.type];
        return (
          <div
            key={t.id}
            role="status"
            className={`${t.closing ? 'tf-toast-out' : 'tf-toast-in'} pointer-events-auto flex items-center gap-3 w-full sm:w-auto sm:min-w-72 max-w-md pl-3.5 pr-2 py-2.5 rounded-xl bg-ink text-white text-sm shadow-pop`}
          >
            <Icon className={`w-[18px] h-[18px] shrink-0 ${cls} brightness-150`} />
            <span className="flex-1 font-medium">{t.msg}</span>
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="p-1 rounded-md text-white/50 hover:text-white hover:bg-white/10">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
