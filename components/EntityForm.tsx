"use client";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import type { Field, Opt } from "@/lib/entities";
import type { FormState } from "@/app/(app)/actions";

const inputCls = "w-full rounded-xl border border-surface-line bg-white px-3 py-2.5 text-sm outline-none focus:border-nexus focus:ring-2 focus:ring-nexus/20";
function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary disabled:opacity-60" disabled={pending}>{pending ? "Salvando…" : label}</button>;
}
export function Fields({ fields, options, values, errors }: { fields: Field[]; options: Record<string, Opt[]>; values: Record<string, any>; errors?: Record<string, string> }) {
  async function onCep(e: React.FocusEvent<HTMLInputElement>) {
    const d = e.target.value.replace(/\D/g, ""); if (d.length !== 8) return;
    const r = await fetch(`/api/cep/${d}`); if (!r.ok) return;
    const a = await r.json(); const f = e.target.form!;
    (["street", "district", "city", "uf"] as const).forEach((n) => { const el = f.elements.namedItem(n) as HTMLInputElement | null; if (el && !el.value) el.value = a[n] ?? ""; });
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {fields.map((f) => {
        const opts = f.options ?? (f.source ? options[f.source] : []) ?? [];
        const v = values[f.name]; const dv = v === null || v === undefined ? "" : String(v);
        return (
          <label key={f.name} className={`block ${f.span === 2 || f.type === "textarea" ? "col-span-2" : ""}`}>
            <span className="mb-1 block text-xs font-medium text-ink-soft">{f.label}{f.required && " *"}</span>
            {f.type === "select" ? (
              <select name={f.name} defaultValue={dv} className={inputCls}><option value="">—</option>{opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            ) : f.type === "textarea" ? (
              <textarea name={f.name} defaultValue={dv} rows={3} className={inputCls} />
            ) : (
              <input name={f.name} defaultValue={f.type === "money" && dv ? Number(dv).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : dv}
                type={f.type === "email" ? "email" : "text"} inputMode={f.inputMode} placeholder={f.placeholder} required={f.required}
                onBlur={f.type === "cep" ? onCep : undefined} className={inputCls} />
            )}
            {errors?.[f.name] && <span role="alert" className="mt-1 block text-xs text-alert">{errors[f.name]}</span>}
          </label>
        );
      })}
    </div>
  );
}
export function EntityForm({ action, fields, options, values, submitLabel, cancelHref }: {
  action: (s: FormState, fd: FormData) => Promise<FormState>; fields: Field[]; options: Record<string, Opt[]>;
  values: Record<string, any>; submitLabel: string; cancelHref: string;
}) {
  const [state, formAction] = useFormState(action, {});
  return (
    <form action={formAction} className="card space-y-4 p-4 lg:p-6">
      {state.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{state.error}</p>}
      <Fields fields={fields} options={options} values={values} errors={state.fields} />
      <div className="flex gap-3"><Submit label={submitLabel} /><Link href={cancelHref} className="btn-ghost">Cancelar</Link></div>
    </form>
  );
}
/** Formulário pequeno com feedback (observações, estoque, categorias, configurações). */
export function MiniForm({ action, children, submitLabel, className = "" }: { action: (s: FormState, fd: FormData) => Promise<FormState>; children: (e?: Record<string, string>) => React.ReactNode; submitLabel: string; className?: string }) {
  const [state, formAction] = useFormState(action, {});
  return (
    <form action={formAction} className={className} key={state.ok ? Math.random() : "f"}>
      {state.error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{state.error}</p>}
      {state.ok && state.message && <p className="mb-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-ok">{state.message}</p>}
      {children(state.fields)}
      <div className="mt-3"><Submit label={submitLabel} /></div>
    </form>
  );
}
export const inputClass = inputCls;
