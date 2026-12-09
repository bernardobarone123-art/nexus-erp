import { randomUUID } from "node:crypto";
import { stockEntrySchema, flatten } from "../validators";
import { dbError, fail, type Db, type Result } from "./types";

export type StockSummary = { on_hand: number; reserved: number; available: number };
export async function getStock(db: Db, productId: string): Promise<StockSummary> {
  const { data } = await db.from("product_stock").select("on_hand,reserved,available").eq("product_id", productId).maybeSingle();
  return { on_hand: Number(data?.on_hand ?? 0), reserved: Number(data?.reserved ?? 0), available: Number(data?.available ?? 0) };
}
export async function stockHistory(db: Db, productId: string, limit = 20) {
  const { data } = await db.from("stock_movements").select("id,kind,quantity,unit_cost,reason,source_type,at").eq("product_id", productId).order("at", { ascending: false }).limit(limit);
  return data ?? [];
}
/** Entrada ou ajuste manual no livro-razão (nunca edita/apaga: corrige com novo movimento). */
export async function addManualMovement(db: Db, productId: string, input: Record<string, unknown>): Promise<Result> {
  const p = stockEntrySchema.safeParse(input);
  if (!p.success) return fail("Corrija os campos destacados.", flatten(p.error));
  const d = p.data;
  if (d.quantity < 0) { // ajuste negativo não pode deixar o estoque abaixo de zero
    const s = await getStock(db, productId);
    if (s.on_hand + d.quantity < 0) return fail(`Ajuste deixaria o estoque negativo (atual: ${s.on_hand}).`, { quantity: "Maior que o estoque atual" });
  }
  const { error } = await db.from("stock_movements").insert({
    product_id: productId, kind: d.kind, quantity: d.quantity, unit_cost: d.unit_cost, reason: d.reason,
    source_type: "manual", source_id: randomUUID(), source_line_id: randomUUID(),
  });
  return error ? fail(dbError(error)) : { ok: true, data: undefined };
}
