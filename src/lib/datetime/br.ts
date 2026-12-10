const TZ = "America/Sao_Paulo";

const localFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  dateStyle: "short",
  timeStyle: "medium",
});

const utcFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  dateStyle: "short",
  timeStyle: "medium",
});

/** Exibe instante ISO em horário de Brasília; tooltip com UTC. */
export function formatLogInstant(iso: string): { label: string; title: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { label: iso.slice(0, 19).replace("T", " "), title: iso };
  }
  return {
    label: `${localFmt.format(d)} BRT`,
    title: `UTC: ${utcFmt.format(d)}`,
  };
}