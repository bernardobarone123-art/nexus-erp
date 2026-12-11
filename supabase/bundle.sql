-- NEXUS ONE · 0001 · Núcleo: extensões, helpers, configuração, auditoria, anexos
create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- Dono do sistema (v1: um único proprietário). Futuro: trocar por users/roles.
create table public.owner_profile (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique check (email = lower(email)),
  created_at  timestamptz not null default now()
);
-- Só pode existir um dono na v1.
create unique index owner_profile_single on public.owner_profile ((true));

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  -- No Supabase, o Google entrega a confirmação do e-mail em user_metadata.email_verified
  -- (aceitamos também o campo no topo do token, usado por outros provedores/testes).
  select coalesce(
    (auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean,
    (auth.jwt() ->> 'email_verified')::boolean, false)
    and exists (
      select 1 from public.owner_profile o
      where o.email = lower(auth.jwt() ->> 'email'));
$$;

create table public.settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);
create trigger trg_settings_updated before update on public.settings
  for each row execute function public.set_updated_at();

-- Numeração legível por tipo e ano (OS-2026-0001, VD-2026-0001...)
create table public.counters (
  kind     text not null,
  year     int  not null,
  last     int  not null default 0,
  primary key (kind, year)
);
create or replace function public.next_number(p_kind text, p_prefix text)
returns text language plpgsql security definer set search_path = public as $$
declare v_year int := extract(year from (now() at time zone 'America/Boa_Vista'))::int; v_n int;
begin
  insert into counters(kind, year, last) values (p_kind, v_year, 1)
  on conflict (kind, year) do update set last = counters.last + 1
  returning last into v_n;
  return p_prefix || '-' || v_year || '-' || lpad(v_n::text, 4, '0');
end $$;

