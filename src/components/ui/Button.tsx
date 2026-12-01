'use client';
import { forwardRef, ButtonHTMLAttributes, ReactNode, ComponentProps } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'soft' | 'danger' | 'danger-soft' | 'dark';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-white shadow-sm shadow-primary/20 hover:bg-primary-hover',
  secondary: 'bg-surface text-ink-2 border border-line shadow-card hover:bg-soft hover:border-line-strong hover:text-ink',
  ghost: 'text-muted hover:bg-subtle hover:text-ink',
  soft: 'bg-primary-soft text-primary hover:bg-primary-line/60',
  danger: 'bg-danger text-white shadow-sm shadow-danger/20 hover:bg-danger-hover',
  'danger-soft': 'bg-danger-soft text-danger hover:bg-danger-line/60',
  dark: 'bg-ink text-white hover:bg-ink-2',
};

const SIZE: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs gap-1 rounded-md',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-[15px] gap-2 rounded-xl',
};

const ICON_SIZE: Record<ButtonSize, string> = { xs: 'w-3.5 h-3.5', sm: 'w-4 h-4', md: 'w-4 h-4', lg: 'w-[18px] h-[18px]' };

const base =
  'inline-flex items-center justify-center font-semibold whitespace-nowrap select-none active:scale-[.97] ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-1 ' +
  'disabled:opacity-50 disabled:pointer-events-none';

type IconType = React.ComponentType<{ className?: string }>;

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconType;        // leading icon
  iconRight?: IconType;   // trailing icon
  loading?: boolean;
  block?: boolean;        // full width
}

export function buttonClass({ variant = 'primary', size = 'md', block }: Pick<CommonProps, 'variant' | 'size' | 'block'> = {}) {
  return cn(base, VARIANT[variant], SIZE[size], block && 'w-full');
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, CommonProps {}

/** The one button. Variants: primary | secondary | ghost | soft | danger | danger-soft | dark. */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight, loading, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  const ic = ICON_SIZE[size];
  return (
    <button ref={ref} type={type} disabled={disabled || loading} className={cn(buttonClass({ variant, size, block }), className)} {...rest}>
      {loading ? <Loader2 className={cn(ic, 'animate-spin')} /> : Icon && <Icon className={ic} />}
      {children}
      {IconRight && !loading && <IconRight className={ic} />}
    </button>
  );
});
export default Button;

/** Same look as Button, rendered as a Next.js Link. */
export function ButtonLink({
  variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight, block, className, children, ...rest
}: Omit<CommonProps, 'loading'> & ComponentProps<typeof Link> & { children?: ReactNode }) {
  const ic = ICON_SIZE[size];
  return (
    <Link className={cn(buttonClass({ variant, size, block }), className)} {...rest}>
      {Icon && <Icon className={ic} />}
      {children}
      {IconRight && <IconRight className={ic} />}
    </Link>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: IconType;
  label: string; // required for a11y; also used as tooltip
  variant?: 'ghost' | 'secondary' | 'danger' | 'soft' | 'primary';
  size?: 'sm' | 'md';
}

const ICON_BTN_VARIANT = {
  ghost: 'text-muted hover:bg-subtle hover:text-ink',
  secondary: 'text-muted bg-surface border border-line shadow-card hover:bg-soft hover:text-ink',
  danger: 'text-danger hover:bg-danger-soft',
  soft: 'text-primary bg-primary-soft hover:bg-primary-line/60',
  primary: 'text-white bg-primary hover:bg-primary-hover',
};

/** Square icon-only button (edit, delete, close, refresh…). */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = 'ghost', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg shrink-0 active:scale-90 disabled:opacity-40 disabled:pointer-events-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
        size === 'sm' ? 'w-7 h-7' : 'w-9 h-9',
        ICON_BTN_VARIANT[variant],
        className,
      )}
      {...rest}
    >
      <Icon className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    </button>
  );
});
