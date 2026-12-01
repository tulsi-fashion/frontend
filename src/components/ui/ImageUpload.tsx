'use client';
import { useRef, useState, useCallback } from 'react';
import { X, ImageIcon, CheckCircle2, AlertCircle, Loader2, Plus, RefreshCw, Upload } from 'lucide-react';
import axios from 'axios';
import { api } from '../../lib/api';
import { theme } from '../../lib/theme';
import { cn } from '../../lib/utils';
import { showToast } from './Toast';
import Button from './Button';
import { labelClass } from './Field';

type FileStatus = 'pending' | 'uploading' | 'done' | 'error';

type FileEntry = {
  id: string;
  file: File;
  previewUrl: string;
  status: FileStatus;
  publicUrl?: string;
  errorMsg?: string;
};

type Props = {
  value?: string;
  onChange?: (url: string) => void;
  onMultipleChange?: (urls: string[]) => void;
  existingUrls?: string[];
  onRemoveExisting?: (url: string) => void;
  multiple?: boolean;
  folder?: string;
  label?: string;
  compact?: boolean;
};

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export default function ImageUpload({
  value,
  onChange,
  onMultipleChange,
  existingUrls,
  onRemoveExisting,
  multiple = false,
  folder = 'products',
  label,
  compact = false,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false); // drop-zone highlight

  const existingImages: string[] = existingUrls && existingUrls.length > 0
    ? existingUrls
    : value ? [value] : [];

  const setStatus = useCallback((id: string, patch: Partial<FileEntry>) => {
    setEntries(prev => prev.map(e => e.id === id ? { ...e, ...patch } : e));
  }, []);

  async function startUpload(newEntries: FileEntry[]) {
    setBusy(true);
    try {
      const presignRes = await api.post('/api/uploads/presign', {
        folder,
        files: newEntries.map(e => ({
          filename: e.file.name,
          contentType: e.file.type,
          size: e.file.size,
        })),
      });

      const slots: Array<{ uploadUrl: string; publicUrl: string; key: string }> =
        presignRes?.success?.data?.files ?? [];

      if (slots.length !== newEntries.length) {
        newEntries.forEach(e =>
          setStatus(e.id, { status: 'error', errorMsg: 'Server did not return upload URLs' })
        );
        showToast('Failed to get upload URLs', 'error');
        setBusy(false);
        return;
      }

      const uploaded: string[] = [];

      for (let i = 0; i < newEntries.length; i++) {
        const entry = newEntries[i];
        const { uploadUrl, publicUrl } = slots[i];
        setStatus(entry.id, { status: 'uploading' });
        try {
          await axios.put(uploadUrl, entry.file, {
            headers: { 'Content-Type': entry.file.type },
          });
          setStatus(entry.id, { status: 'done', publicUrl });
          uploaded.push(publicUrl);
        } catch (err: any) {
          const status = err?.response?.status;
          const msg = !status
            ? 'CORS error — check R2 bucket CORS settings'
            : `Upload failed: ${status}`;
          setStatus(entry.id, { status: 'error', errorMsg: msg });
        }
      }

      if (uploaded.length > 0) {
        if (multiple && onMultipleChange) {
          onMultipleChange(uploaded);
        } else if (onChange) {
          onChange(uploaded[0]);
        }
        showToast(`${uploaded.length} photo${uploaded.length > 1 ? 's' : ''} uploaded`);
      }

      // clear done entries — they now appear in existingUrls
      setEntries(prev => {
        prev.filter(e => e.status === 'done').forEach(e => URL.revokeObjectURL(e.previewUrl));
        return prev.filter(e => e.status !== 'done');
      });
    } catch {
      showToast('Upload failed. Check your connection.', 'error');
      newEntries.forEach(e => setStatus(e.id, { status: 'error', errorMsg: 'Upload failed' }));
    } finally {
      setBusy(false);
    }
  }

  function handleFiles(fileList: FileList) {
    const files = Array.from(fileList).filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    const newEntries: FileEntry[] = files.map(f => ({
      id: uid(),
      file: f,
      previewUrl: URL.createObjectURL(f),
      status: 'pending',
    }));
    setEntries(prev => multiple ? [...prev, ...newEntries] : newEntries);
    startUpload(newEntries);
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    if (!busy && e.dataTransfer.files) handleFiles(e.dataTransfer.files);
  }

  function removeEntry(id: string) {
    setEntries(prev => {
      const entry = prev.find(e => e.id === id);
      if (entry?.previewUrl) URL.revokeObjectURL(entry.previewUrl);
      return prev.filter(e => e.id !== id);
    });
  }

  function retryEntry(entry: FileEntry) {
    setStatus(entry.id, { status: 'pending', errorMsg: undefined });
    startUpload([entry]);
  }


  const accept = 'image/jpeg,image/jpg,image/png,image/webp,image/gif';

  // ── Compact mode ──────────────────────────────────────────────────────
  if (compact) {
    const displayUrl = entries.find(e => e.status === 'done')?.publicUrl || value;
    const compactBusy = entries.some(e => e.status === 'uploading' || e.status === 'pending');

    return (
      <div className="flex items-center gap-2 flex-wrap">
        {displayUrl && (
          <div className="relative group tf-pop-in">
            <img src={displayUrl} alt="photo" className="w-10 h-10 rounded-lg object-cover border border-line" />
            <button
              type="button"
              aria-label="Remove photo"
              onClick={() => { removeEntry(entries[0]?.id); if (onChange) onChange(''); }}
              className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-danger rounded-full flex items-center justify-center shadow-sm opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 focus-visible:opacity-100 transition-all duration-150"
            >
              <X className="w-3 h-3 text-white" />
            </button>
          </div>
        )}
        <Button
          size="sm"
          variant="secondary"
          icon={compactBusy ? undefined : displayUrl ? RefreshCw : Upload}
          loading={compactBusy}
          onClick={() => !compactBusy && inputRef.current?.click()}
        >
          {compactBusy ? 'Uploading…' : displayUrl ? 'Change' : 'Upload'}
        </Button>
        <input ref={inputRef} type="file" accept={accept}
          multiple={multiple} className="hidden"
          onChange={e => e.target.files && handleFiles(e.target.files)} />
      </div>
    );
  }

  // ── Full grid mode ────────────────────────────────────────────────────
  const hasAny = existingImages.length > 0 || entries.length > 0;
  const thumb = 'relative group w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl overflow-visible tf-pop-in';
  const removeBtn =
    'absolute -top-2 -right-2 w-6 h-6 rounded-full flex items-center justify-center shadow-card ring-2 ring-surface z-10 ' +
    'opacity-0 scale-75 group-hover:opacity-100 group-hover:scale-100 focus-visible:opacity-100 focus-visible:scale-100 transition-all duration-150';

  return (
    <div>
      {label && <p className={labelClass}>{label}</p>}

      {hasAny ? (
        <div className="flex flex-wrap gap-3">
          {/* Existing (uploaded) images */}
          {existingImages.map((url, idx) => (
            <div key={url + idx} className={thumb}>
              <img
                src={url}
                alt={`Photo ${idx + 1}`}
                className="w-full h-full rounded-xl object-cover border border-line"
              />
              <span className="absolute bottom-1.5 right-1.5 pointer-events-none">
                <CheckCircle2 className="w-5 h-5 text-white drop-shadow" fill={theme.primary} />
              </span>
              {idx === 0 && existingImages.length > 1 && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-px rounded-md bg-ink/70 text-[10px] font-medium text-white pointer-events-none">
                  Cover
                </span>
              )}
              {onRemoveExisting && (
                <button
                  type="button"
                  aria-label={`Remove photo ${idx + 1}`}
                  onClick={() => onRemoveExisting(url)}
                  className={cn(removeBtn, 'bg-danger hover:bg-danger-hover')}
                >
                  <X className="w-3.5 h-3.5 text-white" />
                </button>
              )}
            </div>
          ))}

          {/* In-progress entries */}
          {entries.map(entry => (
            <div key={entry.id} className={thumb}>
              <img
                src={entry.previewUrl}
                alt={entry.file.name}
                className={cn(
                  'w-full h-full rounded-xl object-cover border transition-all duration-200',
                  entry.status === 'error' ? 'border-danger ring-2 ring-danger/20' : 'border-primary-line',
                )}
              />

              {/* Status overlay */}
              {(entry.status === 'uploading' || entry.status === 'pending') && (
                <div className="absolute inset-0 bg-ink/45 rounded-xl flex flex-col items-center justify-center gap-1 tf-fade-in">
                  <Loader2 className="w-5 h-5 text-white animate-spin" />
                  <span className="text-[10px] font-medium text-white/90">
                    {entry.status === 'pending' ? 'Waiting' : 'Uploading'}
                  </span>
                </div>
              )}
              {entry.status === 'done' && (
                <span className="absolute bottom-1.5 right-1.5 pointer-events-none tf-pop-in">
                  <CheckCircle2 className="w-5 h-5 text-white drop-shadow" fill={theme.primary} />
                </span>
              )}
              {entry.status === 'error' && (
                <div className="absolute inset-0 bg-ink/60 rounded-xl flex flex-col items-center justify-center gap-1.5 tf-fade-in" title={entry.errorMsg}>
                  <AlertCircle className="w-5 h-5 text-white" />
                  <button
                    type="button"
                    onClick={() => retryEntry(entry)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/15 hover:bg-white/25 text-[11px] text-white font-medium transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              )}

              {/* Remove */}
              {entry.status !== 'uploading' && entry.status !== 'pending' && (
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => removeEntry(entry.id)}
                  className={cn(removeBtn, 'bg-ink hover:bg-ink-2')}
                >
                  <X className="w-3.5 h-3.5 text-white" />
                </button>
              )}
            </div>
          ))}

          {/* Add more / replace tile */}
          <button
            type="button"
            onClick={() => !busy && inputRef.current?.click()}
            disabled={busy}
            className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl border-2 border-dashed border-line-strong bg-soft hover:border-primary hover:bg-primary-soft flex flex-col items-center justify-center gap-1 text-muted hover:text-primary transition-colors duration-200 disabled:opacity-50 disabled:pointer-events-none"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
            <span className="text-[11px] font-medium">{multiple ? 'Add more' : 'Replace'}</span>
          </button>
        </div>
      ) : (
        /* Empty drop zone */
        <div
          role="button"
          tabIndex={0}
          onDrop={e => { setDragging(false); handleDrop(e); }}
          onDragOver={e => { e.preventDefault(); if (!dragging) setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onClick={() => !busy && inputRef.current?.click()}
          onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !busy) { e.preventDefault(); inputRef.current?.click(); } }}
          className={cn(
            'group flex flex-col items-center justify-center gap-3 px-4 py-8 rounded-xl border-2 border-dashed cursor-pointer transition-all duration-200',
            'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/15',
            dragging
              ? 'border-primary bg-primary-soft scale-[1.01]'
              : 'border-line-strong bg-soft hover:border-primary hover:bg-primary-soft/50',
            busy && 'pointer-events-none',
          )}
        >
          <span
            className={cn(
              'w-11 h-11 rounded-xl flex items-center justify-center transition-colors duration-200',
              dragging ? 'bg-primary text-white' : 'bg-surface border border-line text-muted group-hover:text-primary group-hover:border-primary-line',
            )}
          >
            {busy
              ? <Loader2 className="w-5 h-5 text-primary animate-spin" />
              : dragging ? <Upload className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
          </span>
          <div className="text-center">
            <p className="text-sm font-medium text-ink">
              {busy
                ? 'Uploading…'
                : dragging
                  ? 'Drop to upload'
                  : <><span className="text-primary">Click to upload</span>{multiple ? ' photos' : ' a photo'}</>}
            </p>
            {!busy && <p className="text-xs text-muted mt-0.5">or drag &amp; drop here</p>}
            {!busy && <p className="text-xs text-faint mt-2">JPEG, PNG, WebP or GIF · up to 10 MB each</p>}
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={e => e.target.files && handleFiles(e.target.files)}
      />
    </div>
  );
}
