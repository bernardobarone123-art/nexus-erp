import { supabaseServer } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/money";
import { inputClass } from "@/components/inputClass";
import { VendasForm, type Item } from "@/components/VendasForm";
import { DocActions } from "@/components/DocumentoAcoes";
import Link from "next/link";
import { approveAction, cancelAction, receiveAction } from "@/components/vendasActions";

export default async function VendasPage({ searchParams }: { searchParams: { ok?: string; erro?: string; doc?: string } }) {
  if (searchParams.doc) return <Documento id={searchParams.doc} />;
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
            {v.status !== "cancelada" && <Link href={`/vendas?doc=${v.id}`} className="mt-2 inline-block rounded-lg border border-nexus px-3 py-2 text-sm font-semibold text-nexus">PDF / WhatsApp</Link>}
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

async function Documento({ id }: { id: string }) {
  const sb = supabaseServer();
  const [{ data }, cfg] = await Promise.all([
    sb.from("sales").select("number, status, subtotal, discount, total, notes, created_at, customers(name, whatsapp, phone), sale_items(description, quantity, unit_price, total)").eq("id", id).maybeSingle(),
    sb.from("settings").select("key, value"),
  ]);
  const v = data as any;
  if (!v) return <p>Documento não encontrado. <Link href="/vendas" className="text-nexus">Voltar</Link></p>;
  const set = Object.fromEntries((cfg.data ?? []).map((r) => [r.key, r.value])) as any;
  const company = set.company?.name || "Nexus Connect";
  const phone = set.company?.whatsapp || "(95) 99144-7183";
  const title = v.status === "rascunho" ? "Orçamento" : v.status === "finalizada" ? "Comprovante de venda" : "Venda cancelada";
  const date = new Date(v.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Boa_Vista" });
  const lines = v.sale_items.map((i: any) => `• ${Number(i.quantity)}x ${i.description}: ${formatBRL(Number(i.total))}`);
  const text = [`*${company}* - ${title} ${v.number}`, `Cliente: ${v.customers.name}`, "", ...lines, "", ...(Number(v.discount) ? [`Desconto: ${formatBRL(Number(v.discount))}`] : []), `*Total: ${formatBRL(Number(v.total))}*`].join("\n");
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Link href="/vendas" className="text-sm text-nexus print:hidden">← Voltar</Link>
      <DocActions whatsapp={v.customers.whatsapp || v.customers.phone || ""} text={text} />
      <article className="rounded-2xl bg-white p-5 text-sm text-black">
        <div className="flex justify-between gap-3 border-b-4 border-nexus pb-3">
          <div><p className="text-xl font-bold">{company}</p><p>WhatsApp {phone}</p></div>
          <div className="text-right"><p className="font-bold">{title}</p><p>{v.number}</p><p>{date}</p></div>
        </div>
        <p className="mt-3"><b>Cliente:</b> {v.customers.name} {v.customers.whatsapp}</p>
        <table className="mt-3 w-full">
          <thead><tr className="border-b text-left"><th>Item</th><th className="text-right">Qtd</th><th className="text-right">Unit.</th><th className="text-right">Total</th></tr></thead>
          <tbody>{v.sale_items.map((i: any, n: number) => <tr key={n} className="border-b"><td className="py-1">{i.description}</td><td className="text-right">{Number(i.quantity)}</td><td className="text-right">{formatBRL(Number(i.unit_price))}</td><td className="text-right">{formatBRL(Number(i.total))}</td></tr>)}</tbody>
        </table>
        {Number(v.discount) > 0 && <p className="mt-2 text-right">Desconto: {formatBRL(Number(v.discount))}</p>}
        <p className="mt-1 text-right text-lg font-bold">Total: {formatBRL(Number(v.total))}</p>
        {v.notes && <p className="mt-3 whitespace-pre-line"><b>Observações:</b> {v.notes}</p>}
        {set.warranty_conditions && <p className="mt-3 whitespace-pre-line text-xs"><b>Garantia:</b> {set.warranty_conditions}</p>}
        <div className="mt-12 grid grid-cols-2 gap-8 text-center text-xs"><p className="border-t border-black pt-1">{company}</p><p className="border-t border-black pt-1">Cliente</p></div>
      </article>
    </div>
  );
}
