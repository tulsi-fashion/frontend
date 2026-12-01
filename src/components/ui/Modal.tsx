'use client';
import { useEffect, useState, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
const SIZE: Record<ModalSize, string> = {
  sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-xl', '2xl': 'max-w-2xl', '4xl': 'max-w-4xl',
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** sticky action bar at the bottom (buttons) */
  footer?: ReactNode;
  size?: ModalSize;
  /** legacy: raw Tailwind max-width class; `size` wins when both are set */
  maxWidth?: string;
  disableBackdropClose?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}

const EXIT_MS = 200;

/** Centered dialog with animated enter/exit. Header + scrollable body + optional sticky footer. */
export default function Modal({
  open, onClose, title, description, children, footer, size, maxWidth = 'max-w-lg', disableBackdropClose, icon: Icon,
}: ModalProps) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = setTimeout(() => { setMounted(false); setClosing(false); }, EXIT_MS);
    return () => clearTimeout(t);
  }, [open, mounted]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape' && !disableBackdropClose) onClose(); };
    if (open) document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose, disableBackdropClose]);

  // lock page scroll while open
  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [mounted]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className={cn('absolute inset-0 bg-ink/40 backdrop-blur-[2px]', closing ? 'tf-fade-out' : 'tf-fade-in')}
        onClick={disableBackdropClose ? undefined : onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative bg-surface w-full flex flex-col max-h-[92vh] sm:max-h-[88vh] shadow-pop border border-line',
          'rounded-t-2xl sm:rounded-2xl',
          size ? SIZE[size] : maxWidth,
          closing ? 'tf-pop-out' : 'tf-pop-in',
        )}
      >
        <div className="flex items-start gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-line-soft shrink-0">
          {Icon && (
            <span className="w-10 h-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </span>
          )}
          <div className="flex-1 min-w-0 pt-0.5">
            <h2 className="text-base font-semibold text-ink leading-snug">{title}</h2>
            {description && <p className="text-[13px] text-muted mt-0.5">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 -mt-0.5 p-1.5 rounded-lg text-faint hover:text-ink hover:bg-subtle active:scale-90"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 sm:px-6 py-5 overflow-y-auto tf-modal-scroll flex-1">{children}</div>
        {footer && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-line-soft bg-soft rounded-b-2xl flex items-center justify-end gap-2 shrink-0 flex-wrap">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
