'use client';
import { ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  /** danger = red confirm button (delete, cancel bill…) */
  tone?: 'danger' | 'primary';
  children?: ReactNode;
}

/** "Are you sure?" dialog. Use for every destructive action. */
export default function ConfirmDialog({
  open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', loading, tone = 'danger', children,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={() => !loading && onClose()} title="" size="sm">
      <div className="flex flex-col items-center text-center -mt-2">
        <span className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-3 ${tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-primary-soft text-primary'}`}>
          <AlertTriangle className="w-6 h-6" />
        </span>
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        {message && <div className="text-sm text-muted mt-1.5">{message}</div>}
        {children && <div className="w-full mt-4 text-left">{children}</div>}
        <div className="grid grid-cols-2 gap-2 w-full mt-5">
          <Button variant="secondary" onClick={onClose} disabled={loading}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </div>
      </div>
    </Modal>
  );
}