-- ---------- auditoria ----------
create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      text,
  entity     text not null,
  entity_id  text,
  action     text not null check (action in ('INSERT','UPDATE','DELETE')),
  before     jsonb,
  after      jsonb
);
create index audit_log_entity_idx on public.audit_log (entity, entity_id, at desc);

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_id text;
begin
  v_id := coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id', '');
  insert into audit_log(actor, entity, entity_id, action, before, after)
  values (coalesce(auth.jwt() ->> 'email', current_user), tg_table_name, v_id, tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

-- Auditoria é somente-inserção: ninguém edita ou apaga histórico.
create or replace function public.block_mutation() returns trigger
language plpgsql as $$ begin raise exception 'Tabela % é imutável (histórico rastreável)', tg_table_name; end $$;
create trigger trg_audit_immutable before update or delete on public.audit_log
  for each row execute function public.block_mutation();

-- ---------- anexos genéricos ----------
create table public.attachments (
  id            uuid primary key default gen_random_uuid(),
  owner_entity  text not null,
  owner_id      uuid not null,
  kind          text not null default 'foto' check (kind in ('foto','comprovante','assinatura','outro')),
  storage_path  text not null,
  mime          text,
  size_bytes    bigint,
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create index attachments_owner_idx on public.attachments (owner_entity, owner_id);
-- NEXUS ONE · 0002 · Pessoas, produtos, serviços, estoque, catálogo
create table public.customer_origins (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true
);

create table public.customers (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  doc_type      text check (doc_type in ('cpf','cnpj')),
  doc_number    text,
  phone         text,
  whatsapp      text,
  email         text,
  cep           text, uf char(2), city text, district text, street text,
  number        text, complement text, reference text,
  lat           numeric(9,6), lng numeric(9,6),
  origin_id     uuid references public.customer_origins(id),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
-- Evita cliente duplicado pelo documento (quando informado)
create unique index customers_doc_unique on public.customers (doc_number)
  where doc_number is not null and deleted_at is null;
create index customers_name_idx on public.customers (lower(name));
create index customers_whatsapp_idx on public.customers (whatsapp);

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  doc_type text check (doc_type in ('cpf','cnpj')), doc_number text,
  phone text, whatsapp text, email text,
  cep text, uf char(2), city text, district text, street text, number text, complement text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('product','service')),
  name text not null,
  slug text not null,
  position int not null default 0,
  published boolean not null default true,
  unique (kind, slug)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  sku text unique,
  name text not null,
  category_id uuid references public.categories(id),
  brand text, description text,
  cost numeric(12,2) not null default 0 check (cost >= 0),
  price numeric(12,2) not null default 0 check (price >= 0),
  stock_min numeric(12,3) not null default 0 check (stock_min >= 0),
  supplier_id uuid references public.suppliers(id),
  location text,
  status text not null default 'ativo' check (status in ('ativo','inativo')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index products_name_idx on public.products (lower(name));

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  attachment_id uuid not null references public.attachments(id),
  position int not null default 0
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category_id uuid references public.categories(id),
  description text,
  reference_price numeric(12,2) not null default 0 check (reference_price >= 0),
  estimated_cost numeric(12,2) check (estimated_cost >= 0),
  estimated_minutes int check (estimated_minutes > 0),
  materials text, notes text,
  default_warranty_days int check (default_warranty_days >= 0), -- NULL = sem garantia automática
  status text not null default 'ativo' check (status in ('ativo','inativo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.service_materials (
  service_id uuid not null references public.services(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(12,3) not null check (quantity > 0),
  primary key (service_id, product_id)
);

-- Livro-razão do estoque: nunca editar nem apagar, só compensar.
create table public.stock_movements (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id) on delete restrict,
  kind           text not null check (kind in ('entrada','saida','ajuste','devolucao','reserva','libera_reserva','estorno')),
  quantity       numeric(12,3) not null check (quantity <> 0), -- com sinal: + entra, - sai (reserva é contada à parte)
  unit_cost      numeric(12,2),
  source_type    text,
  source_id      uuid,
  source_line_id uuid,
  reason         text,
  at             timestamptz not null default now(),
  created_by     text default (auth.jwt() ->> 'email')
);
-- Proteção contra baixa duplicada: uma movimentação por (origem, linha, tipo)
create unique index stock_movements_idempotent on public.stock_movements
  (source_type, source_id, source_line_id, kind) where source_id is not null;
create index stock_movements_product_idx on public.stock_movements (product_id, at desc);
create trigger trg_stock_immutable before update or delete on public.stock_movements
  for each row execute function public.block_mutation();

create view public.product_stock with (security_invoker = true) as
select p.id as product_id, p.name, p.sku, p.stock_min,
  coalesce(sum(m.quantity) filter (where m.kind not in ('reserva','libera_reserva')), 0) as on_hand,
  coalesce(-sum(m.quantity) filter (where m.kind in ('reserva','libera_reserva')), 0) as reserved,
  coalesce(sum(m.quantity) filter (where m.kind not in ('reserva','libera_reserva')), 0)
   - coalesce(-sum(m.quantity) filter (where m.kind in ('reserva','libera_reserva')), 0) as available
from public.products p
left join public.stock_movements m on m.product_id = p.id
where p.deleted_at is null
group by p.id;

-- Catálogo: referencia produtos/serviços (nada é cadastrado duas vezes)
create table public.catalog_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id),
  service_id uuid references public.services(id),
  slug text not null unique,
  public_title text, public_description text,
  featured boolean not null default false,
  on_offer boolean not null default false,
  position int not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((product_id is not null)::int + (service_id is not null)::int = 1)
);
create table public.catalog_options (
  id uuid primary key default gen_random_uuid(),
  catalog_item_id uuid not null references public.catalog_items(id) on delete cascade,
  name text not null, description text,
  price numeric(12,2) not null check (price >= 0),
  includes text, notes text,
  attachment_id uuid references public.attachments(id),
  position int not null default 0,
  published boolean not null default true
);

-- Leads / CRM
create table public.lead_stages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, position int not null, is_won boolean not null default false, is_lost boolean not null default false
);
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text, whatsapp text, email text,
  interest text,
  product_id uuid references public.products(id),
  service_id uuid references public.services(id),
  origin_id uuid references public.customer_origins(id),
  contacted_at timestamptz not null default now(),
  estimated_value numeric(12,2) check (estimated_value >= 0),
  stage_id uuid not null references public.lead_stages(id),
  next_follow_up timestamptz,
  notes text,
  converted_customer_id uuid references public.customers(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index leads_stage_idx on public.leads (stage_id) where deleted_at is null;
create table public.lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete restrict,
  kind text not null, body text, created_at timestamptz not null default now()
);

create table public.catalog_requests (
  id uuid primary key default gen_random_uuid(),
  catalog_item_id uuid references public.catalog_items(id),
  option_id uuid references public.catalog_options(id),
  customer_id uuid references public.customers(id),
  lead_id uuid references public.leads(id),
  status text not null default 'novo' check (status in ('novo','em_contato','convertido','descartado')),
  created_at timestamptz not null default now()
);
-- NEXUS ONE · 0003 · Orçamentos, O.S., encomendas, compras, garantias
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default public.next_number('quote','OR'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  status text not null default 'elaboracao' check (status in
    ('elaboracao','enviado','aguardando','aprovado','recusado','expirado','convertido')),
  valid_until date, conditions text, notes text,
  subtotal numeric(12,2) not null default 0, discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index quotes_customer_idx on public.quotes (customer_id);
create table public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  product_id uuid references public.products(id),
  service_id uuid references public.services(id),
  description text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) generated always as (round(quantity * unit_price - discount, 2)) stored,
  check (not (product_id is not null and service_id is not null))
);

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default public.next_number('os','OS'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  quote_id uuid references public.quotes(id),
  sale_id uuid, -- FK adicionada em 0004
  status text not null default 'aberta' check (status in
    ('aberta','agendada','em_execucao','aguardando_aprovacao','aguardando_peca','aguardando_cliente','concluida','cancelada')),
  -- endereço do atendimento: herdado do cliente, editável
  service_address text, service_lat numeric(9,6), service_lng numeric(9,6),
  equipment text, brand text, model text, serial_number text,
  accessories text, physical_condition text,
  reported_issue text, initial_diagnosis text, requested_service text,
  entered_at timestamptz not null default now(), expected_at timestamptz,
  responsible text, notes text,
  charged_amount numeric(12,2) check (charged_amount >= 0),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index work_orders_customer_idx on public.work_orders (customer_id);
create index work_orders_status_idx on public.work_orders (status) where deleted_at is null;

create table public.work_order_intake (
  work_order_id uuid primary key references public.work_orders(id) on delete cascade,
  received_condition text, customer_signature_attachment_id uuid references public.attachments(id),
  signed_at timestamptz
);
create table public.work_order_tasks (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  title text not null, done boolean not null default false, done_at timestamptz, position int not null default 0
);
create table public.work_order_services (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  service_id uuid references public.services(id),
  description text not null, quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0)
);
create table public.work_order_materials (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  product_id uuid not null references public.products(id),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0)
);
create table public.work_order_tests (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete cascade,
  description text not null, passed boolean, created_at timestamptz not null default now()
);
create table public.work_order_delivery (
  work_order_id uuid primary key references public.work_orders(id) on delete cascade,
  delivered_equipment text, delivery_condition text, tests_performed text,
  delivered_at timestamptz, receipt_confirmed boolean not null default false,
  customer_signature_attachment_id uuid references public.attachments(id), notes text
);
create table public.work_order_events (
  id uuid primary key default gen_random_uuid(),
  work_order_id uuid not null references public.work_orders(id) on delete restrict,
  kind text not null, body text, created_at timestamptz not null default now()
);
create index work_order_events_idx on public.work_order_events (work_order_id, created_at desc);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default public.next_number('purchase','CP'),
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  purpose text not null default 'estoque' check (purpose in ('estoque','encomenda')),
  order_id uuid, -- FK adicionada abaixo
  status text not null default 'rascunho' check (status in ('rascunho','concluida','cancelada')),
  purchased_at date not null default current_date,
  freight numeric(12,2) not null default 0 check (freight >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0,
  payment_method text, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
  check (purpose <> 'encomenda' or order_id is not null)
);
create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  product_id uuid references public.products(id),
  description text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_cost numeric(12,2) not null check (unit_cost >= 0),
  total numeric(12,2) generated always as (round(quantity * unit_cost, 2)) stored
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default public.next_number('order','EN'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  product_id uuid references public.products(id),
  product_description text not null,
  supplier_id uuid references public.suppliers(id),
  cost numeric(12,2) not null default 0 check (cost >= 0),
  sale_price numeric(12,2) not null default 0 check (sale_price >= 0),
  freight numeric(12,2) not null default 0 check (freight >= 0),
  ordered_at date, expected_at date,
  tracking_code text,
  status text not null default 'solicitacao' check (status in
    ('solicitacao','orcamento_enviado','aguardando_pagamento','pedido_realizado','em_transporte',
     'recebido','aguardando_retirada','entregue','cancelado')),
  sale_id uuid, -- FK em 0004
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
alter table public.purchases add constraint purchases_order_fk foreign key (order_id) references public.orders(id);
create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  kind text not null, body text, created_at timestamptz not null default now()
);

