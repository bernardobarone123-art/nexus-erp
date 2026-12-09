import { z } from "zod";
import { isValidCNPJ, isValidCPF, onlyDigits, parseDecimal } from "./parse";

const optStr = z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null), z.string().nullable());
const reqStr = (msg: string) => z.preprocess((v) => (typeof v === "string" ? v.trim() : ""), z.string().min(1, msg));
const uuidOpt = z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null), z.string().uuid().nullable());
const num = (label: string, opts: { min?: number; int?: boolean; nullable?: boolean } = {}) =>
  z.preprocess((v) => { const n = parseDecimal(v); return n === null && !opts.nullable ? 0 : n; },
    (opts.nullable ? z.number().nullable() : z.number()).refine((n) => n === null || !Number.isNaN(n), `${label}: valor inválido`)
      .refine((n) => n === null || n >= (opts.min ?? 0), `${label} não pode ser negativo`)
      .refine((n) => n === null || !opts.int || Number.isInteger(n), `${label}: use número inteiro`));
const email = z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim().toLowerCase() : null),
  z.string().email("E-mail inválido").nullable());
const phone = z.preprocess((v) => (typeof v === "string" && onlyDigits(v) !== "" ? onlyDigits(v) : null),
  z.string().min(10, "Telefone incompleto (DDD + número)").max(13, "Telefone muito longo").nullable());
const cep = z.preprocess((v) => (typeof v === "string" && onlyDigits(v) !== "" ? onlyDigits(v) : null),
  z.string().length(8, "CEP deve ter 8 dígitos").nullable());
const uf = z.preprocess((v) => (typeof v === "string" && v.trim() !== "" ? v.trim().toUpperCase() : null),
  z.string().length(2, "UF com 2 letras").nullable());
const status = z.enum(["ativo", "inativo"]).catch("ativo");

const address = { cep, street: optStr, number: optStr, complement: optStr, district: optStr, city: optStr, uf };
const docRefine = (d: { doc_type?: string | null; doc_number?: string | null }, ctx: z.RefinementCtx) => {
  if (!d.doc_number) return;
  const digits = onlyDigits(d.doc_number);
  const type = d.doc_type ?? (digits.length === 14 ? "cnpj" : "cpf");
  const ok = type === "cnpj" ? isValidCNPJ(digits) : isValidCPF(digits);
  if (!ok) ctx.addIssue({ code: "custom", path: ["doc_number"], message: type === "cnpj" ? "CNPJ inválido" : "CPF inválido" });
};
const docFields = {
  doc_type: z.preprocess((v) => (v === "cpf" || v === "cnpj" ? v : null), z.enum(["cpf", "cnpj"]).nullable()),
  doc_number: z.preprocess((v) => (typeof v === "string" && onlyDigits(v) !== "" ? onlyDigits(v) : null), z.string().nullable()),
};
const withDocType = <T extends z.ZodTypeAny>(s: T) => s.superRefine(docRefine as never).transform((d: any) => ({
  ...d, doc_type: d.doc_number ? (d.doc_type ?? (d.doc_number.length === 14 ? "cnpj" : "cpf")) : null }));

export const customerSchema = withDocType(z.object({
  name: reqStr("Informe o nome"), ...docFields, phone, whatsapp: phone, email, ...address,
  reference: optStr, origin_id: uuidOpt, notes: optStr,
}));
export const supplierSchema = withDocType(z.object({
  name: reqStr("Informe o nome"), ...docFields, phone, whatsapp: phone, email, ...address, notes: optStr,
}));
export const productSchema = z.object({
  sku: optStr, name: reqStr("Informe o nome do produto"), category_id: uuidOpt, brand: optStr, description: optStr,
  cost: num("Custo"), price: num("Preço de venda"), stock_min: num("Estoque mínimo"),
  supplier_id: uuidOpt, location: optStr, status, notes: optStr,
});
export const serviceSchema = z.object({
  name: reqStr("Informe o nome do serviço"), category_id: uuidOpt, description: optStr,
  reference_price: num("Valor de referência"), estimated_cost: num("Custo estimado", { nullable: true }),
  estimated_minutes: num("Tempo estimado", { nullable: true, int: true }),
  materials: optStr, notes: optStr,
  default_warranty_days: num("Garantia (dias)", { nullable: true, int: true }), status,
});
export const categorySchema = z.object({
  kind: z.enum(["product", "service"]), name: reqStr("Informe o nome da categoria"),
  position: num("Ordem", { int: true }),
});
export const stockEntrySchema = z.object({
  kind: z.enum(["entrada", "ajuste"]),
  quantity: z.preprocess((v) => parseDecimal(v), z.number({ invalid_type_error: "Informe a quantidade" }).refine((n) => !Number.isNaN(n) && n !== 0, "Quantidade inválida")),
  unit_cost: num("Custo unitário", { nullable: true }),
  reason: optStr,
}).superRefine((d, ctx) => {
  if (d.kind === "entrada" && d.quantity < 0) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Entrada deve ser positiva (use Ajuste para reduzir)" });
  if (d.kind === "ajuste" && !d.reason) ctx.addIssue({ code: "custom", path: ["reason"], message: "Informe o motivo do ajuste" });
});
export const settingsSchema = z.object({
  company_name: reqStr("Informe o nome da empresa"), whatsapp: phone,
  warranty_conditions: optStr, allow_negative_stock: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
});
export const goalsSchema = z.object({
  faturamento: num("Meta de faturamento"), lucro: num("Meta de lucro"), vendas: num("Meta de vendas", { int: true }),
});
export type FieldErrors = Record<string, string>;
export function flatten(e: z.ZodError): FieldErrors {
  const out: FieldErrors = {}; for (const i of e.issues) { const k = i.path.join(".") || "_"; if (!out[k]) out[k] = i.message; } return out;
}
