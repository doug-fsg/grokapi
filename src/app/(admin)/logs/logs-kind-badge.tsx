export function logsKindBadgeClass(kind: string) {
  const base =
    "inline-flex max-w-[200px] truncate rounded-md px-2 py-0.5 font-mono text-[10px] font-medium ring-1 ring-inset";
  if (kind.includes("error") || kind.startsWith("tool_error:")) {
    return `${base} bg-[var(--grokbott-danger)]/12 text-[var(--grokbott-danger)] ring-[var(--grokbott-danger)]/25`;
  }
  if (kind === "tool:update_lead" || kind === "tool:log_lead_action") {
    return `${base} bg-[rgb(var(--violet-3))]/80 text-[rgb(var(--violet-11))] ring-[rgb(var(--violet-6))]/50`;
  }
  if (kind.startsWith("tool:")) {
    return `${base} bg-[var(--grokbott-surface-3)] text-[var(--grokbott-text-primary)] ring-[var(--grokbott-hairline)]`;
  }
  if (kind.startsWith("turn:")) {
    return `${base} bg-[rgb(var(--teal-3))]/70 text-[rgb(var(--teal-11))] ring-[rgb(var(--teal-6))]/45`;
  }
  if (kind.startsWith("forward:")) {
    return `${base} bg-[rgb(var(--blue-3))]/65 text-[rgb(var(--blue-11))] ring-[rgb(var(--blue-6))]/40`;
  }
  if (kind.startsWith("nudge:")) {
    return `${base} bg-[rgb(var(--amber-3))]/70 text-[rgb(var(--amber-11))] ring-[rgb(var(--amber-6))]/45`;
  }
  return `${base} bg-[var(--grokbott-surface-2)] text-[var(--grokbott-text-secondary)] ring-[var(--grokbott-hairline)]`;
}