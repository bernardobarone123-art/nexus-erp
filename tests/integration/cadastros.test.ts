import { describe, expect, it } from "vitest";
import { addCustomerNote, customerTimeline, getEntity, listEntities, loadOptions, saveEntity, softDeleteEntity } from "@/lib/repo/entities";
import { addManualMovement, getStock, stockHistory } from "@/lib/repo/stock";
import { createCategory, deleteCategory, getGoals, getSettings, listCategories, saveGoals, saveSettings } from "@/lib/repo/admin";
import { anonDb, intruderDb, ownerDb } from "./helpers";

const db = ownerDb();
const ok = <T>(r: { ok: boolean; data?: T; error?: string }) => { expect(r.ok, (r as any).error).toBe(true); return r.data as T; };
const state: Record<string, string> = {};

describe("clientes", () => {
  it("cria com validação e normalização", async () => {
    const d = ok(await saveEntity(db, "clientes", null, { name: "Ana Souza", doc_number: "529.982.247-25", whatsapp: "(95) 99144-7183", cep: "69301-000", city: "Boa Vista", uf: "rr", street: "Rua A", number: "10" }));
    state.cust = d.id;
    const row = ok(await getEntity(db, "clientes", d.id))!;
    expect(row).toMatchObject({ name: "Ana Souza", doc_number: "52998224725", doc_type: "cpf", whatsapp: "95991447183", uf: "RR" });
  });
  it("bloqueia CPF inválido e duplicado", async () => {
    const bad = await saveEntity(db, "clientes", null, { name: "X", doc_number: "111.111.111-11" });
    expect(bad.ok).toBe(false); if (!bad.ok) expect(bad.fields?.doc_number).toMatch(/CPF/);
    const dup = await saveEntity(db, "clientes", null, { name: "Outra Ana", doc_number: "52998224725" });
    expect(dup.ok).toBe(false); if (!dup.ok) expect(dup.error).toMatch(/Já existe um cliente/);
  });
  it("busca por nome, documento e telefone", async () => {
    for (const q of ["ana", "52998224725", "99144"]) { const l = ok(await listEntities(db, "clientes", { q })); expect(l.map((r) => r.id)).toContain(state.cust); }
    expect(ok(await listEntities(db, "clientes", { q: "zzzz" }))).toHaveLength(0);
  });
  it("edita e registra auditoria", async () => {
    ok(await saveEntity(db, "clientes", state.cust, { name: "Ana Souza Lima", doc_number: "52998224725", city: "Boa Vista" }));
    expect(ok(await getEntity(db, "clientes", state.cust))!.name).toBe("Ana Souza Lima");
    const { data } = await db.from("audit_log").select("action").eq("entity", "customers").eq("entity_id", state.cust);
    expect(data?.map((a) => a.action)).toEqual(expect.arrayContaining(["INSERT", "UPDATE"]));
  });
  it("timeline reúne observações e vínculos de outros módulos", async () => {
    ok(await addCustomerNote(db, state.cust, "Prefere atendimento à tarde"));
    const { data: s } = await db.from("sales").insert({ customer_id: state.cust }).select("id").single();
    await db.from("work_orders").insert({ customer_id: state.cust, equipment: "Notebook" });
    const t = ok(await customerTimeline(db, state.cust));
    expect(t.map((i) => i.kind)).toEqual(expect.arrayContaining(["Observação", "Venda", "O.S."]));
    expect(s?.id).toBeTruthy();
  });
  it("exclusão segura: some da lista, histórico permanece", async () => {
    ok(await softDeleteEntity(db, "clientes", state.cust));
    expect(ok(await listEntities(db, "clientes", { q: "ana" }))).toHaveLength(0);
    expect(ok(await getEntity(db, "clientes", state.cust))).toBeNull();
    const { data } = await db.from("sales").select("id").eq("customer_id", state.cust);
    expect(data?.length).toBe(1);
    // o documento pode ser reaproveitado após a exclusão lógica
    ok(await saveEntity(db, "clientes", null, { name: "Ana de novo", doc_number: "52998224725" }));
  });
});

