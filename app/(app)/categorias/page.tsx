import { supabaseServer } from "@/lib/supabase/server";
import { listCategories } from "@/lib/repo/admin";
import { MiniForm, inputClass } from "@/components/EntityForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { categoryAction, deleteCategoryAction } from "../actions";

export const metadata = { title: "Categorias" };
export const dynamic = "force-dynamic";
export default async function Categories({ searchParams }: { searchParams: { erro?: string } }) {
  const cats = await listCategories(supabaseServer());
  const group = (k: string) => cats.filter((c) => c.kind === k);
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-nexus-dark">Categorias</h1>
      {searchParams.erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{searchParams.erro}</p>}
      <section className="card p-4">
        <MiniForm action={categoryAction} submitLabel="Adicionar categoria">
          {(e) => (<div className="grid grid-cols-2 gap-2">
            <select name="kind" className={inputClass}><option value="product">Produto</option><option value="service">Serviço</option></select>
            <input name="position" inputMode="numeric" placeholder="Ordem" className={inputClass} />
            <div className="col-span-2"><input name="name" placeholder="Nome (ex.: Câmeras e monitoramento)" className={inputClass} />{e?.name && <span className="text-xs text-alert">{e.name}</span>}</div>
          </div>)}
        </MiniForm>
      </section>
      {(["product", "service"] as const).map((k) => (
        <section key={k} className="card divide-y divide-surface-line">
          <h2 className="px-4 py-3 font-display font-bold text-nexus-dark">{k === "product" ? "Produtos" : "Serviços"}</h2>
          {group(k).length === 0 && <p className="px-4 py-3 text-sm text-ink-soft">Nenhuma categoria.</p>}
          {group(k).map((c) => (<div key={c.id} className="flex items-center justify-between px-4 py-2.5 text-sm"><span>{c.name}</span>
            <ConfirmButton action={deleteCategoryAction.bind(null, c.id)} label="Remover" message="Remover categoria?" className="text-xs font-semibold text-alert" /></div>))}
        </section>
      ))}
    </div>
  );
}
