# Tulshi Fashion — UI design system

One brand color (green), dark navy sidebar, one neutral scale, four status colors. Every screen is built from the kit in
`src/components/ui` (import everything from `@/components/ui`).

## Colors (tokens, defined in `src/app/globals.css`)

| Use | Token classes |
| --- | --- |
| App background | `bg-canvas` |
| Cards, inputs | `bg-surface` |
| Hover rows, footers | `bg-soft` |
| Table heads, chips, skeletons | `bg-subtle` |
| Borders | `border-line` (default), `border-line-soft` (dividers), `border-line-strong` (hover) |
| Text | `text-ink` (headings/values), `text-ink-2` (body), `text-muted` (labels, secondary), `text-faint` (placeholders, icons) |
| Brand (Tulshi green #237a59) / primary action / links / selected | `primary`, `primary-hover`, `primary-soft`, `primary-line` |
| Dark sidebar | `bg-sidebar`, `text-sidebar-text`, `text-sidebar-muted` |
| Money received, paid, in stock | `success`, `success-soft`, `success-line` |
| Partial, pending, low stock | `warning`, `warning-soft`, `warning-line` |
| Due, unpaid, delete, errors | `danger`, `danger-hover`, `danger-soft`, `danger-line` |
| Neutral extra category (rare) | `info`, `info-soft`, `info-line` |

Rules
- **Never** write hex colors (`text-[#...]`) or Tailwind palette colors (`gray-500`, `red-600`, `blue-…`) in components.
- Color means something. Green = money in / OK, amber = partial / attention, red = due / destructive. Everything else is neutral or brand.
- Charts: sales = `theme.primary` (green), profit = `theme.profit` (blue). Charts (Recharts) use `theme`, `chartPalette`, `chartStyle` from `src/lib/theme.ts`.

## Typography
- Font: Plus Jakarta Sans (body 14px), Geist Mono for codes (invoice no., SKU, barcode).
- Page title: `PageHeader` (22px bold). Card title: `CardHeader` (15px semibold).
- Form labels: `Field` (13px medium, `text-ink-2`). No ALL-CAPS tracking labels, no `font-black`.
- Amounts: `tabular-nums`, `font-semibold` (totals may be `font-bold`).

## Layout
```tsx
<div>
  <PageHeader title="Expenses" subtitle="Track shop spending" actions={<Button icon={Plus}>Add expense</Button>} />
  <PageBody>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">{/* StatCards */}</div>
    <Card padding="none">
      <CardHeader bordered title="All expenses" actions={…} />
      <TableWrap flush>…</TableWrap>
    </Card>
  </PageBody>
</div>
```
- Spacing: `gap-4`/`gap-5` between cards, `space-y-4` inside forms, card padding via `Card padding`.
- Radius: cards `rounded-2xl`, controls/buttons `rounded-lg`, pills `rounded-full`.

## Components
| Need | Use |
| --- | --- |
| Any button | `Button` (`primary`, `secondary`, `ghost`, `soft`, `danger`, `danger-soft`, `dark`; sizes `xs`/`sm`/`md`/`lg`; `icon`, `loading`, `block`) |
| Link styled as button | `ButtonLink` |
| Icon-only action (edit, delete, close) | `IconButton` with `label` |
| Text / number input | `Input` (`icon`, `prefix="₹"`, `suffix`, `invalid`, `inputSize="sm"`) |
| Search box | `SearchInput` (`value`, `onChange(string)`) |
| Multi-line | `Textarea` |
| Label + hint + error | `Field` (`label`, `required`, `hint`, `error`, `action`) ; layouts: `FormGrid cols={2}`, `FormSection` |
| Dropdown | `Select` (searchable, `compact` for toolbars) / `MultiSelect` |
| Date | `DatePicker` (`compact` for toolbars) — never `<input type="date">` |
| Toggle | `Switch`, `Checkbox` |
| 2–6 options / filters | `Segmented` (pill group), `Tabs` (underlined), `Chip` (quick picks) |
| Panel | `Card`, `CardHeader`, `CardFooter`, `DescItem` |
| KPI tile | `StatCard` (`tone`, `icon`, `delta`, `footer`, `loading`) |
| Status pill | `StatusBadge status="paid"` or `Badge tone="warning"` |
| Table | `TableWrap` / `THead` / `Th` / `TBody` / `Tr` / `Td` / `TEmpty`, or column-driven `Table` |
| Loading | `SkeletonRows`, `Skeleton`, `Spinner` |
| Empty list | `EmptyState` (`icon`, `title`, `description`, `action`) |
| Inline message | `Alert tone="warning"` |
| Dialog | `Modal` (`title`, `description`, `size`, `footer` for action buttons) |
| Delete / destructive confirm | `ConfirmDialog` |
| Notifications | `showToast(msg, 'success' | 'error' | 'info')` |

## Motion
All open/close and state changes animate (dropdowns, modals, drawer, toasts, tabs). Use the existing
`tf-*` classes in `globals.css` (`tf-fade-in`, `tf-pop-in`, `tf-drop-in`, `tf-list-in`…); don't add one-off keyframes.