describe("fornecedores, categorias e produtos", () => {
  it("fornecedor com CNPJ", async () => {
    state.sup = ok(await saveEntity(db, "fornecedores", null, { name: "Distribuidora X", doc_number: "11.222.333/0001-81", whatsapp: "11999998888" })).id;
    expect((ok(await getEntity(db, "fornecedores", state.sup))!).doc_type).toBe("cnpj");
  });
  it("categorias: criar, duplicar, remover", async () => {
    ok(await createCategory(db, { kind: "product", name: "Câmeras", position: "1" }));
    const dup = await createCategory(db, { kind: "product", name: "Câmeras" }); expect(dup.ok).toBe(false);
    ok(await createCategory(db, { kind: "service", name: "Instalações" }));
    const cats = await listCategories(db); state.cat = cats.find((c) => c.name === "Câmeras")!.id; state.scat = cats.find((c) => c.name === "Instalações")!.id;
    expect(cats.find((c) => c.name === "Câmeras")!.slug).toBe("cameras");
  });
  it("produto, vínculo de categoria/fornecedor e opções de formulário", async () => {
    const r = ok(await saveEntity(db, "produtos", null, { name: "Câmera Wi-Fi", sku: "CAM-01", category_id: state.cat, supplier_id: state.sup, cost: "120,50", price: "250", stock_min: "2" }));
    state.prod = r.id;
    expect(ok(await getEntity(db, "produtos", r.id))).toMatchObject({ cost: 120.5, price: 250, sku: "CAM-01" });
    const dup = await saveEntity(db, "produtos", null, { name: "Outra", sku: "CAM-01" }); expect(dup.ok).toBe(false);
    const o = await loadOptions(db);
    expect(o.productCategories.map((x) => x.label)).toContain("Câmeras"); expect(o.suppliers.map((x) => x.label)).toContain("Distribuidora X");
    expect(o.origins.length).toBeGreaterThan(0);
  });
  it("categoria em uso não pode ser removida", async () => { const r = await deleteCategory(db, state.cat); expect(r.ok).toBe(false); });
  it("estoque: entrada, ajuste, bloqueio de negativo e histórico", async () => {
    ok(await addManualMovement(db, state.prod, { kind: "entrada", quantity: "10", unit_cost: "120,50" }));
    expect((await getStock(db, state.prod)).available).toBe(10);
    ok(await addManualMovement(db, state.prod, { kind: "ajuste", quantity: "-3", reason: "Quebra" }));
    expect((await getStock(db, state.prod)).on_hand).toBe(7);
    expect((await addManualMovement(db, state.prod, { kind: "ajuste", quantity: "-50", reason: "x" })).ok).toBe(false);
    expect((await addManualMovement(db, state.prod, { kind: "ajuste", quantity: "-1" })).ok).toBe(false);
    expect(await stockHistory(db, state.prod)).toHaveLength(2);
  });
  it("movimentação é imutável (corrige com novo movimento)", async () => {
    const { error } = await db.from("stock_movements").update({ quantity: 99 }).eq("product_id", state.prod);
    expect(error?.message).toMatch(/imutável/);
  });
});

describe("serviços e catálogo", () => {
  it("serviço com garantia própria, e outro sem", async () => {
    const a = ok(await saveEntity(db, "servicos", null, { name: "Instalação de câmera", category_id: state.scat, reference_price: "100", default_warranty_days: "30" }));
    const b = ok(await saveEntity(db, "servicos", null, { name: "Visita técnica", reference_price: "80" }));
    expect(ok(await getEntity(db, "servicos", a.id))!.default_warranty_days).toBe(30);
    expect(ok(await getEntity(db, "servicos", b.id))!.default_warranty_days).toBeNull();
  });
  it("produto inativo some da lista padrão", async () => {
    ok(await saveEntity(db, "produtos", state.prod, { name: "Câmera Wi-Fi", sku: "CAM-01", price: "250", status: "inativo" }));
    expect(ok(await listEntities(db, "produtos", {})).map((r) => r.id)).not.toContain(state.prod);
    expect(ok(await listEntities(db, "produtos", { includeInactive: true })).map((r) => r.id)).toContain(state.prod);
  });
});

describe("configurações e metas", () => {
  it("salva empresa, garantia e estoque negativo", async () => {
    ok(await saveSettings(db, { company_name: "Nexus Connect", whatsapp: "(95) 99144-7183", warranty_conditions: "90 dias legais + 30 dias de serviço", allow_negative_stock: "on" }));
    expect(await getSettings(db)).toMatchObject({ company_name: "Nexus Connect", whatsapp: "95991447183", allow_negative_stock: true, warranty_conditions: "90 dias legais + 30 dias de serviço" });
  });
  it("metas do mês (upsert, sem duplicar)", async () => {
    ok(await saveGoals(db, { faturamento: "10.000,00", lucro: "7000", vendas: "14" }));
    ok(await saveGoals(db, { faturamento: "10000", lucro: "7000", vendas: "14" }));
    expect(await getGoals(db)).toEqual({ faturamento: 10000, lucro: 7000, vendas: 14 });
    const { data } = await db.from("goals").select("id"); expect(data).toHaveLength(3);
  });
});

describe("segurança via API", () => {
  it("intruso e anônimo não enxergam nem alteram nada", async () => {
    const i = intruderDb();
    expect((await i.from("customers").select("id")).data).toEqual([]);
    expect((await i.from("customers").insert({ name: "hack" })).error).toBeTruthy();
    expect((await i.from("products").update({ price: 1 }).eq("id", state.prod).select()).data).toEqual([]);
    const a = anonDb();
    expect((await a.from("customers").select("id")).error).toBeTruthy();
    expect((await a.from("public_catalog_items").select("slug")).error).toBeNull();
  });
});
