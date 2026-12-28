import { supabaseServer } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/money";
import { inputClass } from "@/components/inputClass";
import { VendasForm, type Item } from "@/components/VendasForm";
import { approveAction, cancelAction, receiveAction } from "@/components/vendasActions";

export default async function VendasPage({ searchParams }: { searchParams: { ok?: string; erro?: string } }) {
  const sb = supabaseServer();
  const [c, sv, pr, sales] = await Promise.all([
    sb.from("customers").select("id, name").is("deleted_at", null).order("name"),
    sb.from("services").select("id, name, reference_price, estimated_cost").is("deleted_at", null).eq("status", "ativo").order("name"),
    sb.from("products").select("id, name, price, cost").is("deleted_at", null).eq("status", "ativo").order("name"),
    sb.from("sales").select("id, number, status, total, created_at, customers(name), sale_items(description, quantity), receivables(id, amount, paid_amount, status)").order("created_at", { ascending: false }).limit(50),
  ]);
  const catalog: Item[] = [
    ...(sv.data ?? []).map((x) => ({ kind: "s" as const, id: x.id, name: x.name, price: Number(x.reference_price), cost: Number(x.estimated_cost ?? 0) })),
    ...(pr.data ?? []).map((x) => ({ kind: "p" as const, id: x.id, name: x.name, price: Number(x.price), cost: Number(x.cost) })),
  ];
  const label: Record<string, string> = { rascunho: "Orçamento", finalizada: "Venda", cancelada: "Cancelada" };
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Vendas e orçamentos</h1>
      {searchParams.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-ok">{searchParams.ok}</p>}
      {searchParams.erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{searchParams.erro}</p>}
      <VendasForm key={searchParams.ok ?? "f"} customers={c.data ?? []} catalog={catalog} />
      {sales.error && <p role="alert" className="text-sm text-alert">Não foi possível carregar as vendas.</p>}
      {(sales.data ?? []).map((v: any) => {
        const open = (v.receivables ?? []).find((r: any) => r.status === "aberto" || r.status === "parcial");
        const due = open ? Math.round((Number(open.amount) - Number(open.paid_amount)) * 100) / 100 : 0;
        return (
          <div key={v.id} className="rounded-2xl border border-surface-line bg-white p-4">
            <div className="flex justify-between gap-2 font-semibold"><span>{v.customers?.name}</span><span>{formatBRL(Number(v.total))}</span></div>
            <p className="text-xs text-ink-soft">{label[v.status]} {v.number} · {new Date(v.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Boa_Vista" })}{due > 0 ? ` · a receber ${formatBRL(due)}` : ""}</p>
            <p className="text-sm">{(v.sale_items ?? []).map((i: any) => `${Number(i.quantity)}x ${i.description}`).join(", ")}</p>
            {v.status === "rascunho" && <form action={approveAction.bind(null, v.id)} className="mt-2"><button className="rounded-lg bg-nexus px-3 py-2 text-sm font-semibold text-white">Aprovar e finalizar</button></form>}
            {due > 0 && (
              <form action={receiveAction.bind(null, v.id, open.id)} className="mt-2 flex gap-2">
                <input name="amount" type="number" step="0.01" defaultValue={due} aria-label="Valor recebido" className={inputClass} />
                <select name="method" aria-label="Forma" className={inputClass}><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="debito">Débito</option><option value="credito">Crédito</option></select>
                <button className="rounded-lg border border-nexus px-3 text-sm font-semibold text-nexus">Receber</button>
              </form>
            )}
            {v.status !== "cancelada" && (
              <details className="mt-2 text-sm"><summary className="text-ink-soft">Cancelar</summary>
                <form action={cancelAction.bind(null, v.id)} className="mt-1 flex gap-2"><input name="reason" required placeholder="Motivo" className={inputClass} /><button className="rounded-lg border border-surface-line px-3 text-alert">Confirmar</button></form>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}
