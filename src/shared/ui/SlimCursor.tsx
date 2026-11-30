/** The hover shade behind one bar group in a chart: never wider than a month view's bars, so a one-day or one-week chart does not get a huge block. */
export function SlimCursor({ x = 0, y = 0, width = 0, height = 0 }: { x?: number; y?: number; width?: number; height?: number }) {
  const w = Math.min(width, 26)
  return <rect x={x + (width - w) / 2} y={y} width={w} height={height} rx={4} fill="#F1F5F9" />
}
