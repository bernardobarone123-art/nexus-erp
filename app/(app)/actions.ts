"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@/lib/supabase/server";
import { isEntityKey, ENTITIES } from "@/lib/entities";
import { addCustomerNote, saveEntity, softDeleteEntity } from "@/lib/repo/entities";
import { addManualMovement } from "@/lib/repo/stock";
import { createCategory, deleteCategory, saveGoals, saveSettings } from "@/lib/repo/admin";

export type FormState = { error?: string; fields?: Record<string, string>; ok?: boolean; message?: string };
const obj = (fd: FormData) => Object.fromEntries(Array.from(fd.entries()).filter(([, v]) => typeof v === "string"));
const out = (r: { ok: boolean; error?: string; fields?: Record<string, string> }, message?: string): FormState =>
  r.ok ? { ok: true, message } : { error: r.error, fields: r.fields };

export async function saveEntityAction(key: string, id: string | null, _: FormState, fd: FormData): Promise<FormState> {
  if (!isEntityKey(key)) return { error: "Cadastro desconhecido." };
  const r = await saveEntity(supabaseServer(), key, id, obj(fd));
  if (!r.ok) return out(r);
  revalidatePath(`/${key}`);
  redirect(key === "clientes" || key === "produtos" ? `/${key}/${r.data.id}?salvo=1` : `/${key}?salvo=1`);
}
export async function deleteEntityAction(key: string, id: string) {
  if (!isEntityKey(key)) return;
  const r = await softDeleteEntity(supabaseServer(), key, id);
  revalidatePath(`/${key}`);
  redirect(r.ok ? `/${key}?removido=1` : `/${key}/${id}?erro=${encodeURIComponent(r.error)}`);
}
export async function addNoteAction(customerId: string, _: FormState, fd: FormData): Promise<FormState> {
  const r = await addCustomerNote(supabaseServer(), customerId, String(fd.get("body") ?? ""));
  if (r.ok) revalidatePath(`/clientes/${customerId}`);
  return out(r, "Observação registrada.");
}
export async function stockAction(productId: string, _: FormState, fd: FormData): Promise<FormState> {
  const r = await addManualMovement(supabaseServer(), productId, obj(fd));
  if (r.ok) revalidatePath(`/produtos/${productId}`);
  return out(r, "Movimentação registrada.");
}
export async function categoryAction(_: FormState, fd: FormData): Promise<FormState> {
  const r = await createCategory(supabaseServer(), obj(fd));
  if (r.ok) revalidatePath("/categorias");
  return out(r, "Categoria criada.");
}
export async function deleteCategoryAction(id: string) {
  const r = await deleteCategory(supabaseServer(), id);
  revalidatePath("/categorias");
  if (!r.ok) redirect(`/categorias?erro=${encodeURIComponent(r.error)}`);
}
export async function settingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const r = await saveSettings(supabaseServer(), obj(fd));
  if (r.ok) revalidatePath("/configuracoes");
  return out(r, "Configurações salvas.");
}
export async function goalsAction(_: FormState, fd: FormData): Promise<FormState> {
  const r = await saveGoals(supabaseServer(), obj(fd));
  if (r.ok) { revalidatePath("/configuracoes"); revalidatePath("/dashboard"); }
  return out(r, "Metas salvas.");
}
export const entityLabel = (k: string) => (isEntityKey(k) ? ENTITIES[k].singular : "Registro");
