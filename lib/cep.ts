import { onlyDigits } from "./parse";
export type CepResult = { cep: string; street: string; district: string; city: string; uf: string };
export const normalizeViaCep = (j: any): CepResult | null =>
  j && !j.erro ? { cep: onlyDigits(j.cep ?? ""), street: j.logradouro ?? "", district: j.bairro ?? "", city: j.localidade ?? "", uf: j.uf ?? "" } : null;
export const normalizeBrasilApi = (j: any): CepResult | null =>
  j && j.cep ? { cep: onlyDigits(j.cep), street: j.street ?? "", district: j.neighborhood ?? "", city: j.city ?? "", uf: j.state ?? "" } : null;

/** ViaCEP com fallback BrasilAPI. Retorna null se não achar (o usuário pode digitar manualmente). */
export async function lookupCep(raw: string, f: typeof fetch = fetch): Promise<CepResult | null> {
  const cep = onlyDigits(raw);
  if (cep.length !== 8) return null;
  try { const r = await f(`https://viacep.com.br/ws/${cep}/json/`, { cache: "no-store" }); if (r.ok) { const n = normalizeViaCep(await r.json()); if (n) return n; } } catch {}
  try { const r = await f(`https://brasilapi.com.br/api/cep/v1/${cep}`, { cache: "no-store" }); if (r.ok) return normalizeBrasilApi(await r.json()); } catch {}
  return null;
}
