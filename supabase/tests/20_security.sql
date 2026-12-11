\set ON_ERROR_STOP on
-- Supabase concede acesso às tabelas ao papel "authenticated"; quem barra é a RLS.
grant select, insert, update on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
insert into customers(name) values ('Cliente RLS');

set role authenticated;
-- Outro usuário Google (e-mail verificado, mas NÃO é o dono): não vê nada
set request.jwt.claims = '{"email":"intruso@gmail.com","user_metadata":{"email_verified":true}}';
do $$ declare n int; begin
  select count(*) into n from customers;
  if n <> 0 then raise exception 'FALHA: intruso enxergou % clientes', n; end if;
  begin insert into customers(name) values ('invasor'); raise exception 'FALHA: intruso inseriu';
  exception when insufficient_privilege then raise notice 'OK intruso não insere'; end;
  begin perform public.finalize_sale(gen_random_uuid()); raise exception 'FALHA: intruso executou função';
  exception when others then if sqlerrm like 'FALHA%' then raise; end if; raise notice 'OK intruso bloqueado nas funções: %', sqlerrm; end;
  raise notice 'OK intruso vê 0 clientes';
end $$;
-- E-mail do dono, mas NÃO verificado: bloqueado
set request.jwt.claims = '{"email":"dono@exemplo.com","user_metadata":{"email_verified":false}}';
do $$ declare n int; begin select count(*) into n from customers;
  if n <> 0 then raise exception 'FALHA: e-mail não verificado passou'; end if; raise notice 'OK e-mail não verificado bloqueado'; end $$;
-- Dono verificado: acesso total
set request.jwt.claims = '{"email":"DONO@exemplo.com","user_metadata":{"email_verified":true}}';
do $$ declare n int; begin select count(*) into n from customers;
  if n < 1 then raise exception 'FALHA: dono não enxerga dados'; end if; raise notice 'OK dono acessa (% clientes)', n; end $$;
reset role;

-- Anônimo não pode chamar funções internas (ex.: contador de numeração) pela API
set role anon;
do $$ begin
  begin perform public.next_number('x','X'); raise exception 'FALHA: anon executou next_number';
  exception when insufficient_privilege then raise notice 'OK anon sem execute nas funções internas'; end;
end $$;
reset role;

-- Anônimo: só o catálogo público
set role anon;
do $$ begin
  begin perform 1 from customers; raise exception 'FALHA: anon leu customers';
  exception when insufficient_privilege then raise notice 'OK anon sem acesso a customers'; end;
  begin perform 1 from products; raise exception 'FALHA: anon leu products';
  exception when insufficient_privilege then raise notice 'OK anon sem acesso a products'; end;
end $$;
select count(*) as catalogo_publico_visivel from public_catalog_items;
reset role;
