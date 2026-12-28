"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (v: unknown) => Math.round(Number(v || 0) * 100) / 100;
function back(msg: string, erro = false): never {
  revalidatePath("/vendas");
  revalidatePath("/dashboard");
  redirect(`/vendas?${erro ? "erro" : "ok"}=${encodeURIComponent(msg)}`);
}

async function receive(saleId: string, receivableId: string, amount: number, method: string) {
  return supabaseServer().from("payments").insert({
    direction: "in", method, amount, status: "confirmado", paid_at: new Date().toISOString(),
    sale_id: saleId, receivable_id: receivableId,
    idempotency_key: `${receivableId}:${amount}:${Math.floor(Date.now() / 60000)}`,
  });
}

async function finalize(saleId: string, due: string, paid: boolean, method: string) {
  const sb = supabaseServer();
  const { error } = await sb.rpc("finalize_sale", { p_sale: saleId, p_due: due || null });
  if (error) back(`Ficou salvo como orçamento. ${error.message}`, true);
  if (!paid) return;
  const { data: r } = await sb.from("receivables").select("id, amount").eq("sale_id", saleId).eq("status", "aberto").maybeSingle();
  if (!r) return;
  const p = await receive(saleId, r.id, Number(r.amount), method);
  if (p.error) back("Venda finalizada, mas o recebimento não foi registrado. Toque em Receber.", true);
}

export async function createSaleAction(fd: FormData) {
  const sb = supabaseServer();
  let items: { kind: string; id: string; name: string; qty: number; price: number; cost: number }[] = [];
  try { items = JSON.parse(s(fd, "items")); } catch {}
  items = items.filter((i) => i.name && i.qty > 0 && i.price >= 0);
  if (!items.length) back("Adicione pelo menos um item.", true);
  const sub = num(items.reduce((a, i) => a + num(i.qty * i.price), 0));
  const discount = num(s(fd, "discount"));
  if (discount < 0 || discount > sub) back("Desconto inválido.", true);

  let customer = s(fd, "customer_id");
  if (!customer) {
    const name = s(fd, "new_name");
    if (!name) back("Escolha um cliente ou digite o nome do novo.", true);
    const c = await sb.from("customers").insert({ name, whatsapp: s(fd, "new_whatsapp") || null }).select("id").single();
    if (c.error) back("Não foi possível cadastrar o cliente.", true);
    customer = c.data!.id;
  }

  const sale = await sb.from("sales").insert({
    customer_id: customer, subtotal: sub, discount, discount_reason: discount ? s(fd, "discount_reason") || "Desconto comercial" : null,
    total: num(sub - discount), notes: s(fd, "notes") || null,
  }).select("id").single();
  if (sale.error) back("Não foi possível salvar a venda.", true);
  const id = sale.data!.id as string;

  const ins = await sb.from("sale_items").insert(items.map((i) => ({
    sale_id: id, description: i.name, quantity: i.qty, unit_price: num(i.price), unit_cost: num(i.cost),
    product_id: i.kind === "p" ? i.id : null, service_id: i.kind === "s" ? i.id : null,
  })));
  if (ins.error) {
    await sb.from("sales").delete().eq("id", id);
    back("Não foi possível salvar os itens.", true);
  }
  if (s(fd, "mode") === "orcamento") back("Orçamento salvo.");
  await finalize(id, s(fd, "due"), s(fd, "paid") === "sim", s(fd, "method") || "pix");
  back("Venda finalizada.");
}

export async function approveAction(id: string) {
  await finalize(id, "", false, "pix");
  back("Orçamento aprovado e venda finalizada.");
}

export async function receiveAction(saleId: string, receivableId: string, fd: FormData) {
  const amount = num(s(fd, "amount"));
  const { data: r } = await supabaseServer().from("receivables").select("amount, paid_amount").eq("id", receivableId).single();
  if (!r || amount <= 0 || amount > num(Number(r.amount) - Number(r.paid_amount))) back("Valor inválido para este saldo.", true);
  const p = await receive(saleId, receivableId, amount, s(fd, "method") || "pix");
  if (p.error) back("Não foi possível registrar. Confira se já não foi lançado.", true);
  back("Recebimento registrado.");
}

export async function cancelAction(id: string, fd: FormData) {
  const reason = s(fd, "reason");
  if (!reason) back("Informe o motivo do cancelamento.", true);
  const { error } = await supabaseServer().rpc("cancel_sale", { p_sale: id, p_reason: reason });
  if (error) back(error.message, true);
  back("Cancelado.");
}
