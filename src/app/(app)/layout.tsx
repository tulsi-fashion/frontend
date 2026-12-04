'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuthStore } from '../../store/authStore';
import Sidebar from '../../components/layout/Sidebar';
import MobileNav from '../../components/layout/MobileNav';
import Header from '../../components/layout/Header';
import Toast from '../../components/ui/Toast';
import GlobalBarcodeScanner from '../../components/GlobalBarcodeScanner';

/**
 * Fades the content in on every tab change *without remounting it*.
 * Do not put `key={pathname}` here: remounting this subtree throws away Next's route cache (visited pages
 * kept alive in hidden <Activity> boundaries), so every tab switch would rebuild the page from scratch,
 * blank, then skeletons, then data, which looks like a full page refresh.
 */
function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; } // first paint already uses the CSS class
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // fill: 'none' so no transform is held afterwards (a held transform would clip fixed-position modals)
    const anim = el.animate(
      [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'none' },
    );
    return () => anim.cancel();
  }, [pathname]);

  return (
    <div ref={ref} className="tf-page-in pb-10">
      {children}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { token } = useAuthStore();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !token) router.replace('/login');
  }, [mounted, token, router]);

  if (!mounted || !token) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="tf-print-flow flex h-screen overflow-hidden bg-canvas">
      <Sidebar />
      <div className="tf-print-flow flex-1 flex flex-col min-w-0 h-screen">
        <MobileNav />
        <main className="tf-print-flow flex-1 overflow-y-auto overflow-x-hidden">
          <Header />
          <div className="tf-print-flow mx-auto w-full max-w-[1600px]">
            <Suspense fallback={<div className="tf-page-in">{children}</div>}>
              <PageTransition>{children}</PageTransition>
            </Suspense>
          </div>
        </main>
      </div>
      <Toast />
      <GlobalBarcodeScanner />
    </div>
  );
}