create table public.warranties (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete restrict,
  product_id uuid references public.products(id),
  service_id uuid references public.services(id),
  sale_id uuid, sale_item_id uuid unique, -- FKs em 0004
  work_order_id uuid references public.work_orders(id),
  description text not null,
  starts_on date not null default current_date,
  days int not null check (days > 0),
  ends_on date generated always as (starts_on + days) stored,
  conditions text, notes text,
  status text not null default 'vigente' check (status in ('vigente','cancelada')),
  created_at timestamptz not null default now()
);
create index warranties_ends_idx on public.warranties (ends_on) where status = 'vigente';
-- NEXUS ONE · 0004 · Vendas, pagamentos, financeiro e regras de negócio transacionais
create table public.sales (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default public.next_number('sale','VD'),
  customer_id uuid not null references public.customers(id) on delete restrict,
  quote_id uuid references public.quotes(id),
  work_order_id uuid references public.work_orders(id),
  order_id uuid references public.orders(id),
  status text not null default 'rascunho' check (status in ('rascunho','finalizada','cancelada')),
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0 check (discount >= 0),
  discount_reason text,
  total numeric(12,2) not null default 0 check (total >= 0),
  finalized_at timestamptz, canceled_at timestamptz, cancel_reason text,
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (discount = 0 or discount_reason is not null)
);
create index sales_customer_idx on public.sales (customer_id);
create index sales_finalized_idx on public.sales (finalized_at) where status = 'finalizada';

