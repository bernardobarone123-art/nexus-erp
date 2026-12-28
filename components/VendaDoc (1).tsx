"use client";
export function DocActions({ whatsapp, text }: { whatsapp: string; text: string }) {
  const d = whatsapp.replace(/\D/g, "");
  const to = d ? (d.length <= 11 ? `55${d}` : d) : "";
  return (
    <div className="grid grid-cols-2 gap-2 print:hidden">
      <style>{`@media print { header, nav, aside { display: none !important } main { padding: 0 !important } body { background: #fff !important } @page { size: A4; margin: 14mm } }`}</style>
      <button type="button" onClick={() => window.print()} className="rounded-xl bg-nexus py-3 text-sm font-semibold text-white">Baixar PDF / Imprimir</button>
      <a href={`https://wa.me/${to}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener" className="rounded-xl border border-nexus py-3 text-center text-sm font-semibold text-nexus">Enviar no WhatsApp</a>
    </div>
  );
}
