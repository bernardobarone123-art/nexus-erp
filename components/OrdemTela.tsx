import Link from "next/link";
import { supabaseServer } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/money";
import { inputClass } from "@/components/inputClass";
import { DocActions } from "@/components/DocumentoAcoes";
import { createOsAction, updateOsAction } from "@/components/ordemActions";

const STATUS: Record<string, string> = { aberta: "Aberta", agendada: "Agendada", em_execucao: "Em execução", aguardando_aprovacao: "Aguardando aprovação", aguardando_peca: "Aguardando peça", aguardando_cliente: "Aguardando cliente", concluida: "Concluída", cancelada: "Cancelada" };
const FIELDS: [string, string][] = [["service_address", "Endereço do atendimento"], ["equipment", "Equipamento"], ["brand", "Marca"], ["model", "Modelo"], ["serial_number", "Número de série"], ["accessories", "Acessórios recebidos"], ["physical_condition", "Estado de conservação"], ["reported_issue", "Relato do cliente"], ["requested_service", "Serviço solicitado"], ["initial_diagnosis", "Diagnóstico"], ["responsible", "Técnico responsável"], ["notes", "Observações"]];
const day = (d: string) => new Date(d).toLocaleDateString("pt-BR", { timeZone: "America/Boa_Vista" });

export default async function OsPage({ searchParams }: { searchParams: { ok?: string; erro?: string; doc?: string } }) {
  if (searchParams.doc) return <Documento id={searchParams.doc} />;
  const sb = supabaseServer();
  const [c, list] = await Promise.all([
    sb.from("customers").select("id, name").is("deleted_at", null).order("name"),
    sb.from("work_orders").select("id, number, status, equipment, requested_service, initial_diagnosis, charged_amount, entered_at, customers(name)").is("deleted_at", null).order("entered_at", { ascending: false }).limit(50),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Ordens de serviço</h1>
      {searchParams.ok && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-ok">{searchParams.ok}</p>}
      {searchParams.erro && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{searchParams.erro}</p>}
      <details className="rounded-2xl border border-surface-line bg-white p-4">
        <summary className="cursor-pointer font-semibold text-nexus">+ Nova OS</summary>
        <form action={createOsAction} key={searchParams.ok ?? "f"} className="mt-3 space-y-2">
          <select name="customer_id" className={inputClass} aria-label="Cliente"><option value="">+ Novo cliente (preencha abaixo)</option>{(c.data ?? []).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          <input name="new_name" placeholder="Nome do novo cliente" className={inputClass} />
          <input name="new_whatsapp" placeholder="WhatsApp com DDD" inputMode="tel" className={inputClass} />
          {FIELDS.map(([k, l]) => <input key={k} name={k} placeholder={l} className={inputClass} />)}
          <input name="charged_amount" type="number" min="0" step="0.01" placeholder="Valor do serviço (R$)" className={inputClass} />
          <button className="w-full rounded-xl bg-nexus py-3 text-sm font-semibold text-white">Abrir OS</button>
        </form>
      </details>
      {list.error && <p role="alert" className="text-sm text-alert">Não foi possível carregar as ordens.</p>}
      {(list.data ?? []).map((o: any) => (
        <div key={o.id} className="rounded-2xl border border-surface-line bg-white p-4">
          <div className="flex justify-between gap-2 font-semibold"><span>{o.customers?.name}</span><span>{o.charged_amount != null ? formatBRL(Number(o.charged_amount)) : ""}</span></div>
          <p className="text-xs text-ink-soft">{o.number} · {day(o.entered_at)} · {STATUS[o.status]}</p>
          <p className="text-sm">{[o.equipment, o.requested_service].filter(Boolean).join(" · ")}</p>
          <Link href={`/os?doc=${o.id}`} className="mt-2 inline-block rounded-lg border border-nexus px-3 py-2 text-sm font-semibold text-nexus">PDF / WhatsApp</Link>
          <details className="mt-2 text-sm"><summary className="text-ink-soft">Atualizar andamento</summary>
            <form action={updateOsAction.bind(null, o.id)} className="mt-1 space-y-2">
              <select name="status" defaultValue={o.status} aria-label="Situação" className={inputClass}>{Object.entries(STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <input name="initial_diagnosis" defaultValue={o.initial_diagnosis ?? ""} placeholder="Diagnóstico" className={inputClass} />
              <input name="charged_amount" type="number" min="0" step="0.01" defaultValue={o.charged_amount ?? ""} placeholder="Valor (R$)" className={inputClass} />
              <button className="rounded-lg bg-nexus px-3 py-2 font-semibold text-white">Salvar</button>
            </form>
          </details>
        </div>
      ))}
    </div>
  );
}

async function Documento({ id }: { id: string }) {
  const sb = supabaseServer();
  const [{ data }, cfg] = await Promise.all([
    sb.from("work_orders").select("*, customers(name, whatsapp, phone)").eq("id", id).maybeSingle(),
    sb.from("settings").select("key, value"),
  ]);
  const o = data as any;
  if (!o) return <p>OS não encontrada. <Link href="/os" className="text-nexus">Voltar</Link></p>;
  const set = Object.fromEntries((cfg.data ?? []).map((r) => [r.key, r.value])) as any;
  const company = set.company?.name || "Nexus Connect";
  const value = o.charged_amount != null ? formatBRL(Number(o.charged_amount)) : "A definir";
  const text = [`*${company}* - Ordem de serviço ${o.number}`, `Cliente: ${o.customers.name}`, `Situação: ${STATUS[o.status]}`, o.equipment && `Equipamento: ${o.equipment}`, o.requested_service && `Serviço: ${o.requested_service}`, `*Valor: ${value}*`].filter(Boolean).join("\n");
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Link href="/os" className="text-sm text-nexus print:hidden">← Voltar</Link>
      <DocActions whatsapp={o.customers.whatsapp || o.customers.phone || ""} text={text} />
      <article className="rounded-2xl bg-white p-5 text-sm text-black">
        <div className="flex justify-between gap-3 border-b-4 border-nexus pb-3">
          <div><p className="text-xl font-bold">{company}</p><p>WhatsApp {set.company?.whatsapp || "(95) 99144-7183"}</p></div>
          <div className="text-right"><p className="font-bold">Ordem de serviço</p><p>{o.number}</p><p>{day(o.entered_at)}</p></div>
        </div>
        <p className="mt-3"><b>Cliente:</b> {o.customers.name} {o.customers.whatsapp}</p>
        <p><b>Situação:</b> {STATUS[o.status]}</p>
        {FIELDS.filter(([k]) => o[k]).map(([k, l]) => <p key={k} className="mt-1"><b>{l}:</b> {o[k]}</p>)}
        <p className="mt-3 text-right text-lg font-bold">Valor: {value}</p>
        {set.warranty_conditions && <p className="mt-3 whitespace-pre-line text-xs"><b>Garantia:</b> {set.warranty_conditions}</p>}
        <p className="mt-3 text-xs">Autorizo a execução do serviço descrito nesta ordem.</p>
        <div className="mt-12 grid grid-cols-2 gap-8 text-center text-xs"><p className="border-t border-black pt-1">Técnico</p><p className="border-t border-black pt-1">Cliente</p></div>
        <p className="mt-6 text-xs">Data de conclusão: ____/____/______</p>
      </article>
    </div>
  );
}
