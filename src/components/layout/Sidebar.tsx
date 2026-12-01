'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { NAV_GROUPS, isActive } from './nav';

/** Shop mark + name, styled for the dark sidebar. Shows the owner's photo when set (original behaviour). */
export function Brand({ profilePic, compact }: { profilePic?: string; compact?: boolean }) {
  const size = compact ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  return (
    <div className="flex items-center gap-3 min-w-0">
      {profilePic ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profilePic} alt="Profile" className={cn(size, 'object-cover shadow-lg shrink-0')} />
      ) : (
        <span className={cn(size, 'bg-primary flex items-center justify-center shadow-lg shadow-primary/30 shrink-0')}>
          <span className={cn('text-white font-black tracking-tight', compact ? 'text-xs' : 'text-sm')}>TF</span>
        </span>
      )}
      <div className="min-w-0">
        <p className="text-white font-bold text-sm tracking-tight leading-none truncate">Tulshi Fashion</p>
        {!compact && <p className="text-sidebar-muted text-[10px] tracking-[1.5px] uppercase mt-1">Invoice · Inventory</p>}
      </div>
    </div>
  );
}

/** Navigation on the dark sidebar, split into labelled sections; shared by desktop sidebar and mobile drawer. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-4">
      {NAV_GROUPS.map((group, gi) => (
        <div key={group.label} className={cn(gi > 0 && 'pt-4 border-t border-white/[0.06]')}>
          <p className="px-3 mb-1.5 text-[10px] font-semibold text-sidebar-muted uppercase tracking-[1.5px]">{group.label}</p>
          <div className="space-y-1">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium group',
                    active
                      ? 'bg-primary text-white shadow-md shadow-primary/30'
                      : 'text-sidebar-text hover:bg-sidebar-hover hover:text-white',
                  )}
                >
                  <Icon className={cn('w-4 h-4 shrink-0 transition-colors', active ? 'text-white' : 'text-sidebar-muted group-hover:text-sidebar-text')} />
                  <span className="truncate">{label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

export function useProfilePic() {
  const [pic, setPic] = useState('');
  useEffect(() => {
    api.get('/api/settings').then(res => {
      const p = res?.success?.data?.user?.profile_pic;
      if (p) setPic(p);
    }).catch(() => {});
  }, []);
  return pic;
}

export function SignOutButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-sidebar-muted hover:bg-sidebar-hover hover:text-white group"
    >
      <LogOut className="w-4 h-4 shrink-0 group-hover:text-sidebar-text" />
      <span>Sign Out</span>
    </button>
  );
}

export default function Sidebar() {
  const router = useRouter();
  const { logout } = useAuthStore();
  const profilePic = useProfilePic();

  function handleLogout() {
    logout();
    router.replace('/login');
  }

  return (
    <aside className="tf-no-print hidden lg:flex flex-col w-[244px] h-screen bg-sidebar flex-shrink-0">
      <div className="px-5 pt-6 pb-5 border-b border-white/[0.07]">
        <Brand profilePic={profilePic} />
      </div>

      <div className="flex-1 px-3 py-4 overflow-y-auto scrollbar-hide">
        <NavList />
      </div>

      <div className="px-3 pb-5 pt-2 border-t border-white/[0.07]">
        <SignOutButton onClick={handleLogout} />
      </div>
    </aside>
  );
}
