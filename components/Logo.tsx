import fs from "node:fs";
import path from "node:path";

/**
 * Usa a logomarca OFICIAL quando o arquivo existir em public/brand/logo-nexus-one.png
 * (e a versão compacta em logo-compact.png). Enquanto o arquivo não for enviado, exibe um
 * marcador provisório simples — NÃO é a marca oficial e deve ser substituído.
 */
const exists = (f: string) => fs.existsSync(path.join(process.cwd(), "public", "brand", f));

export function Logo({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  const file = compact ? "logo-compact.png" : "logo-nexus-one.png";
  if (exists(file)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/brand/${file}`} alt="Nexus One" className={className || (compact ? "h-9 w-9 rounded-lg" : "h-12 w-auto rounded-xl")} />;
  }
  return (
    <div className={`flex items-center gap-2 ${className}`} title="Marcador provisório: aguardando a logomarca oficial">
      <span className="grid h-9 w-9 place-items-center rounded-lg bg-nexus-deep font-display text-lg font-extrabold text-white">X</span>
      {!compact && <span className="font-display text-lg font-extrabold tracking-wide text-nexus-dark">NEXUS <span className="font-semibold text-nexus">ONE</span></span>}
    </div>
  );
}
