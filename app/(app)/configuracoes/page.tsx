import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { getGoals, getSettings } from "@/lib/repo/admin";
import { MiniForm, inputClass } from "@/components/EntityForm";
import { goalsAction, settingsAction } from "../actions";

export const metadata = { title: "Configurações" };
export const dynamic = "force-dynamic";
export default async function Settings() {
  const db = supabaseServer(); const [s, g] = await Promise.all([getSettings(db), getGoals(db)]);
  const L = ({ t, children }: { t: string; children: React.ReactNode }) => <label className="block"><span className="mb-1 block text-xs font-medium text-ink-soft">{t}</span>{children}</label>;
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-bold text-nexus-dark">Configurações</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Link href="/fornecedores" className="card p-4 text-sm font-semibold text-nexus-deep">Fornecedores ›</Link>
        <Link href="/categorias" className="card p-4 text-sm font-semibold text-nexus-deep">Categorias ›</Link>
      </div>
      <section className="card space-y-3 p-4">
        <h2 className="font-display text-lg font-bold text-nexus-dark">Empresa e regras</h2>
        <MiniForm action={settingsAction} submitLabel="Salvar" className="space-y-3">
          {(e) => (<>
            <L t="Nome da empresa"><input name="company_name" defaultValue={s.company_name} className={inputClass} />{e?.company_name && <span className="text-xs text-alert">{e.company_name}</span>}</L>
            <L t="WhatsApp oficial (catálogo e documentos)"><input name="whatsapp" defaultValue={s.whatsapp} inputMode="tel" className={inputClass} />{e?.whatsapp && <span className="text-xs text-alert">{e.whatsapp}</span>}</L>
            <L t="Condições de garantia (texto dos termos — revise conforme a lei)"><textarea name="warranty_conditions" defaultValue={s.warranty_conditions} rows={4} className={inputClass} /></L>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="allow_negative_stock" defaultChecked={s.allow_negative_stock} /> Permitir vender com estoque insuficiente</label>
          </>)}
        </MiniForm>
      </section>
      <section className="card space-y-3 p-4">
        <h2 className="font-display text-lg font-bold text-nexus-dark">Metas do mês</h2>
        <MiniForm action={goalsAction} submitLabel="Salvar metas" className="space-y-3">
          {(e) => (<div className="grid grid-cols-3 gap-2">
            <L t="Faturamento (R$)"><input name="faturamento" defaultValue={g.faturamento || ""} inputMode="decimal" className={inputClass} />{e?.faturamento && <span className="text-xs text-alert">{e.faturamento}</span>}</L>
            <L t="Lucro (R$)"><input name="lucro" defaultValue={g.lucro || ""} inputMode="decimal" className={inputClass} /></L>
            <L t="Vendas (qtd.)"><input name="vendas" defaultValue={g.vendas || ""} inputMode="numeric" className={inputClass} />{e?.vendas && <span className="text-xs text-alert">{e.vendas}</span>}</L>
          </div>)}
        </MiniForm>
      </section>
    </div>
  );
}
