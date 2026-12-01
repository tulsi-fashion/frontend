import { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';
import { EmptyState, SkeletonRows } from './Feedback';

/* ------------------------------------------------------------------
   Table primitives — compose these for any hand-built table:

   <TableWrap>
     <THead><Th>Name</Th><Th align="right">Amount</Th></THead>
     <TBody>
       <Tr onClick={…} selected={…}><Td>…</Td><Td align="right">…</Td></Tr>
     </TBody>
   </TableWrap>
   ------------------------------------------------------------------ */

/** Bordered, horizontally scrollable table container. `flush` drops the border (when inside a padding="none" Card). */
export function TableWrap({ children, className, flush }: { children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <div className={cn('overflow-x-auto', !flush && 'rounded-xl border border-line', className)}>
      <table className="w-full text-sm">{children}</table>
    </div>
  );
}

export function THead({ children, sticky }: { children: ReactNode; sticky?: boolean }) {
  return (
    <thead className={cn(sticky && 'sticky top-0 z-10')}>
      <tr className="bg-soft border-b border-line">{children}</tr>
    </thead>
  );
}

type Align = 'left' | 'right' | 'center';
const alignCls = (a?: Align) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left');

export function Th({ children, align, className, ...rest }: ThHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return (
    <th className={cn('px-4 h-10 text-xs font-medium text-muted whitespace-nowrap', alignCls(align), className)} {...rest}>
      {children}
    </th>
  );
}

export function TBody({ children, className }: { children: ReactNode; className?: string }) {
  return <tbody className={cn('divide-y divide-line-soft bg-surface', className)}>{children}</tbody>;
}

export function Tr({ children, className, selected, onClick, ...rest }: HTMLAttributes<HTMLTableRowElement> & { selected?: boolean }) {
  return (
    <tr
      onClick={onClick}
      className={cn('transition-colors', onClick && 'cursor-pointer', selected ? 'bg-primary-soft/60' : 'hover:bg-soft', className)}
      {...rest}
    >
      {children}
    </tr>
  );
}

export function Td({ children, align, className, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { align?: Align }) {
  return (
    <td className={cn('px-4 py-3 text-ink-2 align-middle', alignCls(align), className)} {...rest}>
      {children}
    </td>
  );
}

/** Full-width row for "no results" inside a TBody. */
export function TEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4">{children}</td>
    </tr>
  );
}

/* ------------------------------------------------------------------
   Column-driven table (simple lists)
   ------------------------------------------------------------------ */

interface Column<T> {
  header: string;
  accessor?: keyof T;
  render?: (row: T) => ReactNode;
  className?: string;
  align?: Align;
}

interface TableProps<T> {
  columns: Column<T>[];
  data: T[];
  emptyMessage?: string;
  emptyIcon?: React.ComponentType<{ className?: string }>;
  loading?: boolean;
  onRowClick?: (row: T) => void;
}

export default function Table<T extends { id?: string }>({ columns, data, emptyMessage = 'No data found.', emptyIcon, loading, onRowClick }: TableProps<T>) {
  if (loading) return <SkeletonRows rows={5} />;

  return (
    <TableWrap>
      <THead>
        {columns.map((col, i) => (
          <Th key={i} align={col.align} className={col.className}>{col.header}</Th>
        ))}
      </THead>
      <TBody>
        {data.length === 0 ? (
          <TEmpty colSpan={columns.length}><EmptyState icon={emptyIcon} title={emptyMessage} compact /></TEmpty>
        ) : (
          data.map((row, ri) => (
            <Tr key={(row as { id?: string }).id || ri} onClick={onRowClick ? () => onRowClick(row) : undefined}>
              {columns.map((col, ci) => (
                <Td key={ci} align={col.align} className={col.className}>
                  {col.render ? col.render(row) : col.accessor ? String(row[col.accessor] ?? '') : ''}
                </Td>
              ))}
            </Tr>
          ))
        )}
      </TBody>
    </TableWrap>
  );
}
