export type PeriodKey = "hoje" | "semana" | "mes" | "mes_anterior" | "90d" | "ano";
export const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "hoje", label: "Hoje" }, { key: "semana", label: "Semana" }, { key: "mes", label: "Mês" },
  { key: "mes_anterior", label: "Mês anterior" }, { key: "90d", label: "90 dias" }, { key: "ano", label: "Ano" },
];
const TZ_OFFSET = "-04:00"; // Boa Vista (RR) não usa horário de verão
const startOfDay = (d: Date) => new Date(`${d.toISOString().slice(0, 10)}T00:00:00${TZ_OFFSET}`);
function localNow() { return new Date(Date.now() - 4 * 3600_000); } // relógio de Boa Vista em UTC fields
export function resolvePeriod(key: string | undefined): { key: PeriodKey; from: Date; to: Date } {
  const k = (PERIODS.some((p) => p.key === key) ? key : "mes") as PeriodKey;
  const n = localNow(); const y = n.getUTCFullYear(); const m = n.getUTCMonth();
  const day0 = startOfDay(n); const iso = (yy: number, mm: number, dd = 1) =>
    new Date(`${yy}-${String(mm + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}T00:00:00${TZ_OFFSET}`);
  switch (k) {
    case "hoje": return { key: k, from: day0, to: new Date(day0.getTime() + 86400_000) };
    case "semana": { const dow = n.getUTCDay(); const from = new Date(day0.getTime() - ((dow + 6) % 7) * 86400_000);
      return { key: k, from, to: new Date(from.getTime() + 7 * 86400_000) }; }
    case "mes_anterior": return { key: k, from: iso(m === 0 ? y - 1 : y, (m + 11) % 12), to: iso(y, m) };
    case "90d": return { key: k, from: new Date(day0.getTime() - 90 * 86400_000), to: new Date(day0.getTime() + 86400_000) };
    case "ano": return { key: k, from: iso(y, 0), to: iso(y + 1, 0) };
    default: return { key: "mes", from: iso(y, m), to: iso(m === 11 ? y + 1 : y, (m + 1) % 12) };
  }
}
