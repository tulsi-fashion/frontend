'use client';
import { forwardRef, InputHTMLAttributes, TextareaHTMLAttributes, ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../lib/utils';

type IconType = React.ComponentType<{ className?: string }>;

/** Shared look for every text control (also used by Select / DatePicker triggers). */
export const controlBase =
  'w-full rounded-lg border bg-surface text-sm text-ink placeholder:text-faint ' +
  'focus:outline-none focus:ring-[3px] focus:ring-primary/15 focus:border-primary ' +
  'disabled:bg-subtle disabled:text-muted disabled:cursor-not-allowed';

export const controlBorder = (invalid?: boolean) =>
  invalid ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-line hover:border-line-strong';

export const controlSize = { sm: 'h-9 px-3', md: 'h-10 px-3' } as const;

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> {
  icon?: IconType;            // leading icon
  suffix?: ReactNode;         // trailing slot: unit text, button…
  prefix?: ReactNode;         // leading text e.g. "₹"
  invalid?: boolean;
  inputSize?: 'sm' | 'md';
  wrapperClassName?: string;
}

/** Text / number / email input. Add `icon`, `prefix` ("₹") or `suffix` as needed. */
const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { icon: Icon, suffix, prefix, invalid, inputSize = 'md', className, wrapperClassName, ...rest },
  ref,
) {
  const hasLead = !!Icon || prefix != null;
  if (!hasLead && suffix == null) {
    return <input ref={ref} className={cn(controlBase, controlBorder(invalid), controlSize[inputSize], className)} {...rest} />;
  }
  return (
    <div className={cn('relative', wrapperClassName)}>
      {Icon && <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-faint pointer-events-none" />}
      {prefix != null && !Icon && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted pointer-events-none">{prefix}</span>
      )}
      <input
        ref={ref}
        className={cn(controlBase, controlBorder(invalid), controlSize[inputSize], hasLead && 'pl-9', suffix != null && 'pr-10', className)}
        {...rest}
      />
      {suffix != null && <span className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center text-sm text-muted">{suffix}</span>}
    </div>
  );
});
export default Input;

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ invalid, className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cn(controlBase, controlBorder(invalid), 'px-3 py-2.5 resize-y min-h-[80px]', className)} {...rest} />;
});

interface SearchInputProps extends Omit<InputProps, 'onChange' | 'value' | 'icon'> {
  value: string;
  onChange: (value: string) => void;
}

/** Search box with magnifier and a clear (×) button. */
export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(function SearchInput(
  { value, onChange, placeholder = 'Search…', ...rest },
  ref,
) {
  return (
    <Input
      ref={ref}
      icon={Search}
      value={value}
      placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      suffix={value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange('')}
          className="p-1 rounded-md text-faint hover:text-ink hover:bg-subtle tf-fade-in"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      ) : undefined}
      {...rest}
    />
  );
});

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
  description?: ReactNode;
}

/** Styled checkbox with optional label. */
export function Checkbox({ label, description, className, ...rest }: CheckboxProps) {
  return (
    <label className={cn('inline-flex items-start gap-2.5 cursor-pointer select-none', rest.disabled && 'opacity-60 cursor-not-allowed', className)}>
      <input type="checkbox" className="mt-0.5 w-4 h-4 rounded border-line-strong accent-primary cursor-pointer" {...rest} />
      {(label || description) && (
        <span className="leading-tight">
          {label && <span className="block text-sm font-medium text-ink">{label}</span>}
          {description && <span className="block text-xs text-muted mt-0.5">{description}</span>}
        </span>
      )}
    </label>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: ReactNode;
  size?: 'sm' | 'md';
}

/** On/off toggle. */
export function Switch({ checked, onChange, disabled, label, size = 'md' }: SwitchProps) {
  const track = size === 'sm' ? 'w-8 h-[18px]' : 'w-10 h-[22px]';
  const knob = size === 'sm' ? 'w-3.5 h-3.5' : 'w-[18px] h-[18px]';
  const shift = size === 'sm' ? 'translate-x-[14px]' : 'translate-x-[18px]';
  return (
    <label className={cn('inline-flex items-center gap-2.5 select-none', disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
          track, checked ? 'bg-primary' : 'bg-line-strong',
        )}
      >
        <span className={cn('rounded-full bg-white shadow-sm transition-transform duration-200', knob, checked && shift)} />
      </button>
      {label && <span className="text-sm text-ink">{label}</span>}
    </label>
  );
}
