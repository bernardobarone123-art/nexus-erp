import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { supabaseServer } from "@/lib/supabase/server";
import { ENTITIES, isEntityKey } from "@/lib/entities";
import { listEntities } from "@/lib/repo/entities";
import { formatBRL } from "@/lib/money";

export const dynamic = "force-dynamic";
export default async function EntityList({ params, searchParams }: { params: { entity: string }; searchParams: { q?: string; inativos?: string; salvo?: string; removido?: string } }) {
  if (!isEntityKey(params.entity)) notFound();
  const c = ENTITIES[params.entity]; const db = supabaseServer();
  const r = await listEntities(db, c.key, { q: searchParams.q, includeInactive: searchParams.inativos === "1" });
  const rows = r.ok ? r.data : [];
  let stock: Record<string, number> = {};
  if (c.key === "produtos") { const { data } = await db.from("product_stock").select("product_id,available"); stock = Object.fromEntries((data ?? []).map((s) => [s.product_id, Number(s.available)])); }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-nexus-dark">{c.plural}</h1>
        <Link href={`/${c.key}/novo`} className="btn-primary"><Plus size={16} /> Novo</Link>
      </div>
      <form className="relative" role="search">
        <Search size={16} className="absolute left-3 top-3 text-ink-faint" />
        <input name="q" defaultValue={searchParams.q} placeholder={`Buscar ${c.plural.toLowerCase()}…`} className="w-full rounded-xl border border-surface-line bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-nexus" />
      </form>
      {searchParams.salvo && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-ok">Salvo com sucesso.</p>}
      {searchParams.removido && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-ok">Removido. O histórico foi preservado.</p>}
      {!r.ok && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{r.error}</p>}
      {c.hasStatus && <Link href={`?${new URLSearchParams({ ...(searchParams.q ? { q: searchParams.q } : {}), ...(searchParams.inativos === "1" ? {} : { inativos: "1" }) })}`} className="text-xs font-semibold text-nexus">{searchParams.inativos === "1" ? "Ocultar inativos" : "Mostrar inativos"}</Link>}
      <div className="card divide-y divide-surface-line">
        {rows.length === 0 && <p className="p-6 text-center text-sm text-ink-soft">{searchParams.q ? "Nada encontrado para esta busca." : `Nenhum registro ainda. Use “Novo” para cadastrar.`}</p>}
        {rows.map((row) => (
          <Link key={row.id} href={`/${c.key}/${row.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted">
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink">{row.name}{row.status === "inativo" && <span className="ml-2 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-faint">inativo</span>}</p>
              <p className="truncate text-xs text-ink-soft">{c.columns.slice(1).map((col) => (col.money ? formatBRL(row[col.name]) : row[col.name])).filter(Boolean).join(" · ")}{c.key === "produtos" && ` · estoque: ${stock[row.id] ?? 0}`}</p>
            </div>
            <span className="text-ink-faint">›</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