create table public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id),
  service_id uuid references public.services(id),
  description text not null,
  quantity numeric(12,3) not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  unit_cost numeric(12,2) not null default 0 check (unit_cost >= 0), -- custo congelado
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) generated always as (round(quantity * unit_price - discount, 2)) stored,
  check (not (product_id is not null and service_id is not null))
);
create index sale_items_sale_idx on public.sale_items (sale_id);

alter table public.work_orders add constraint work_orders_sale_fk foreign key (sale_id) references public.sales(id);
alter table public.orders add constraint orders_sale_fk foreign key (sale_id) references public.sales(id);
alter table public.warranties add constraint warranties_sale_fk foreign key (sale_id) references public.sales(id);
alter table public.warranties add constraint warranties_sale_item_fk foreign key (sale_item_id) references public.sale_items(id);

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, kind text not null default 'caixa' check (kind in ('caixa','banco','maquininha','outro')),
  active boolean not null default true
);
create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, kind text not null default 'despesa' check (kind in ('despesa','custo'))
);

-- Contas a receber / a pagar (competência e vencimento)
create table public.receivables (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id),
  sale_id uuid references public.sales(id), order_id uuid references public.orders(id),
  work_order_id uuid references public.work_orders(id),
  description text, due_date date not null,
  amount numeric(12,2) not null check (amount > 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  status text not null default 'aberto' check (status in ('aberto','parcial','quitado','cancelado')),
  created_at timestamptz not null default now()
);
create table public.payables (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers(id), purchase_id uuid references public.purchases(id),
  category_id uuid references public.expense_categories(id),
  description text not null, competence_date date not null default current_date, due_date date not null,
  amount numeric(12,2) not null check (amount > 0),
  paid_amount numeric(12,2) not null default 0 check (paid_amount >= 0),
  status text not null default 'aberto' check (status in ('aberto','parcial','quitado','cancelado')),
  created_at timestamptz not null default now()
);

