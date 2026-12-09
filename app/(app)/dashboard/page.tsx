import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/money";
import { PERIODS, resolvePeriod } from "@/lib/period";
import { getGoals } from "@/lib/repo/admin";

export const metadata = { title: "Painel" };
export const dynamic = "force-dynamic";

const sum = (rows: { [k: string]: unknown }[] | null, f: string) => (rows ?? []).reduce((a, r) => a + Number(r[f] ?? 0), 0);

export default async function Dashboard({ searchParams }: { searchParams: { periodo?: string } }) {
  const sb = supabaseServer();
  const { key, from, to } = resolvePeriod(searchParams.periodo);
  const f = from.toISOString(), t = to.toISOString();
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);

  const [sales, items, expenses, cash, os, customers, leads, lowStock, recv, pay, warr, tasksLate] = await Promise.all([
    sb.from("sales").select("total").eq("status", "finalizada").gte("finalized_at", f).lt("finalized_at", t),
    sb.from("sale_items").select("total, quantity, unit_cost, sales!inner(status, finalized_at)")
      .eq("sales.status", "finalizada").gte("sales.finalized_at", f).lt("sales.finalized_at", t),
    sb.from("payables").select("amount").neq("status", "cancelado").gte("competence_date", f.slice(0, 10)).lt("competence_date", t.slice(0, 10)),
    sb.from("financial_entries").select("amount"),
    sb.from("work_orders").select("id", { count: "exact", head: true }).is("deleted_at", null).not("status", "in", "(concluida,cancelada)"),
    sb.from("customers").select("id", { count: "exact", head: true }).is("deleted_at", null),
    sb.from("leads").select("id", { count: "exact", head: true }).is("deleted_at", null).gte("created_at", f).lt("created_at", t),
    sb.from("product_stock").select("product_id, available, stock_min"),
    sb.from("receivables").select("amount, paid_amount").in("status", ["aberto", "parcial"]),
    sb.from("payables").select("amount, paid_amount").in("status", ["aberto", "parcial"]),
    sb.from("warranties").select("id", { count: "exact", head: true }).eq("status", "vigente").gte("ends_on", today).lte("ends_on", in30),
    sb.from("tasks").select("id", { count: "exact", head: true }).eq("status", "pendente").lt("due_at", new Date().toISOString()),
  ]);

  const goals = await getGoals(sb);
  const revenue = sum(sales.data, "total");
  const cost = (items.data ?? []).reduce((a, r) => a + Number(r.quantity) * Number(r.unit_cost), 0);
  const profit = revenue - cost - sum(expenses.data, "amount");
  const balance = sum(cash.data, "amount");
  const low = (lowStock.data ?? []).filter((p) => Number(p.available) <= Number(p.stock_min) && Number(p.stock_min) > 0).length;
  const toReceive = sum(recv.data, "amount") - sum(recv.data, "paid_amount");
  const toPay = sum(pay.data, "amount") - sum(pay.data, "paid_amount");

  const cards: { label: string; value: string; hint?: string; tone?: "alert" | "ok" }[] = [
    { label: "Faturamento", value: formatBRL(revenue), hint: `${sales.data?.length ?? 0} vendas finalizadas` },
    { label: "Lucro estimado", value: formatBRL(profit), hint: "vendas − custo − despesas", tone: profit < 0 ? "alert" : undefined },
    { label: "Saldo financeiro", value: formatBRL(balance), hint: "recebimentos confirmados − pagamentos" },
    { label: "A receber", value: formatBRL(toReceive) },
    { label: "A pagar", value: formatBRL(toPay) },
    { label: "O.S. abertas", value: String(os.count ?? 0) },
    { label: "Clientes", value: String(customers.count ?? 0) },
    { label: "Novos leads", value: String(leads.count ?? 0) },
    { label: "Estoque baixo", value: String(low), tone: low > 0 ? "alert" : undefined },
    { label: "Garantias vencendo (30 dias)", value: String(warr.count ?? 0) },
    { label: "Tarefas atrasadas", value: String(tasksLate.count ?? 0), tone: (tasksLate.count ?? 0) > 0 ? "alert" : undefined },
  ];
  const firstError = [sales, items, expenses, cash, os, customers, leads, lowStock, recv, pay, warr, tasksLate].find((r) => r.error)?.error;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-nexus-dark">Painel</h1>
        <p className="text-sm text-ink-soft">Números calculados a partir dos registros reais.</p>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {PERIODS.map((p) => (
          <Link key={p.key} href={`/dashboard?periodo=${p.key}`}
            className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-semibold ${p.key === key ? "bg-nexus text-white" : "bg-white text-ink-soft border border-surface-line"}`}>
            {p.label}
          </Link>
        ))}
      </div>
      {firstError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-alert">Erro ao consultar o banco: {firstError.message}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <p className="text-xs font-medium text-ink-soft">{c.label}</p>
            <p className={`mt-1 font-display text-xl font-bold ${c.tone === "alert" ? "text-alert" : "text-nexus-dark"}`}>{c.value}</p>
            {c.hint && <p className="mt-1 text-[11px] text-ink-faint">{c.hint}</p>}
          </div>
        ))}
      </div>
      {key === "mes" && (goals.faturamento > 0 || goals.lucro > 0 || goals.vendas > 0) && (
        <div className="card space-y-3 p-4">
          <p className="text-sm font-bold text-nexus-dark">Metas do mês</p>
          {([["Faturamento", revenue, goals.faturamento, true], ["Lucro estimado", profit, goals.lucro, true], ["Vendas", sales.data?.length ?? 0, goals.vendas, false]] as const).map(([l, v, g, m]) => g > 0 && (
            <div key={l}><div className="mb-1 flex justify-between text-xs text-ink-soft"><span>{l}</span><span>{m ? formatBRL(v) : v} / {m ? formatBRL(g) : g}</span></div>
              <div className="h-2 rounded-full bg-surface-muted"><div className="h-2 rounded-full bg-nexus" style={{ width: `${Math.max(0, Math.min(100, (v / g) * 100))}%` }} /></div></div>
          ))}
        </div>)}
      <p className="text-xs text-ink-faint">Gráficos, metas e central de pendências entram nas etapas 2 a 6, junto com os módulos que os alimentam.</p>
    </div>
  );
}
