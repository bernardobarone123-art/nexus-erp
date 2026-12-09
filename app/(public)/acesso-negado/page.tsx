import Link from "next/link";
import { Logo } from "@/components/Logo";
export const metadata = { title: "Acesso não autorizado" };
export default function Denied() {
  return (
    <main className="grid min-h-dvh place-items-center px-5">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mb-5 flex justify-center"><Logo /></div>
        <h1 className="font-display text-lg font-bold text-nexus-dark">Acesso não autorizado</h1>
        <p className="mt-2 text-sm text-ink-soft">Esta conta Google não tem permissão para usar o Nexus One.</p>
        <Link href="/login" className="btn-ghost mt-6 w-full">Voltar ao login</Link>
      </div>
    </main>
  );
}
