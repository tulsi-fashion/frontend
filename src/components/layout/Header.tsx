'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, CornerDownLeft, LogOut, Search, Camera, Loader2, User as UserIcon, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import { cn } from '../../lib/utils';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Field from '../ui/Field';
import { showToast } from '../ui/Toast';
import { NAV_ITEMS } from './nav';

interface ProfileData {
  shopName: string;
  logoUrl: string;
  name: string;
  email: string;
  role: string;
  profilePic: string;
}

const EXIT_MS = 160;

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

function Avatar({ src, name, size = 'md' }: { src?: string; name: string; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-24 h-24 text-2xl' }[size];
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={cn(s, 'rounded-full object-cover ring-1 ring-line')} />
  ) : (
    <span className={cn(s, 'rounded-full bg-primary-soft text-primary font-bold flex items-center justify-center ring-1 ring-primary-line')}>
      {initials(name)}
    </span>
  );
}

/** Jump to any page by typing its name. Ctrl/⌘+K focuses it. */
function QuickJump() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return NAV_ITEMS;
    return NAV_ITEMS.filter(i => `${i.label} ${i.keywords ?? ''}`.toLowerCase().includes(s));
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function go(href: string) {
    router.push(href);
    setQ('');
    inputRef.current?.blur();
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); go(results[active].href); }
    else if (e.key === 'Escape') { inputRef.current?.blur(); }
  }

  return (
    <div className="relative w-full max-w-md">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-faint pointer-events-none" />
      <input
        ref={inputRef}
        value={q}
        onChange={e => { setQ(e.target.value); setActive(0); }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 120)}
        onKeyDown={onKey}
        placeholder="Jump to a page…"
        className={cn(
          'w-full h-10 pl-9 pr-16 rounded-xl text-sm text-ink placeholder:text-faint border focus:outline-none',
          focused ? 'bg-surface border-primary ring-[3px] ring-primary/15' : 'bg-subtle border-transparent hover:border-line',
        )}
      />
      <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 hidden md:inline-flex items-center gap-0.5 px-1.5 h-5 rounded-md border border-line bg-surface text-[10px] font-semibold text-muted pointer-events-none">
        Ctrl K
      </kbd>
      {focused && (
        <div className="absolute left-0 right-0 top-full mt-2 z-[60] rounded-xl bg-surface border border-line shadow-pop p-1.5 tf-drop-in max-h-80 overflow-y-auto">
          {results.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-muted">No page matches “{q}”</p>
          ) : results.map((r, i) => {
            const Icon = r.icon;
            return (
              <button
                key={r.href}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r.href)}
                className={cn('w-full flex items-center gap-3 px-3 h-9 rounded-lg text-sm text-left', i === active ? 'bg-subtle text-ink' : 'text-ink-2')}
              >
                <Icon className={cn('w-4 h-4', i === active ? 'text-primary' : 'text-faint')} />
                <span className="flex-1">{r.label}</span>
                {i === active && <CornerDownLeft className="w-3.5 h-3.5 text-faint" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({ name: '', shopName: '', profilePic: '' });
  const wrapRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.get('/api/settings');
        const d = res?.success?.data;
        if (!alive || !d) return;
        setProfile({
          shopName: d.shop?.name || '',
          logoUrl: d.shop?.logo_url || '',
          name: d.user?.name || '',
          email: d.user?.email || '',
          role: d.user?.role || '',
          profilePic: d.user?.profile_pic || '',
        });
      } catch {
        /* falls back to auth store */
      }
    })();
    return () => { alive = false; };
  }, []);

  const shopName = profile?.shopName || user?.shopName || 'My Shop';
  const name = profile?.name || user?.name || 'User';
  const email = profile?.email || user?.email || '';
  const role = profile?.role || '';
  const profilePic = profile?.profilePic || '';

  function show() { setMounted(true); setOpen(true); }
  function hide() { setOpen(false); setTimeout(() => setMounted(false), EXIT_MS); }

  useEffect(() => {
    if (!mounted) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) hide(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [mounted]);

  function handleLogout() {
    hide();
    logout();
    router.replace('/login');
  }

  function openProfile() {
    hide();
    setForm({ name: profile?.name || name, shopName: profile?.shopName || shopName, profilePic: profilePic });
    setProfileOpen(true);
  }

  async function uploadPic(file: File) {
    setUploading(true);
    try {
      const presignRes = await api.post('/api/uploads/presign', {
        files: [{ filename: file.name, contentType: file.type, size: file.size }],
        folder: 'profiles',
      });
      if (presignRes?.error) { showToast(presignRes.error.message || 'Upload failed', 'error'); return; }

      const info = presignRes.success.data.files[0];
      await fetch(info.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });

      setForm(f => ({ ...f, profilePic: info.publicUrl }));
      showToast('Photo uploaded');
    } catch {
      showToast('Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) uploadPic(file);
    e.target.value = '';
  }

  async function saveProfile(e?: React.FormEvent) {
    e?.preventDefault();
    if (!form.name.trim()) { showToast('Name is required', 'error'); return; }
    setSaving(true);
    try {
      const [profileRes, brandingRes] = await Promise.all([
        api.put('/api/settings/profile', { name: form.name.trim(), profile_pic: form.profilePic }),
        api.put('/api/settings/branding', { name: form.shopName.trim() }),
      ]);
      if (profileRes?.error) { showToast(profileRes.error.message || 'Failed to update profile', 'error'); return; }
      if (brandingRes?.error) { showToast(brandingRes.error.message || 'Failed to update shop', 'error'); return; }

      setProfile(p => p ? { ...p, name: form.name.trim(), shopName: form.shopName.trim(), profilePic: form.profilePic } : p);
      showToast('Profile updated');
      setProfileOpen(false);
    } catch {
      showToast('Failed to save', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="tf-no-print hidden lg:flex sticky top-0 z-40 h-16 items-center justify-between gap-4 px-8 bg-canvas/85 backdrop-blur border-b border-line">
        <QuickJump />

        <div ref={wrapRef} className="relative">
          <button
            type="button"
            onClick={() => (open ? hide() : show())}
            aria-haspopup="menu"
            aria-expanded={open}
            className={cn('flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl active:scale-[.98]', open ? 'bg-surface ring-1 ring-line' : 'hover:bg-surface')}
          >
            <Avatar src={profilePic} name={name} size="sm" />
            <span className="text-left leading-tight hidden xl:block">
              <span className="block text-[13px] font-semibold text-ink max-w-[160px] truncate">{name}</span>
              <span className="block text-[11px] text-muted capitalize">{role || 'Owner'}</span>
            </span>
            <ChevronDown className={cn('w-4 h-4 text-faint transition-transform duration-300', open && 'rotate-180 text-primary')} />
          </button>

          {mounted && (
            <div
              role="menu"
              className={cn(
                'absolute right-0 top-full mt-2 w-72 z-[60] rounded-2xl bg-surface border border-line shadow-pop overflow-hidden origin-top-right',
                open ? 'tf-drop-in' : 'tf-drop-out',
              )}
            >
              <div className="flex items-center gap-3 p-4 border-b border-line-soft">
                <Avatar src={profilePic} name={name} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink truncate">{name}</p>
                  <p className="text-xs text-muted truncate">{email}</p>
                  <p className="text-[11px] font-medium text-primary mt-0.5 truncate">{shopName}</p>
                </div>
              </div>
              <div className="p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={openProfile}
                  className="w-full flex items-center gap-3 px-3 h-9 rounded-lg text-sm text-ink-2 hover:bg-subtle hover:text-ink"
                >
                  <UserIcon className="w-4 h-4 text-faint" /> Edit profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 h-9 rounded-lg text-sm text-danger hover:bg-danger-soft"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <Modal
        open={profileOpen}
        onClose={() => !saving && setProfileOpen(false)}
        title="Edit profile"
        description="Your name and photo appear in the header and on bills."
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setProfileOpen(false)}>Cancel</Button>
            <Button loading={saving} disabled={uploading} onClick={() => saveProfile()}>Save changes</Button>
          </>
        }
      >
        <form onSubmit={saveProfile} className="space-y-5">
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <Avatar src={form.profilePic} name={form.name || name} size="lg" />
              {form.profilePic && (
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => setForm(f => ({ ...f, profilePic: '' }))}
                  className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-danger text-white flex items-center justify-center shadow-md hover:bg-danger-hover tf-fade-in"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label="Upload photo"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-surface border border-line flex items-center justify-center shadow-card hover:border-primary hover:text-primary text-muted active:scale-90"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Camera className="w-4 h-4" />}
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />
            </div>
            <p className="text-xs text-muted">JPG, PNG or WebP</p>
          </div>

          <Field label="Your name" required>
            <Input autoFocus value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Enter your name" />
          </Field>
          <Field label="Shop name">
            <Input value={form.shopName} onChange={e => setForm(f => ({ ...f, shopName: e.target.value }))} placeholder="Enter shop name" />
          </Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>
    </>
  );
}
