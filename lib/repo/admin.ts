import { categorySchema, settingsSchema, goalsSchema, flatten } from "../validators";
import { slugify } from "../parse";
import { dbError, fail, type Db, type Result } from "./types";

export async function listCategories(db: Db) {
  const { data } = await db.from("categories").select("id,kind,name,slug,position,published").order("kind").order("position").order("name");
  return data ?? [];
}
export async function createCategory(db: Db, input: Record<string, unknown>): Promise<Result> {
  const p = categorySchema.safeParse(input);
  if (!p.success) return fail("Corrija os campos.", flatten(p.error));
  const { error } = await db.from("categories").insert({ ...p.data, slug: slugify(p.data.name) });
  return error ? fail(dbError(error, "Já existe uma categoria com este nome.")) : { ok: true, data: undefined };
}
export async function deleteCategory(db: Db, id: string): Promise<Result> {
  const { error } = await db.from("categories").delete().eq("id", id);
  return error ? fail(error.code === "23503" ? "Categoria em uso por produtos/serviços. Remova o vínculo antes." : dbError(error)) : { ok: true, data: undefined };
}
export async function getSettings(db: Db) {
  const { data } = await db.from("settings").select("key,value");
  const m = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return {
    company_name: (m.company?.name as string) ?? "Nexus Connect", whatsapp: (m.company?.whatsapp as string) ?? "",
    warranty_conditions: (m.warranty_conditions as string) ?? "", allow_negative_stock: m.allow_negative_stock === true || m.allow_negative_stock === "true",
  };
}
export async function saveSettings(db: Db, input: Record<string, unknown>): Promise<Result> {
  const p = settingsSchema.safeParse(input);
  if (!p.success) return fail("Corrija os campos.", flatten(p.error));
  const d = p.data;
  const { data: cur } = await db.from("settings").select("value").eq("key", "company").maybeSingle();
  const rows = [
    { key: "company", value: { ...(cur?.value ?? {}), name: d.company_name, whatsapp: d.whatsapp ?? "" } },
    { key: "warranty_conditions", value: d.warranty_conditions ?? "" },
    { key: "allow_negative_stock", value: d.allow_negative_stock },
  ];
  const { error } = await db.from("settings").upsert(rows, { onConflict: "key" });
  return error ? fail(dbError(error)) : { ok: true, data: undefined };
}
export const monthStart = (d = new Date()) => { const l = new Date(d.getTime() - 4 * 3600_000); return `${l.getUTCFullYear()}-${String(l.getUTCMonth() + 1).padStart(2, "0")}-01`; };
export async function getGoals(db: Db, month = monthStart()) {
  const { data } = await db.from("goals").select("metric,target").eq("month", month);
  const m = Object.fromEntries((data ?? []).map((r) => [r.metric, Number(r.target)]));
  return { faturamento: m.faturamento ?? 0, lucro: m.lucro ?? 0, vendas: m.vendas ?? 0 };
}
export async function saveGoals(db: Db, input: Record<string, unknown>, month = monthStart()): Promise<Result> {
  const p = goalsSchema.safeParse(input);
  if (!p.success) return fail("Corrija os campos.", flatten(p.error));
  const rows = (["faturamento", "lucro", "vendas"] as const).map((metric) => ({ month, metric, target: p.data[metric] }));
  const { error } = await db.from("goals").upsert(rows, { onConflict: "month,metric" });
  return error ? fail(dbError(error)) : { ok: true, data: undefined };
}
