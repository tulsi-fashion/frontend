/**
 * JS copy of the design tokens in app/globals.css, for places that can't use
 * Tailwind classes (Recharts strokes/fills, canvas, inline SVG).
 * Keep in sync with the @theme block.
 */
export const theme = {
  canvas: '#f6f7f9',
  surface: '#ffffff',
  subtle: '#f2f4f7',
  line: '#e4e7ec',
  lineStrong: '#d0d5dd',
  ink: '#101828',
  ink2: '#344054',
  muted: '#667085',
  faint: '#98a2b3',
  primary: '#237a59',
  primarySoft: '#eaf5ef',
  /** second chart series (gross profit) — kept distinct from the green brand */
  profit: '#3479e6',
  success: '#067647',
  successSoft: '#ecfdf3',
  warning: '#b54708',
  warningSoft: '#fffaeb',
  danger: '#d92d20',
  dangerSoft: '#fef3f2',
  info: '#0e7490',
  infoSoft: '#ecfeff',
} as const;

/** Ordered categorical palette for charts (pie slices, multi-series). Brand first. */
export const chartPalette = ['#237a59', '#3479e6', '#f79009', '#e31b54', '#7a5af8', '#0e9384', '#667085'] as const;

/** Shared Recharts styling so every chart looks the same. */
export const chartStyle = {
  grid: { stroke: theme.line, strokeDasharray: '3 3', vertical: false },
  axisTick: { fill: theme.muted, fontSize: 11 },
  tooltip: {
    contentStyle: {
      borderRadius: 12,
      border: `1px solid ${theme.line}`,
      boxShadow: '0 12px 32px -8px rgb(16 24 40 / 0.18)',
      fontSize: 12,
      padding: '8px 12px',
    },
    labelStyle: { color: theme.ink, fontWeight: 600, marginBottom: 4 },
  },
} as const;
