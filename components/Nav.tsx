"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Users, Package, Wrench, Truck, Tags, Settings, ShoppingCart, type LucideIcon } from "lucide-react";

const ALL: { href: string; label: string; icon: LucideIcon; mobile?: boolean }[] = [
  { href: "/dashboard", label: "Painel", icon: LayoutDashboard, mobile: true },
  { href: "/vendas", label: "Vendas", icon: ShoppingCart, mobile: true },
  { href: "/clientes", label: "Clientes", icon: Users, mobile: true },
  { href: "/produtos", label: "Produtos", icon: Package, mobile: true },
  { href: "/servicos", label: "Serviços", icon: Wrench, mobile: true },
  { href: "/fornecedores", label: "Fornecedores", icon: Truck },
  { href: "/categorias", label: "Categorias", icon: Tags },
  { href: "/configuracoes", label: "Ajustes", icon: Settings, mobile: true },
];
const active = (p: string, h: string) => p === h || p.startsWith(h + "/");
export function SideNav() {
  const p = usePathname();
  return (
    <nav className="flex-1 space-y-1">
      {ALL.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold ${active(p, href) ? "bg-nexus-mist text-nexus-deep" : "text-ink-soft hover:bg-surface-muted"}`}>
          <Icon size={18} /> {label}
        </Link>
      ))}
    </nav>
  );
}
export function BottomNav() {
  const p = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-6 border-t border-surface-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {ALL.filter((i) => i.mobile).map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${active(p, href) ? "text-nexus" : "text-ink-faint"}`}>
          <Icon size={20} /> {label}
        </Link>
      ))}
    </nav>
  );
}
