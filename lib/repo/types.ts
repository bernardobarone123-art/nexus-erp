import type { SupabaseClient } from "@supabase/supabase-js";
export type Db = SupabaseClient;
export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string; fields?: Record<string, string> };
export const fail = (error: string, fields?: Record<string, string>): { ok: false; error: string; fields?: Record<string, string> } => ({ ok: false, error, fields });
/** Traduz erros do Postgres para mensagens claras. */
export function dbError(e: { code?: string; message: string; details?: string }, uniqueMsg?: string): string {
  if (e.code === "23505") return uniqueMsg ?? "Já existe um registro com estes dados.";
  if (e.code === "23503") return "Este registro está em uso por outros módulos e não pode ser removido.";
  if (e.code === "42501") return "Sem permissão para esta operação.";
  if (e.code === "23514") return "Algum valor está fora do permitido.";
  return `Erro no banco de dados: ${e.message}`;
}
