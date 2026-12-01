'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, Plus, X } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { Brand, NavList, SignOutButton, useProfilePic } from './Sidebar';

const EXIT_MS = 220;

/** Dark top bar + slide-in dark drawer for screens below lg (matches the desktop sidebar). */
export default function MobileNav() {
  const router = useRouter();
  const pathname = usePathname();
  const { logout } = useAuthStore();
  const profilePic = useProfilePic();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  function show() { setMounted(true); setOpen(true); }
  function hide() { setOpen(false); setTimeout(() => setMounted(false), EXIT_MS); }

  // close when the route changes
  useEffect(() => { if (open) hide(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [mounted]);

  function handleLogout() {
    logout();
    router.replace('/login');
  }

  return (
    <>
      <div className="tf-no-print lg:hidden shrink-0 sticky top-0 z-30 h-14 px-3 flex items-center justify-between gap-2 bg-sidebar border-b border-white/[0.07]">
        <div className="flex items-center gap-1.5 min-w-0">
          <button onClick={show} aria-label="Open menu" className="p-2 rounded-lg text-sidebar-text hover:text-white hover:bg-white/[0.07] active:scale-90">
            <Menu className="w-5 h-5" />
          </button>
          <Brand profilePic={profilePic} compact />
        </div>
        <Link href="/billing" className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-primary text-white text-[13px] font-semibold active:scale-95">
          <Plus className="w-4 h-4" /> Bill
        </Link>
      </div>

      {mounted && createPortal(
        <div className="lg:hidden fixed inset-0 z-50">
          <div className={`absolute inset-0 bg-ink/50 backdrop-blur-[2px] ${open ? 'tf-fade-in' : 'tf-fade-out'}`} onClick={hide} />
          <aside className={`absolute left-0 top-0 bottom-0 w-[264px] max-w-[85vw] bg-sidebar shadow-pop flex flex-col ${open ? 'tf-drawer-in' : 'tf-drawer-out'}`}>
            <div className="px-4 pt-5 pb-4 flex items-center justify-between gap-2 border-b border-white/[0.07]">
              <Brand profilePic={profilePic} />
              <button onClick={hide} aria-label="Close menu" className="p-2 rounded-lg text-sidebar-muted hover:text-white hover:bg-white/[0.07] active:scale-90">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto scrollbar-hide px-3 py-4">
              <NavList onNavigate={hide} />
            </div>
            <div className="px-3 pb-5 pt-2 border-t border-white/[0.07]">
              <SignOutButton onClick={handleLogout} />
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  );
}