-- Pagamentos: só o que o operador confirma conta como recebido/pago
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('in','out')),
  method text not null check (method in ('pix','dinheiro','credito','debito','transferencia','link','outros')),
  amount numeric(12,2) not null check (amount > 0),
  status text not null default 'registrado' check (status in ('registrado','confirmado','estornado')),
  account_id uuid references public.financial_accounts(id),
  paid_at timestamptz,
  sale_id uuid references public.sales(id), order_id uuid references public.orders(id),
  work_order_id uuid references public.work_orders(id), purchase_id uuid references public.purchases(id),
  receivable_id uuid references public.receivables(id), payable_id uuid references public.payables(id),
  reference text,
  idempotency_key text unique, -- evita pagamento duplicado em duplo clique/reenvio
  created_at timestamptz not null default now()
);
create index payments_sale_idx on public.payments (sale_id);

-- Fluxo de caixa: movimentos reais, gerados SOMENTE por pagamentos confirmados/estornados
create table public.financial_entries (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  kind text not null check (kind in ('pagamento','estorno')),
  amount numeric(12,2) not null, -- + entra, - sai
  account_id uuid references public.financial_accounts(id),
  cash_date date not null default current_date,
  created_at timestamptz not null default now(),
  unique (payment_id, kind)
);
create trigger trg_fin_immutable before update or delete on public.financial_entries
  for each row execute function public.block_mutation();

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  month date not null check (date_trunc('month', month) = month),
  metric text not null check (metric in ('faturamento','lucro','vendas')),
  target numeric(12,2) not null check (target >= 0),
  unique (month, metric)
);

-- Reservado: emissão fiscal oficial exige provedor autorizado (fora da v1)
create table public.fiscal_documents (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid references public.sales(id), provider text, status text not null default 'nao_emitida',
  created_at timestamptz not null default now()
);

-- Pagamento confirmado/estornado => caixa + contas
create or replace function public.payment_ledger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_sign int := case when new.direction = 'in' then 1 else -1 end; v_delta numeric := 0;
begin
  if new.status = 'confirmado' and (tg_op = 'INSERT' or old.status <> 'confirmado') then
    insert into financial_entries(payment_id, kind, amount, account_id, cash_date)
    values (new.id, 'pagamento', v_sign * new.amount, new.account_id,
            (coalesce(new.paid_at, now()) at time zone 'America/Boa_Vista')::date)
    on conflict (payment_id, kind) do nothing;
    v_delta := new.amount;
  elsif new.status = 'estornado' and tg_op = 'UPDATE' and old.status = 'confirmado' then
    insert into financial_entries(payment_id, kind, amount, account_id)
    values (new.id, 'estorno', -v_sign * new.amount, new.account_id)
    on conflict (payment_id, kind) do nothing;
    v_delta := -new.amount;
  end if;
  if v_delta <> 0 then
    if new.receivable_id is not null then
      update receivables set paid_amount = greatest(paid_amount + v_delta, 0),
        status = case when status = 'cancelado' then status
                      when greatest(paid_amount + v_delta, 0) >= amount then 'quitado'
                      when greatest(paid_amount + v_delta, 0) > 0 then 'parcial' else 'aberto' end
      where id = new.receivable_id;
    end if;
    if new.payable_id is not null then
      update payables set paid_amount = greatest(paid_amount + v_delta, 0),
        status = case when status = 'cancelado' then status
                      when greatest(paid_amount + v_delta, 0) >= amount then 'quitado'
                      when greatest(paid_amount + v_delta, 0) > 0 then 'parcial' else 'aberto' end
      where id = new.payable_id;
    end if;
  end if;
  return new;
