// Configuração declarativa dos cadastros (serializável: usada por telas e formulários).
export type Opt = { value: string; label: string };
export type Field = {
  name: string; label: string; type?: "text" | "textarea" | "money" | "number" | "select" | "tel" | "email" | "cep";
  options?: Opt[]; source?: "origins" | "productCategories" | "serviceCategories" | "suppliers";
  span?: 1 | 2; placeholder?: string; required?: boolean; inputMode?: "numeric" | "decimal" | "tel" | "email" | "text";
};
export type EntityKey = "clientes" | "fornecedores" | "produtos" | "servicos";
export type EntityConfig = {
  key: EntityKey; table: "customers" | "suppliers" | "products" | "services";
  singular: string; plural: string; searchCols: string[]; hasStatus?: boolean; orderBy: string;
  uniqueDocMsg?: string; fields: Field[];
  columns: { name: string; label: string; money?: boolean }[];
};
const DOC: Opt[] = [{ value: "cpf", label: "CPF" }, { value: "cnpj", label: "CNPJ" }];
const STATUS: Opt[] = [{ value: "ativo", label: "Ativo" }, { value: "inativo", label: "Inativo" }];
const addressFields: Field[] = [
  { name: "cep", label: "CEP", type: "cep", inputMode: "numeric", placeholder: "00000-000" },
  { name: "street", label: "Rua", span: 2 }, { name: "number", label: "Número" }, { name: "complement", label: "Complemento" },
  { name: "district", label: "Bairro" }, { name: "city", label: "Cidade" }, { name: "uf", label: "UF" },
];
const contact: Field[] = [
  { name: "phone", label: "Telefone", type: "tel", inputMode: "tel" }, { name: "whatsapp", label: "WhatsApp", type: "tel", inputMode: "tel" },
  { name: "email", label: "E-mail", type: "email", inputMode: "email", span: 2 },
];
const docs: Field[] = [{ name: "doc_type", label: "Tipo de documento", type: "select", options: DOC }, { name: "doc_number", label: "CPF / CNPJ", inputMode: "numeric" }];

export const ENTITIES: Record<EntityKey, EntityConfig> = {
  clientes: {
    key: "clientes", table: "customers", singular: "Cliente", plural: "Clientes", orderBy: "name",
    searchCols: ["name", "doc_number", "phone", "whatsapp", "email"], uniqueDocMsg: "Já existe um cliente com este CPF/CNPJ.",
    columns: [{ name: "name", label: "Nome" }, { name: "whatsapp", label: "WhatsApp" }, { name: "city", label: "Cidade" }],
    fields: [{ name: "name", label: "Nome completo ou razão social", span: 2, required: true }, ...docs, ...contact, ...addressFields,
      { name: "reference", label: "Referência", span: 2 }, { name: "origin_id", label: "Origem do cliente", type: "select", source: "origins" },
      { name: "notes", label: "Observações", type: "textarea", span: 2 }],
  },
  fornecedores: {
    key: "fornecedores", table: "suppliers", singular: "Fornecedor", plural: "Fornecedores", orderBy: "name",
    searchCols: ["name", "doc_number", "phone", "whatsapp", "email"], uniqueDocMsg: "Já existe um fornecedor com este CPF/CNPJ.",
    columns: [{ name: "name", label: "Nome" }, { name: "whatsapp", label: "WhatsApp" }, { name: "city", label: "Cidade" }],
    fields: [{ name: "name", label: "Nome ou razão social", span: 2, required: true }, ...docs, ...contact, ...addressFields,
      { name: "notes", label: "Observações", type: "textarea", span: 2 }],
  },
  produtos: {
    key: "produtos", table: "products", singular: "Produto", plural: "Produtos", orderBy: "name", hasStatus: true,
    searchCols: ["name", "sku", "brand"], uniqueDocMsg: "Já existe um produto com este código/SKU.",
    columns: [{ name: "name", label: "Produto" }, { name: "price", label: "Preço", money: true }],
    fields: [{ name: "name", label: "Nome", span: 2, required: true }, { name: "sku", label: "Código / SKU" }, { name: "brand", label: "Marca" },
      { name: "category_id", label: "Categoria", type: "select", source: "productCategories" }, { name: "supplier_id", label: "Fornecedor", type: "select", source: "suppliers" },
      { name: "cost", label: "Custo de aquisição (R$)", type: "money", inputMode: "decimal" }, { name: "price", label: "Preço de venda (R$)", type: "money", inputMode: "decimal" },
      { name: "stock_min", label: "Estoque mínimo", type: "number", inputMode: "decimal" }, { name: "location", label: "Localização" },
      { name: "status", label: "Status", type: "select", options: STATUS },
      { name: "description", label: "Descrição", type: "textarea", span: 2 }, { name: "notes", label: "Observações", type: "textarea", span: 2 }],
  },
  servicos: {
    key: "servicos", table: "services", singular: "Serviço", plural: "Serviços", orderBy: "name", hasStatus: true,
    searchCols: ["name"], columns: [{ name: "name", label: "Serviço" }, { name: "reference_price", label: "Valor", money: true }],
    fields: [{ name: "name", label: "Nome do serviço", span: 2, required: true }, { name: "category_id", label: "Categoria", type: "select", source: "serviceCategories" },
      { name: "status", label: "Status", type: "select", options: STATUS },
      { name: "reference_price", label: "Valor de referência (R$)", type: "money", inputMode: "decimal" }, { name: "estimated_cost", label: "Custo estimado (R$)", type: "money", inputMode: "decimal" },
      { name: "estimated_minutes", label: "Tempo estimado (min)", type: "number", inputMode: "numeric" },
      { name: "default_warranty_days", label: "Garantia padrão (dias)", type: "number", inputMode: "numeric", placeholder: "vazio = sem garantia automática" },
      { name: "description", label: "Descrição", type: "textarea", span: 2 }, { name: "materials", label: "Materiais necessários", type: "textarea", span: 2 },
      { name: "notes", label: "Observações", type: "textarea", span: 2 }],
  },
};
export const isEntityKey = (k: string): k is EntityKey => k in ENTITIES;
