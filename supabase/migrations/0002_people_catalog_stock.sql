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
