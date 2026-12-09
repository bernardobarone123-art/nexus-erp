type Addr = { street?: string | null; number?: string | null; district?: string | null; city?: string | null; uf?: string | null; cep?: string | null };
export const formatAddress = (a: Addr) =>
  [[a.street, a.number].filter(Boolean).join(", "), a.district, [a.city, a.uf].filter(Boolean).join(" - "), a.cep].filter(Boolean).join(", ");
export const mapsSearchUrl = (a: Addr) => { const q = formatAddress(a); return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null; };
export const mapsNavigateUrl = (a: Addr) => { const q = formatAddress(a); return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null; };
export const whatsappUrl = (phone?: string | null, text?: string) => {
  const d = (phone ?? "").replace(/\D/g, ""); if (!d) return null;
  return `https://wa.me/${d.length <= 11 ? "55" + d : d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
