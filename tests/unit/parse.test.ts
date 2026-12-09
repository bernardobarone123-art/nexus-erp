import { describe, expect, it } from "vitest";
import { isValidCNPJ, isValidCPF, parseDecimal, slugify } from "@/lib/parse";
import { customerSchema, productSchema, serviceSchema, stockEntrySchema } from "@/lib/validators";
import { formatAddress, mapsNavigateUrl, whatsappUrl } from "@/lib/maps";
import { normalizeBrasilApi, normalizeViaCep } from "@/lib/cep";
import { resolvePeriod } from "@/lib/period";

describe("números", () => {
  it("interpreta formatos brasileiros", () => {
    expect(parseDecimal("1.299,90")).toBe(1299.9); expect(parseDecimal("R$ 50")).toBe(50);
    expect(parseDecimal("1299.90")).toBe(1299.9); expect(parseDecimal("")).toBeNull(); expect(parseDecimal("1.234.567")).toBe(1234567);
  });
  it("valida CPF e CNPJ", () => {
    expect(isValidCPF("529.982.247-25")).toBe(true); expect(isValidCPF("111.111.111-11")).toBe(false); expect(isValidCPF("123")).toBe(false);
    expect(isValidCNPJ("11.222.333/0001-81")).toBe(true); expect(isValidCNPJ("11.222.333/0001-80")).toBe(false);
  });
  it("gera slug", () => expect(slugify("Câmeras e Monitoramento")).toBe("cameras-e-monitoramento"));
});
describe("validadores", () => {
  it("cliente: normaliza e valida", () => {
    const r = customerSchema.safeParse({ name: "  Ana ", doc_number: "529.982.247-25", whatsapp: "(95) 99144-7183", cep: "69300-000", uf: "rr", email: "A@B.com" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data).toMatchObject({ name: "Ana", doc_number: "52998224725", doc_type: "cpf", whatsapp: "95991447183", cep: "69300000", uf: "RR", email: "a@b.com" });
  });
  it("cliente: erros claros", () => {
    const r = customerSchema.safeParse({ name: "", doc_number: "111.111.111-11", whatsapp: "123", email: "x" });
    expect(r.success).toBe(false);
    if (!r.success) { const f = r.error.issues.map((i) => i.path[0]); expect(f).toEqual(expect.arrayContaining(["name", "doc_number", "whatsapp", "email"])); }
  });
  it("produto: dinheiro pt-BR e negativos", () => {
    const ok = productSchema.parse({ name: "Câmera", cost: "120,50", price: "1.299,90", stock_min: "2" });
    expect(ok).toMatchObject({ cost: 120.5, price: 1299.9, stock_min: 2, status: "ativo" });
    expect(productSchema.safeParse({ name: "x", price: "-5" }).success).toBe(false);
  });
  it("serviço: garantia vazia = sem garantia automática", () => {
    expect(serviceSchema.parse({ name: "Visita", reference_price: "80" }).default_warranty_days).toBeNull();
    expect(serviceSchema.parse({ name: "Inst", default_warranty_days: "30" }).default_warranty_days).toBe(30);
    expect(serviceSchema.safeParse({ name: "x", default_warranty_days: "1,5" }).success).toBe(false);
  });
  it("estoque: ajuste exige motivo; entrada positiva", () => {
    expect(stockEntrySchema.safeParse({ kind: "ajuste", quantity: "-1" }).success).toBe(false);
    expect(stockEntrySchema.safeParse({ kind: "entrada", quantity: "-1" }).success).toBe(false);
    expect(stockEntrySchema.safeParse({ kind: "entrada", quantity: "5", unit_cost: "10,5" }).success).toBe(true);
  });
});
describe("mapas, WhatsApp, CEP, período", () => {
  it("links", () => {
    const a = { street: "Av. Ville Roy", number: "100", district: "Centro", city: "Boa Vista", uf: "RR", cep: "69301000" };
    expect(formatAddress(a)).toBe("Av. Ville Roy, 100, Centro, Boa Vista - RR, 69301000");
    expect(mapsNavigateUrl(a)).toContain("destination=Av.%20Ville%20Roy"); expect(mapsNavigateUrl({})).toBeNull();
    expect(whatsappUrl("95991447183", "Olá")).toBe("https://wa.me/5595991447183?text=Ol%C3%A1");
  });
  it("normaliza respostas de CEP", () => {
    expect(normalizeViaCep({ cep: "69301-000", logradouro: "Rua A", bairro: "Centro", localidade: "Boa Vista", uf: "RR" })).toEqual({ cep: "69301000", street: "Rua A", district: "Centro", city: "Boa Vista", uf: "RR" });
    expect(normalizeViaCep({ erro: true })).toBeNull();
    expect(normalizeBrasilApi({ cep: "69301000", street: "Rua A", neighborhood: "Centro", city: "BV", state: "RR" })?.uf).toBe("RR");
  });
  it("períodos fecham intervalos coerentes", () => {
    for (const k of ["hoje", "semana", "mes", "mes_anterior", "90d", "ano"]) { const p = resolvePeriod(k); expect(p.to.getTime()).toBeGreaterThan(p.from.getTime()); }
  });
});
