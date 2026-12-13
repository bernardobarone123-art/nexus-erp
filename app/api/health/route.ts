import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { noStoreFetch } from "@/lib/no-store-fetch";

export const dynamic = "force-dynamic";
/**
 * Diagnóstico público e seguro: só devolve verdadeiro/falso (nenhum valor de configuração).
 * "db" confirma que o Supabase responde E que as migrações foram aplicadas (lê a view pública do catálogo).
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  let detail: string | null = null;
  const checks = { owner_email: Boolean((process.env.OWNER_EMAIL ?? "").trim()), supabase_env: Boolean(url && key), db: false, migrations: false };
  if (url && key) {
    try {
      const { error } = await createClient(url, key, { auth: { persistSession: false }, global: { fetch: noStoreFetch } }).from("public_catalog_items").select("slug", { head: true, count: "exact" }).limit(1);
      detail = error ? `${error.code || "sem-codigo"}: ${String(error.message).slice(0, 80)}` : null;
      checks.db = !error || Boolean(error.code); // código de erro do Postgres/PostgREST = o banco respondeu; falha de rede não tem código
      checks.migrations = !error;
    } catch (e) { detail = `excecao: ${String((e as Error)?.message ?? e).slice(0, 80)}`; }
  }
  const ok = Object.values(checks).every(Boolean);
  return NextResponse.json({ ok, checks, detail }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
