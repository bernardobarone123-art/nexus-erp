import { LayoutDashboard, LogOut } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/Logo";

// Só módulos realmente implementados aparecem no menu (sem botões decorativos).
const NAV = [{ href: "/dashboard", label: "Painel", icon: LayoutDashboard }];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-surface-line bg-white p-4 lg:flex">
        <div className="px-2 pb-6 pt-2"><Logo /></div>
        <nav className="flex-1 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-3 rounded-xl bg-nexus-mist px-3 py-2.5 text-sm font-semibold text-nexus-deep">
              <Icon size={18} /> {label}
            </Link>
          ))}
        </nav>
        <form action="/auth/signout" method="post">
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-ink-soft hover:bg-surface-muted"><LogOut size={18} /> Sair</button>
        </form>
      </aside>
      <div className="flex-1">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-surface-line bg-white/90 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur lg:hidden">
          <Logo compact />
          <form action="/auth/signout" method="post"><button className="rounded-lg p-2 text-ink-soft" aria-label="Sair"><LogOut size={20} /></button></form>
        </header>
        <main className="mx-auto max-w-6xl p-4 pb-24 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
