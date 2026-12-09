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
