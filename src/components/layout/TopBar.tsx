'use client';
import { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

interface PageHeaderProps {
  title: ReactNode;
  /** one short line under the title */
  subtitle?: ReactNode;
  /** buttons on the right */
  actions?: ReactNode;
  /** shows a "‹ label" link above the title */
  back?: { href: string; label: string };
  /** small element next to the title (badge, count…) */
  meta?: ReactNode;
}

/** Page title row. Every page starts with one. */
export default function PageHeader({ title, subtitle, actions, back, meta }: PageHeaderProps) {
  return (
    <div className="px-4 sm:px-6 lg:px-8 pt-6 pb-2">
      {back && (
        <Link href={back.href} className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-primary mb-2 group">
          <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
          {back.label}
        </Link>
      )}
      <div className="flex items-start sm:items-center justify-between gap-4 flex-col sm:flex-row">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[22px] font-bold text-ink tracking-tight leading-tight">{title}</h1>
            {meta}
          </div>
          {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
      </div>
    </div>
  );
}

/** Standard page body padding — use right under the PageHeader. */
export function PageBody({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-4 sm:px-6 lg:px-8 py-5 space-y-5 ${className}`}>{children}</div>;
}

export { PageHeader };
