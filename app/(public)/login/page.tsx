import { Logo } from "@/components/Logo";
import { GoogleButton } from "./GoogleButton";

export const metadata = { title: "Entrar" };
const MSG: Record<string, string> = {
  config: "O sistema ainda não foi configurado (OWNER_EMAIL e chaves do Supabase).",
  oauth: "Não foi possível concluir o login com o Google. Tente novamente.",
};

export default function Login({ searchParams }: { searchParams: { erro?: string } }) {
  const erro = searchParams.erro ? MSG[searchParams.erro] ?? "Erro ao entrar." : null;
  return (
    <main className="grid min-h-dvh place-items-center bg-gradient-to-b from-nexus-mist to-white px-5">
      <div className="card w-full max-w-sm p-8 text-center">
        <div className="mb-6 flex justify-center"><Logo className="h-20 w-auto rounded-2xl shadow-card" /></div>
        <h1 className="font-display text-xl font-bold text-nexus-dark">Bem-vindo ao Nexus One</h1>
        <p className="mt-1 text-sm text-ink-soft">Entre com a conta Google do proprietário.</p>
        {erro && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-alert">{erro}</p>}
        <div className="mt-6"><GoogleButton /></div>
        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-faint">Tecnologia que conecta</p>
      </div>
    </main>
  );
}
