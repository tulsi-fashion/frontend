'use client';
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, Store, Save, X as XIcon } from 'lucide-react';
import { api } from '../../../lib/api';
import { Shop } from '../../../types';
import {
  Button, Input, Textarea, Field, FormGrid, Card, CardFooter,
  PageHeader, PageBody, showToast,
} from '../../../components/ui';

/** Two-column settings row: explanation on the left, form card on the right (stacks on mobile). */
function SettingsSection({ icon: Icon, title, description, children }: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] gap-4 lg:gap-10 py-6 first:pt-0 last:pb-0">
      <div className="flex lg:flex-col items-start gap-3">
        <span className="w-10 h-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          <p className="text-[13px] text-muted mt-1 leading-relaxed">{description}</p>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function SettingsPage() {
  const [form, setForm] = useState({ current: '', newPw: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [show, setShow] = useState({ current: false, newPw: false, confirm: false });

  // Shop branding form
  const [shopLoaded, setShopLoaded] = useState(false);
  const [shopSaving, setShopSaving] = useState(false);
  const [shop, setShop] = useState({ name: '', phone: '', address: '', gstin: '' });

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/api/settings');
        const s: Shop | undefined = res?.success?.data?.shop;
        if (s) {
          setShop({
            name: s.name || '',
            phone: s.phone || '',
            address: s.address || '',
            gstin: s.gstin || '',
          });
        }
      } catch { /* non-fatal */ }
      finally { setShopLoaded(true); }
    })();
  }, []);

  async function handleShopSave(e: React.FormEvent) {
    e.preventDefault();
    if (!shop.name.trim()) { showToast('Shop name is required', 'error'); return; }
    setShopSaving(true);
    try {
      const res = await api.put('/api/settings/branding', {
        name: shop.name.trim(),
        phone: shop.phone.trim(),
        address: shop.address.trim(),
        gstin: shop.gstin.trim(),
      });
      if (res?.error) { showToast(res.error.message || 'Failed to save', 'error'); return; }
      showToast('Shop details saved');
    } catch {
      showToast('Failed to save shop details', 'error');
    } finally {
      setShopSaving(false);
    }
  }

  // Strip spaces at input time — passwords never contain whitespace.
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value.replace(/\s/g, '') }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!form.current) { showToast('Enter your current password', 'error'); return; }
    if (form.newPw.length < 8) { showToast('New password must be at least 8 characters', 'error'); return; }
    if (/\s/.test(form.newPw)) { showToast('New password cannot contain spaces', 'error'); return; }
    if (form.newPw === form.current) { showToast('New password must be different from current password', 'error'); return; }
    if (form.newPw !== form.confirm) { showToast('New passwords do not match', 'error'); return; }

    setSaving(true);
    try {
      const res = await api.post('/api/settings/change-password', {
        current_password: form.current,
        new_password: form.newPw,
      });
      if (res?.error) {
        showToast(res.error.message || 'Failed to change password', 'error');
        return;
      }
      showToast('Password changed successfully');
      setForm({ current: '', newPw: '', confirm: '' });
    } catch {
      showToast('Failed to change password', 'error');
    } finally {
      setSaving(false);
    }
  }

  function eyeBtn(field: keyof typeof show) {
    const Icon = show[field] ? EyeOff : Eye;
    return (
      <button
        type="button"
        tabIndex={-1}
        aria-label={show[field] ? 'Hide password' : 'Show password'}
        onClick={() => setShow(s => ({ ...s, [field]: !s[field] }))}
        className="p-1.5 rounded-md text-faint hover:text-ink hover:bg-subtle transition-colors"
      >
        <Icon className="w-4 h-4" />
      </button>
    );
  }

  // first failing rule for the new password (shown as a live hint)
  const pwRules = [
    { ok: form.newPw.length >= 8, label: 'At least 8 characters' },
    { ok: !/\s/.test(form.newPw), label: 'No spaces' },
    { ok: form.current.length === 0 || form.newPw !== form.current, label: 'Different from current password' },
  ];
  const pwFail = form.newPw ? pwRules.find(r => !r.ok) : undefined;
  const confirmMismatch = !!form.confirm && form.newPw !== form.confirm;
  const confirmOk = !!form.confirm && form.newPw === form.confirm && form.confirm.length >= 8;

  const pwDisabled =
    saving ||
    !form.current ||
    form.newPw.length < 8 ||
    /\s/.test(form.newPw) ||
    form.newPw === form.current ||
    form.newPw !== form.confirm;

  return (
    <div>
      <PageHeader title="Settings" subtitle="Shop details and account security" />

      <PageBody>
        <div className="max-w-5xl divide-y divide-line">
          {/* Shop Branding */}
          <SettingsSection
            icon={Store}
            title="Shop details"
            description="Your shop name, contact and GSTIN. These appear in the header of every bill and invoice you share."
          >
          <Card padding="none" className="tf-fade-in">
            <form onSubmit={handleShopSave}>
              <div className="p-5 space-y-4">
                <Field label="Shop name" required>
                  <Input
                    value={shop.name}
                    onChange={e => setShop(s => ({ ...s, name: e.target.value }))}
                    placeholder="Tulshi Fashion"
                    disabled={!shopLoaded}
                  />
                </Field>

                <FormGrid cols={2}>
                  <Field label="Phone">
                    <Input
                      prefix="+91"
                      className="pl-11 tabular-nums"
                      value={shop.phone}
                      onChange={e => setShop(s => ({ ...s, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                      placeholder="10-digit number"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      disabled={!shopLoaded}
                    />
                  </Field>
                  <Field label="GSTIN">
                    <Input
                      value={shop.gstin}
                      onChange={e => setShop(s => ({ ...s, gstin: e.target.value }))}
                      placeholder="22AAAAA0000A1Z5"
                      disabled={!shopLoaded}
                      className="font-mono"
                    />
                  </Field>
                </FormGrid>

                <Field label="Shop address" hint={'Shown as "Bill from" on invoices. Line breaks are preserved.'}>
                  <Textarea
                    value={shop.address}
                    onChange={e => setShop(s => ({ ...s, address: e.target.value }))}
                    placeholder={`Street / Building\nCity, State PIN\nCountry`}
                    disabled={!shopLoaded}
                    rows={4}
                    className="resize-none leading-relaxed"
                  />
                </Field>
              </div>
              <CardFooter>
                <Button
                  type="submit"
                  icon={Save}
                  loading={shopSaving}
                  disabled={!shopLoaded || !shop.name.trim()}
                  className="w-full sm:w-auto"
                >
                  {shopSaving ? 'Saving…' : 'Save shop details'}
                </Button>
              </CardFooter>
            </form>
          </Card>
          </SettingsSection>

          {/* Change Password */}
          <SettingsSection
            icon={ShieldCheck}
            title="Change password"
            description="Use at least 8 characters with no spaces. You stay signed in on this device after changing it."
          >
          <Card padding="none" className="tf-fade-in">
            <form onSubmit={handleSubmit}>
              <div className="p-5 space-y-4">
                <Field label="Current password" required>
                  <Input
                    type={show.current ? 'text' : 'password'}
                    value={form.current}
                    onChange={set('current')}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    suffix={eyeBtn('current')}
                  />
                </Field>

                <Field
                  label="New password"
                  required
                  error={pwFail ? (
                    <span className="inline-flex items-center gap-1.5"><XIcon className="w-3.5 h-3.5" />{pwFail.label}</span>
                  ) : undefined}
                >
                  <Input
                    type={show.newPw ? 'text' : 'password'}
                    value={form.newPw}
                    onChange={set('newPw')}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                    invalid={!!pwFail}
                    suffix={eyeBtn('newPw')}
                  />
                </Field>

                <Field
                  label="Confirm new password"
                  required
                  error={confirmMismatch ? 'Passwords do not match' : undefined}
                  hint={confirmOk ? (
                    <span className="inline-flex items-center gap-1 text-success font-medium tf-fade-in">
                      <ShieldCheck className="w-3.5 h-3.5" /> Passwords match
                    </span>
                  ) : undefined}
                >
                  <Input
                    type={show.confirm ? 'text' : 'password'}
                    value={form.confirm}
                    onChange={set('confirm')}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    invalid={confirmMismatch}
                    suffix={eyeBtn('confirm')}
                  />
                </Field>
              </div>
              <CardFooter>
                <Button type="submit" icon={Lock} loading={saving} disabled={pwDisabled} className="w-full sm:w-auto">
                  {saving ? 'Changing…' : 'Change password'}
                </Button>
              </CardFooter>
            </form>
          </Card>
          </SettingsSection>
        </div>
      </PageBody>
    </div>
  );
}
