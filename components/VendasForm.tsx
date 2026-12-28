"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { createSaleAction } from "@/components/vendasActions";
import { inputClass } from "@/components/inputClass";

export type Item = { kind: "s" | "p"; id: string; name: string; price: number; cost: number };
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function Buttons() {
  const { pending } = useFormStatus();
  return (
    <div className="grid grid-cols-2 gap-2">
      <button name="mode" value="orcamento" disabled={pending} className="rounded-xl border border-nexus py-3 text-sm font-semibold text-nexus">Salvar orçamento</button>
      <button name="mode" value="venda" disabled={pending} className="rounded-xl bg-nexus py-3 text-sm font-semibold text-white">{pending ? "Salvando…" : "Finalizar venda"}</button>
    </div>
  );
}

export function VendasForm({ customers, catalog }: { customers: { id: string; name: string }[]; catalog: Item[] }) {
  const [rows, setRows] = useState<(Item & { qty: number })[]>([]);
  const [customer, setCustomer] = useState("");
  const [discount, setDiscount] = useState("");
  const total = rows.reduce((a, r) => a + r.qty * r.price, 0) - Number(discount || 0);
  const edit = (i: number, k: "qty" | "price", v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: Number(v) } : r)));
  return (
    <form action={createSaleAction} className="space-y-3 rounded-2xl border border-surface-line bg-white p-4">
      <input type="hidden" name="items" value={JSON.stringify(rows)} />
      <select name="customer_id" value={customer} onChange={(e) => setCustomer(e.target.value)} className={inputClass} aria-label="Cliente">
        <option value="">+ Novo cliente</option>
        {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {!customer && (
        <div className="grid gap-2 sm:grid-cols-2">
          <input name="new_name" placeholder="Nome do cliente" className={inputClass} />
          <input name="new_whatsapp" placeholder="WhatsApp com DDD" inputMode="tel" className={inputClass} />
        </div>
      )}
      <select value="" aria-label="Adicionar item" className={inputClass} onChange={(e) => { const c = catalog.find((x) => x.id === e.target.value); if (c) setRows([...rows, { ...c, qty: 1 }]); }}>
        <option value="">Adicionar serviço ou produto…</option>
        {catalog.map((c) => <option key={c.id} value={c.id}>{c.name} · {brl(c.price)}</option>)}
      </select>
      {rows.map((r, i) => (
        <div key={i} className="rounded-xl border border-surface-line p-2">
          <div className="flex justify-between gap-2 text-sm font-semibold"><span>{r.name}</span><button type="button" className="text-alert" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remover</button></div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <label className="text-xs">Quantidade<input type="number" min="1" step="1" value={r.qty} onChange={(e) => edit(i, "qty", e.target.value)} className={inputClass} /></label>
            <label className="text-xs">Preço<input type="number" min="0" step="0.01" value={r.price} onChange={(e) => edit(i, "price", e.target.value)} className={inputClass} /></label>
          </div>
        </div>
      ))}
      <input name="discount" type="number" min="0" step="0.01" placeholder="Desconto em R$" value={discount} onChange={(e) => setDiscount(e.target.value)} className={inputClass} />
      {Number(discount) > 0 && <input name="discount_reason" placeholder="Motivo do desconto" className={inputClass} />}
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">Já pagou?<select name="paid" className={inputClass}><option value="sim">Sim</option><option value="nao">Não, a receber</option></select></label>
        <label className="text-xs">Forma<select name="method" className={inputClass}><option value="pix">Pix</option><option value="dinheiro">Dinheiro</option><option value="debito">Débito</option><option value="credito">Crédito</option></select></label>
      </div>
      <label className="block text-xs">Vencimento, se for a receber<input name="due" type="date" className={inputClass} /></label>
      <textarea name="notes" placeholder="Observações" className={inputClass} />
      <p className="text-right text-xl font-bold">Total {brl(total)}</p>
      <Buttons />
    </form>
  );
}
