"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { LayoutDashboard, ShoppingCart, Users, Menu, X, ChevronDown } from "lucide-react";

// Só entram no menu telas que funcionam. Cada módulo novo ganha a sua linha aqui.
const GROUPS: { label: string; items: [string, string][] }[] = [
  { label: "Cadastros", items: [["/clientes", "Clientes"], ["/fornecedores", "Fornecedores"]] },
  { label: "Itens", items: [["/produtos", "Produtos"], ["/servicos", "Serviços"], ["/categorias", "Categorias"]] },
  { label: "Pedidos", items: [["/vendas", "Orçamentos e vendas"], ["/os", "Ordens de serviço"]] },
  { label: "Configurações", items: [["/configuracoes", "Empresa e metas"]] },
];
const active = (p: string, h: string) => p === h || p.startsWith(h + "/");
const cls = (on: boolean) => `block rounded-xl px-3 py-2.5 text-sm font-semibold ${on ? "bg-nexus-mist text-nexus-deep" : "text-ink-soft"}`;

function Groups({ onPick }: { onPick?: () => void }) {
  const p = usePathname();
  return (
    <div className="space-y-1">
      <Link href="/dashboard" onClick={onPick} className={cls(active(p, "/dashboard"))}>Painel</Link>
      {GROUPS.map((g) => (
        <details key={g.label} open={g.items.some(([h]) => active(p, h))} className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-bold">{g.label}<ChevronDown size={16} className="group-open:rotate-180" /></summary>
          <div className="ml-3 border-l border-surface-line pl-2">
            {g.items.map(([h, l]) => <Link key={h} href={h} onClick={onPick} className={cls(active(p, h))}>{l}</Link>)}
          </div>
        </details>
      ))}
    </div>
  );
}

export function SideNav() {
  return <nav className="flex-1 overflow-y-auto"><Groups /></nav>;
}

export function BottomNav() {
  const p = usePathname();
  const [open, setOpen] = useState(false);
  const tab = (on: boolean) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${on ? "text-nexus" : "text-ink-faint"}`;
  return (
    <div className="lg:hidden print:hidden">
      {open && (
        <div className="fixed inset-0 z-30 bg-black/40" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Menu" className="h-full w-72 overflow-y-auto bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between px-3"><b>Nexus One</b><button type="button" aria-label="Fechar menu" onClick={() => setOpen(false)}><X size={20} /></button></div>
            <Groups onPick={() => setOpen(false)} />
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-surface-line bg-white pb-[env(safe-area-inset-bottom)]">
        <button type="button" className={tab(open)} onClick={() => setOpen(true)}><Menu size={20} /> Menu</button>
        <Link href="/dashboard" className={tab(active(p, "/dashboard"))}><LayoutDashboard size={20} /> Painel</Link>
        <Link href="/vendas" className={tab(active(p, "/vendas"))}><ShoppingCart size={20} /> Vendas</Link>
        <Link href="/clientes" className={tab(active(p, "/clientes"))}><Users size={20} /> Clientes</Link>
      </nav>
    </div>
  );
}
