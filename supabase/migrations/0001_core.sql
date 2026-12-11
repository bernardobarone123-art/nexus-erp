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