end $$;
create trigger trg_payment_ledger after insert or update of status on public.payments
  for each row execute function public.payment_ledger();

create view public.sale_balance with (security_invoker = true) as
select s.id as sale_id, s.number, s.total,
  coalesce(sum(p.amount) filter (where p.status = 'confirmado'), 0) as received,
  s.total - coalesce(sum(p.amount) filter (where p.status = 'confirmado'), 0) as balance
from public.sales s left join public.payments p on p.sale_id = s.id and p.direction = 'in'
group by s.id;

-- Finalizar venda: transação única e idempotente
create or replace function public.finalize_sale(p_sale uuid, p_due date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s sales%rowtype; v_sub numeric; v_received numeric; v_balance numeric;
        it record; v_avail numeric; v_neg boolean; v_rec uuid;
begin
  if not public.is_owner() then raise exception 'Acesso negado'; end if;
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if s.status <> 'rascunho' then raise exception 'Venda % já está %', s.number, s.status; end if;
  select coalesce(sum(total), 0) into v_sub from sale_items where sale_id = p_sale;
  if v_sub <= 0 then raise exception 'Venda sem itens'; end if;
  if s.discount > v_sub then raise exception 'Desconto maior que o subtotal'; end if;

  select coalesce((value)::boolean, false) into v_neg from settings where key = 'allow_negative_stock';
  v_neg := coalesce(v_neg, false);

  for it in select * from sale_items where sale_id = p_sale and product_id is not null loop
    select available into v_avail from product_stock where product_id = it.product_id;
    if not v_neg and coalesce(v_avail, 0) < it.quantity then
      raise exception 'Estoque insuficiente para "%" (disponível %, pedido %)', it.description, coalesce(v_avail,0), it.quantity;
    end if;
    insert into stock_movements(product_id, kind, quantity, unit_cost, source_type, source_id, source_line_id, reason)
    values (it.product_id, 'saida', -it.quantity, it.unit_cost, 'sale', p_sale, it.id, 'Venda ' || s.number);
  end loop;

  update sales set subtotal = v_sub, total = v_sub - s.discount, status = 'finalizada', finalized_at = now()
  where id = p_sale returning * into s;

  select coalesce(sum(amount), 0) into v_received from payments
   where sale_id = p_sale and direction = 'in' and status = 'confirmado';
  v_balance := s.total - v_received;
  if v_balance > 0 then
    insert into receivables(customer_id, sale_id, description, due_date, amount, paid_amount, status)
    values (s.customer_id, p_sale, 'Saldo da venda ' || s.number, coalesce(p_due, current_date + 30), v_balance, 0, 'aberto')
    returning id into v_rec;
    -- pagamentos já confirmados na venda continuam vinculados à venda; o recebível cobre apenas o saldo
  end if;

  -- Garantia só para serviços que definem prazo próprio (nunca um prazo único para tudo)
  insert into warranties(customer_id, service_id, sale_id, sale_item_id, description, days, conditions)
  select s.customer_id, si.service_id, p_sale, si.id, si.description, sv.default_warranty_days,
         (select value #>> '{}' from settings where key = 'warranty_conditions')
  from sale_items si join services sv on sv.id = si.service_id
  where si.sale_id = p_sale and sv.default_warranty_days > 0
  on conflict (sale_item_id) do nothing;

  return jsonb_build_object('sale_id', p_sale, 'number', s.number, 'total', s.total,
                            'received', v_received, 'balance', greatest(v_balance, 0),
                            'change', greatest(-v_balance, 0));
end $$;

-- Cancelar venda: estorna estoque, pagamentos e garantias (nada é apagado)
create or replace function public.cancel_sale(p_sale uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare s sales%rowtype; m record;
begin
  if not public.is_owner() then raise exception 'Acesso negado'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Informe o motivo do cancelamento'; end if;
  select * into s from sales where id = p_sale for update;
  if not found then raise exception 'Venda não encontrada'; end if;
  if s.status = 'cancelada' then raise exception 'Venda já cancelada'; end if;
  if s.status = 'finalizada' then
    for m in select * from stock_movements where source_type = 'sale' and source_id = p_sale and kind = 'saida' loop
      insert into stock_movements(product_id, kind, quantity, unit_cost, source_type, source_id, source_line_id, reason)
      values (m.product_id, 'estorno', -m.quantity, m.unit_cost, 'sale', p_sale, m.source_line_id, 'Cancelamento ' || s.number)
      on conflict do nothing;
    end loop;
    update payments set status = 'estornado' where sale_id = p_sale and status = 'confirmado';
    update receivables set status = 'cancelado' where sale_id = p_sale and status in ('aberto','parcial');
    update warranties set status = 'cancelada' where sale_id = p_sale;
  end if;
  update sales set status = 'cancelada', canceled_at = now(), cancel_reason = p_reason where id = p_sale;
end $$;
-- NEXUS ONE · 0005 · Agenda, tarefas, documentos, backup, IA, views públicas, auditoria, RLS e seeds
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  title text not null, kind text not null default 'visita' check (kind in ('visita','instalacao','retorno','outro')),
  starts_at timestamptz not null, ends_at timestamptz not null,
  customer_id uuid references public.customers(id), work_order_id uuid references public.work_orders(id),
  address text, status text not null default 'agendado' check (status in ('agendado','concluido','cancelado')),
  notes text, created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index appointments_starts_idx on public.appointments (starts_at);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null, due_at timestamptz, priority text not null default 'normal' check (priority in ('baixa','normal','alta')),
  status text not null default 'pendente' check (status in ('pendente','feita','cancelada')),
  customer_id uuid references public.customers(id), lead_id uuid references public.leads(id),
  work_order_id uuid references public.work_orders(id), order_id uuid references public.orders(id),
  source text not null default 'manual', -- manual | automacao | ia
  created_at timestamptz not null default now(), done_at timestamptz
);
create index tasks_open_idx on public.tasks (due_at) where status = 'pendente';

-- Documentos: elo entre o PDF e o registro que o originou. Regerar cria nova versão.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  doc_type text not null check (doc_type in
    ('recibo','comprovante_venda','os_entrada','os_execucao','os_entrega','garantia','orcamento','proposta','comprovante_sinal','compra','relatorio_tecnico','relatorio')),
  number text, version int not null default 1,
  customer_id uuid references public.customers(id), sale_id uuid references public.sales(id),
  work_order_id uuid references public.work_orders(id), quote_id uuid references public.quotes(id),
  order_id uuid references public.orders(id), warranty_id uuid references public.warranties(id),
  purchase_id uuid references public.purchases(id),
  storage_path text, checksum text,
  drive_file_id text, drive_status text not null default 'pendente' check (drive_status in ('pendente','enviado','falhou','desativado')),
  drive_error text, drive_attempts int not null default 0,
  generated_at timestamptz not null default now(),
  check (num_nonnulls(customer_id, sale_id, work_order_id, quote_id, order_id, warranty_id, purchase_id) >= 1)
);
create index documents_drive_pending_idx on public.documents (drive_status) where drive_status in ('pendente','falhou');
create index documents_customer_idx on public.documents (customer_id);

create table public.backup_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(), finished_at timestamptz,
  scope text not null check (scope in ('banco','arquivos')),
  status text not null default 'executando' check (status in ('executando','sucesso','falha')),
  location text, size_bytes bigint, error text,
  restore_tested_at timestamptz -- só vira "backup ativo" com restauração testada
);

