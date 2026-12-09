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
