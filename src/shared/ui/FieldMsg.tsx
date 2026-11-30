/** The red message under a field. Rendered as an alert so screen readers announce it when it appears. */
export function FieldMsg({ id, children }: { id: string; children?: string | null }) {
  if (!children) return null
  return <span id={id} role="alert" className="text-xs font-medium text-[#BE123C]">{children}</span>
}