-- Tokens de integração (Drive). Guardados criptografados pelo servidor.
create table public.integration_tokens (
  provider text primary key, encrypted_payload text not null, updated_at timestamptz not null default now()
);

create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null, input jsonb not null, output jsonb,
  status text not null default 'pendente' check (status in ('pendente','proposto','aprovado','rejeitado','executado','falhou')),
  needs_confirmation boolean not null default false,
  created_at timestamptz not null default now(), resolved_at timestamptz
);

-- ---------- views públicas do catálogo (únicas leituras permitidas a anônimos) ----------
create view public.public_catalog_items as
select ci.slug, coalesce(ci.public_title, p.name, s.name) as title,
       coalesce(ci.public_description, p.description, s.description) as description,
       coalesce(p.price, s.reference_price) as price,
       ci.featured, ci.on_offer, ci.position,
       coalesce(c1.name, c2.name) as category,
       case when ci.product_id is not null then 'produto' else 'servico' end as kind
from public.catalog_items ci
left join public.products p on p.id = ci.product_id and p.deleted_at is null and p.status = 'ativo'
left join public.services s on s.id = ci.service_id and s.deleted_at is null and s.status = 'ativo'
left join public.categories c1 on c1.id = p.category_id
left join public.categories c2 on c2.id = s.category_id
where ci.published and (p.id is not null or s.id is not null);

