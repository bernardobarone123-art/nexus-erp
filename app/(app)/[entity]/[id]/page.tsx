import { notFound } from "next/navigation";
import { MapPin, MessageCircle, Navigation } from "lucide-react";
import { supabaseServer } from "@/lib/supabase/server";
import { ENTITIES, isEntityKey } from "@/lib/entities";
import { customerTimeline, getEntity, loadOptions } from "@/lib/repo/entities";
import { getStock, stockHistory } from "@/lib/repo/stock";
import { mapsNavigateUrl, mapsSearchUrl, whatsappUrl } from "@/lib/maps";
import { formatBRL } from "@/lib/money";
import { EntityForm, MiniForm, inputClass } from "@/components/EntityForm";
import { ConfirmButton } from "@/components/ConfirmButton";
import { addNoteAction, deleteEntityAction, saveEntityAction, stockAction } from "../../actions";

export const dynamic = "force-dynamic";
const fmt = (d: string) => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Boa_Vista" });

export default async function Detail({ params, searchParams }: { params: { entity: string; id: string }; searchParams: { salvo?: string; erro?: string } }) {
  if (!isEntityKey(params.entity) || !/^[0-9a-f-]{36}$/.test(params.id)) notFound();
  const c = ENTITIES[params.entity]; const db = supabaseServer();
  const [r, options] = await Promise.all([getEntity(db, c.key, params.id), loadOptions(db)]);
  if (!r.ok || !r.data) notFound();
  const row = r.data;
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-nexus-dark">{row.name}</h1>
        <ConfirmButton action={deleteEntityAction.bind(null, c.key, row.id)} label="Excluir" message={`Excluir ${c.singular.toLowerCase()}? O histórico (vendas, O.S., documentos) é preservado.`} />
      </div>
      {searchParams.salvo && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-ok">Salvo com sucesso.</p>}
      {searchParams.erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{searchParams.erro}</p>}

      {(c.key === "clientes" || c.key === "fornecedores") && (
        <div className="flex flex-wrap gap-2">
          {whatsappUrl(row.whatsapp) && <a className="btn-ghost" href={whatsappUrl(row.whatsapp)!} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>}
          {mapsSearchUrl(row) && <a className="btn-ghost" href={mapsSearchUrl(row)!} target="_blank" rel="noreferrer"><MapPin size={16} /> Ver no mapa</a>}
          {mapsNavigateUrl(row) && <a className="btn-ghost" href={mapsNavigateUrl(row)!} target="_blank" rel="noreferrer"><Navigation size={16} /> Navegar até aqui</a>}
        </div>
      )}
      {c.key === "produtos" && <ProductStock db={db} id={row.id} min={Number(row.stock_min)} cost={Number(row.cost)} price={Number(row.price)} />}

      <EntityForm action={saveEntityAction.bind(null, c.key, row.id)} fields={c.fields} options={options} values={row} submitLabel="Salvar alterações" cancelHref={`/${c.key}`} />
      {c.key === "clientes" && <Timeline db={db} id={row.id} />}
    </div>
  );
}

async function Timeline({ db, id }: { db: ReturnType<typeof supabaseServer>; id: string }) {
  const t = await customerTimeline(db, id); const items = t.ok ? t.data : [];
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-display text-lg font-bold text-nexus-dark">Histórico do cliente</h2>
      <MiniForm action={addNoteAction.bind(null, id)} submitLabel="Registrar observação">{() => <textarea name="body" rows={2} placeholder="Conversa, combinado, preferência…" className={inputClass} />}</MiniForm>
      <ol className="divide-y divide-surface-line">
        {items.length === 0 && <li className="py-3 text-sm text-ink-soft">Ainda sem vendas, orçamentos, O.S. ou observações.</li>}
        {items.map((i, n) => (
          <li key={n} className="py-2.5 text-sm"><span className="mr-2 rounded bg-nexus-mist px-1.5 py-0.5 text-[10px] font-bold uppercase text-nexus-deep">{i.kind}</span><span className="font-medium">{i.title}</span>
            {i.detail && <span className="text-ink-soft"> · {i.detail}</span>}<span className="block text-xs text-ink-faint">{fmt(i.at)}</span></li>
        ))}
      </ol>
    </section>
  );
}

async function ProductStock({ db, id, min, cost, price }: { db: ReturnType<typeof supabaseServer>; id: string; min: number; cost: number; price: number }) {
  const [s, hist] = await Promise.all([getStock(db, id), stockHistory(db, id)]);
  const low = min > 0 && s.available <= min; const margin = price > 0 ? ((price - cost) / price) * 100 : null;
  return (
    <section className="card space-y-3 p-4">
      <div className="grid grid-cols-4 gap-3 text-center">
        <Stat label="Em estoque" value={String(s.on_hand)} /><Stat label="Reservado" value={String(s.reserved)} />
        <Stat label="Disponível" value={String(s.available)} tone={low ? "alert" : undefined} />
        <Stat label="Margem" value={margin === null ? "—" : `${margin.toFixed(0)}%`} />
      </div>
      {low && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">Estoque baixo (mínimo {min}).</p>}
      <h3 className="text-sm font-bold text-nexus-dark">Movimentar estoque</h3>
      <MiniForm action={stockAction.bind(null, id)} submitLabel="Registrar movimentação" className="space-y-2">
        {(e) => (<div className="grid grid-cols-2 gap-2">
          <select name="kind" className={inputClass}><option value="entrada">Entrada</option><option value="ajuste">Ajuste (+ ou −)</option></select>
          <div><input name="quantity" inputMode="decimal" placeholder="Quantidade" className={inputClass} />{e?.quantity && <span className="text-xs text-alert">{e.quantity}</span>}</div>
          <input name="unit_cost" inputMode="decimal" placeholder="Custo unitário (opcional)" className={inputClass} />
          <div><input name="reason" placeholder="Motivo / observação" className={inputClass} />{e?.reason && <span className="text-xs text-alert">{e.reason}</span>}</div>
        </div>)}
      </MiniForm>
      <ul className="divide-y divide-surface-line text-sm">
        {hist.map((m) => (<li key={m.id} className="flex justify-between py-1.5"><span>{m.kind}{m.reason ? ` · ${m.reason}` : ""}<span className="block text-xs text-ink-faint">{fmt(m.at)}{m.unit_cost ? ` · ${formatBRL(m.unit_cost)}` : ""}</span></span>
          <b className={Number(m.quantity) < 0 ? "text-alert" : "text-ok"}>{Number(m.quantity) > 0 ? "+" : ""}{Number(m.quantity)}</b></li>))}
      </ul>
    </section>
  );
}
const Stat = ({ label, value, tone }: { label: string; value: string; tone?: "alert" }) => (
  <div><p className="text-[11px] text-ink-soft">{label}</p><p className={`font-display text-xl font-bold ${tone === "alert" ? "text-alert" : "text-nexus-dark"}`}>{value}</p></div>
);
