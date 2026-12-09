import { ENTITIES, type EntityKey, type Opt } from "../entities";
import { customerSchema, supplierSchema, productSchema, serviceSchema, flatten } from "../validators";
import { dbError, fail, type Db, type Result } from "./types";

const SCHEMAS = { customers: customerSchema, suppliers: supplierSchema, products: productSchema, services: serviceSchema } as const;
export type Row = Record<string, any>;

export async function listEntities(db: Db, key: EntityKey, opts: { q?: string; includeInactive?: boolean; limit?: number } = {}): Promise<Result<Row[]>> {
  const c = ENTITIES[key];
  let query = db.from(c.table).select("*").is("deleted_at", null).order(c.orderBy).limit(opts.limit ?? 200);
  if (c.hasStatus && !opts.includeInactive) query = query.eq("status", "ativo");
  const q = (opts.q ?? "").trim().replace(/[,()%*]/g, " ");
  if (q) query = query.or(c.searchCols.map((col) => `${col}.ilike.%${q}%`).join(","));
  const { data, error } = await query;
  return error ? fail(dbError(error)) : { ok: true, data: data ?? [] };
}
export async function getEntity(db: Db, key: EntityKey, id: string): Promise<Result<Row | null>> {
  const { data, error } = await db.from(ENTITIES[key].table).select("*").eq("id", id).is("deleted_at", null).maybeSingle();
  return error ? fail(dbError(error)) : { ok: true, data };
}
/** Cria (id=null) ou atualiza. Valida no servidor com Zod; erros de campo voltam para o formulário. */
export async function saveEntity(db: Db, key: EntityKey, id: string | null, input: Record<string, unknown>): Promise<Result<{ id: string }>> {
  const c = ENTITIES[key];
  const parsed = SCHEMAS[c.table].safeParse(input);
  if (!parsed.success) return fail("Corrija os campos destacados.", flatten(parsed.error));
  const values = parsed.data as Row;
  const q = id ? db.from(c.table).update(values).eq("id", id).is("deleted_at", null) : db.from(c.table).insert(values);
  const { data, error } = await q.select("id").maybeSingle();
  if (error) return fail(dbError(error, c.uniqueDocMsg), error.code === "23505" ? { [c.table === "products" ? "sku" : "doc_number"]: c.uniqueDocMsg ?? "Valor já cadastrado" } : undefined);
  if (!data) return fail("Registro não encontrado (pode ter sido removido).");
  return { ok: true, data: { id: data.id } };
}
/** Exclusão segura: marca deleted_at. Histórico, vendas e documentos continuam vinculados. */
export async function softDeleteEntity(db: Db, key: EntityKey, id: string): Promise<Result> {
  const { data, error } = await db.from(ENTITIES[key].table).update({ deleted_at: new Date().toISOString() }).eq("id", id).is("deleted_at", null).select("id");
  if (error) return fail(dbError(error));
  return data?.length ? { ok: true, data: undefined } : fail("Registro não encontrado.");
}
export async function loadOptions(db: Db): Promise<Record<string, Opt[]>> {
  const [o, pc, sc, s] = await Promise.all([
    db.from("customer_origins").select("id,name").eq("active", true).order("name"),
    db.from("categories").select("id,name").eq("kind", "product").order("position").order("name"),
    db.from("categories").select("id,name").eq("kind", "service").order("position").order("name"),
    db.from("suppliers").select("id,name").is("deleted_at", null).order("name"),
  ]);
  const m = (r: { data: { id: string; name: string }[] | null }) => (r.data ?? []).map((x) => ({ value: x.id, label: x.name }));
  return { origins: m(o), productCategories: m(pc), serviceCategories: m(sc), suppliers: m(s) };
}

/** Linha do tempo do cliente: tudo que está vinculado a ele nos outros módulos. */
export type TimelineItem = { at: string; kind: string; title: string; detail?: string };
export async function customerTimeline(db: Db, customerId: string): Promise<Result<TimelineItem[]>> {
  const [sales, quotes, wos, warr, orders, notes, docs] = await Promise.all([
    db.from("sales").select("number,total,status,created_at").eq("customer_id", customerId),
    db.from("quotes").select("number,total,status,created_at").eq("customer_id", customerId).is("deleted_at", null),
    db.from("work_orders").select("number,status,equipment,entered_at").eq("customer_id", customerId).is("deleted_at", null),
    db.from("warranties").select("description,ends_on,status,created_at").eq("customer_id", customerId),
    db.from("orders").select("number,product_description,status,created_at").eq("customer_id", customerId).is("deleted_at", null),
    db.from("customer_notes").select("body,created_at").eq("customer_id", customerId),
    db.from("documents").select("doc_type,number,generated_at").eq("customer_id", customerId),
  ]);
  const err = [sales, quotes, wos, warr, orders, notes, docs].find((r) => r.error)?.error;
  if (err) return fail(dbError(err));
  const brl = (v: number) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const items: TimelineItem[] = [
    ...(sales.data ?? []).map((r) => ({ at: r.created_at, kind: "Venda", title: r.number, detail: `${brl(r.total)} · ${r.status}` })),
    ...(quotes.data ?? []).map((r) => ({ at: r.created_at, kind: "Orçamento", title: r.number, detail: `${brl(r.total)} · ${r.status}` })),
    ...(wos.data ?? []).map((r) => ({ at: r.entered_at, kind: "O.S.", title: r.number, detail: `${r.equipment ?? ""} · ${r.status}` })),
    ...(warr.data ?? []).map((r) => ({ at: r.created_at, kind: "Garantia", title: r.description, detail: `até ${r.ends_on} · ${r.status}` })),
    ...(orders.data ?? []).map((r) => ({ at: r.created_at, kind: "Encomenda", title: r.number, detail: `${r.product_description} · ${r.status}` })),
    ...(notes.data ?? []).map((r) => ({ at: r.created_at, kind: "Observação", title: r.body })),
    ...(docs.data ?? []).map((r) => ({ at: r.generated_at, kind: "Documento", title: `${r.doc_type} ${r.number ?? ""}`.trim() })),
  ];
  items.sort((a, b) => (a.at < b.at ? 1 : -1));
  return { ok: true, data: items };
}
export async function addCustomerNote(db: Db, customerId: string, body: string): Promise<Result> {
  const text = body.trim(); if (!text) return fail("Escreva a observação.");
  const { error } = await db.from("customer_notes").insert({ customer_id: customerId, body: text });
  return error ? fail(dbError(error)) : { ok: true, data: undefined };
}