create view public.public_catalog_options as
select ci.slug as item_slug, o.name, o.description, o.price, o.includes, o.notes, o.position
from public.catalog_options o join public.catalog_items ci on ci.id = o.catalog_item_id
where o.published and ci.published;

-- ---------- auditoria nas tabelas sensíveis ----------
do $$ declare t text; begin
  foreach t in array array['customers','suppliers','products','services','quotes','quote_items','work_orders',
    'work_order_materials','work_order_services','orders','purchases','purchase_items','sales','sale_items',
    'payments','receivables','payables','warranties','documents','settings','catalog_items','catalog_options','leads'] loop
    execute format('create trigger trg_audit_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- updated_at automático
do $$ declare t text; begin
  foreach t in array array['customers','suppliers','products','services','catalog_items','leads','quotes',
    'work_orders','purchases','orders','sales'] loop
    execute format('create trigger trg_updated_%1$s before update on public.%1$s
                    for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------- RLS: tudo trancado, só o dono ----------
do $$ declare r record; begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
    execute format('create policy owner_all on public.%I for all using (public.is_owner()) with check (public.is_owner())', r.tablename);
  end loop;
end $$;
-- owner_profile: leitura apenas pelo dono; escrita só via service_role (seed de configuração)
drop policy owner_all on public.owner_profile;
create policy owner_read on public.owner_profile for select using (public.is_owner());

-- anônimos: só as views públicas do catálogo
revoke all on all tables in schema public from anon;
grant select on public.public_catalog_items, public.public_catalog_options to anon;

-- ---------- dados iniciais editáveis ----------
insert into public.lead_stages(name, position, is_won, is_lost) values
 ('Novo contato',1,false,false),('Em atendimento',2,false,false),('Orçamento enviado',3,false,false),
 ('Aguardando resposta',4,false,false),('Negociação',5,false,false),('Venda concluída',6,true,false),('Não convertido',7,false,true);
insert into public.customer_origins(name) values ('Instagram'),('Indicação'),('Catálogo'),('WhatsApp'),('Cliente antigo'),('Outro');
insert into public.financial_accounts(name, kind) values ('Caixa','caixa'),('Conta bancária','banco'),('Maquininha','maquininha');
insert into public.expense_categories(name, kind) values ('Combustível','despesa'),('Marketing','despesa'),('Ferramentas','despesa'),
 ('Internet e telefone','despesa'),('Impostos','despesa'),('Peças e materiais','custo'),('Outros','despesa');
insert into public.settings(key, value) values
 ('company', '{"name":"Nexus Connect","whatsapp":"5595991447183","tagline":"TECNOLOGIA QUE CONECTA"}'),
 ('allow_negative_stock','false'),
 ('warranty_conditions','"Condições a definir pelo proprietário. Revisar conforme o Código de Defesa do Consumidor."'),
 ('cost_update_rule','"ultimo_custo"');
-- NEXUS ONE · 0006 · Funções internas não ficam expostas a visitantes anônimos pela API
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema public grant execute on functions to authenticated;
