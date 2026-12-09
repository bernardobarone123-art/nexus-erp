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
