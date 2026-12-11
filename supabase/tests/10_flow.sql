\set ON_ERROR_STOP on
set request.jwt.claims = '{"email":"dono@exemplo.com","user_metadata":{"email_verified":true}}';
insert into owner_profile(email) values ('dono@exemplo.com');

-- cliente, fornecedor, produto, serviço
insert into customers(name, doc_type, doc_number, whatsapp) values ('Cliente Teste','cpf','11122233344','95999990000');
insert into suppliers(name) values ('Fornecedor X');
insert into products(sku, name, cost, price) values ('CAM-01','Câmera Wi-Fi',120,250);
insert into services(name, reference_price, default_warranty_days) values ('Instalação de câmera',100,30);
insert into services(name, reference_price) values ('Visita técnica',80);
-- entrada de estoque: 5 unidades
insert into stock_movements(product_id, kind, quantity, unit_cost, source_type, source_id, source_line_id)
  select id,'entrada',5,120,'manual',gen_random_uuid(),gen_random_uuid() from products;

-- venda: 2 câmeras + instalação + visita, desconto 20
insert into sales(customer_id, discount, discount_reason) select id, 20, 'Cliente fiel' from customers;
insert into sale_items(sale_id, product_id, description, quantity, unit_price, unit_cost)
  select s.id, p.id, p.name, 2, 250, 120 from sales s, products p;
insert into sale_items(sale_id, service_id, description, quantity, unit_price)
  select s.id, v.id, v.name, 1, 100 from sales s, services v where v.name like 'Instal%';
insert into sale_items(sale_id, service_id, description, quantity, unit_price)
  select s.id, v.id, v.name, 1, 80 from sales s, services v where v.name like 'Visita%';

-- pagamento parcial confirmado (Pix 300) + um só registrado (não confirmado)
insert into payments(direction, method, amount, status, sale_id, paid_at, idempotency_key)
  select 'in','pix',300,'confirmado',id,now(),'k1' from sales;
insert into payments(direction, method, amount, status, sale_id)
  select 'in','dinheiro',100,'registrado',id from sales;

select 'finalize' as step, public.finalize_sale((select id from sales)) as result;

do $$ declare v numeric; begin
  select available into v from product_stock where sku='CAM-01';
  if v <> 3 then raise exception 'FALHA estoque esperado 3, obtido %', v; end if;
  if (select total from sales) <> 660 then raise exception 'FALHA total esperado 660'; end if;
  -- recebível = 660 - 300 (só o confirmado conta)
  if (select amount from receivables) <> 360 then raise exception 'FALHA recebível esperado 360'; end if;
  if (select count(*) from warranties) <> 1 then raise exception 'FALHA: garantia só do serviço com prazo próprio'; end if;
  if (select sum(amount) from financial_entries) <> 300 then raise exception 'FALHA caixa esperado 300'; end if;
  raise notice 'OK finalização: estoque, total, recebível, garantia e caixa corretos';
end $$;

-- 1) venda não pode ser finalizada duas vezes
do $$ begin
  begin perform public.finalize_sale((select id from sales)); raise exception 'FALHA: finalizou duas vezes';
  exception when others then if sqlerrm like 'FALHA%' then raise; end if; raise notice 'OK dupla finalização bloqueada: %', sqlerrm; end;
end $$;
-- 2) baixa duplicada de estoque bloqueada por índice
do $$ begin
  begin
    insert into stock_movements(product_id, kind, quantity, source_type, source_id, source_line_id)
      select product_id,'saida',-1,'sale',source_id,source_line_id from stock_movements where kind='saida' limit 1;
    raise exception 'FALHA: baixa duplicada aceita';
  exception when unique_violation then raise notice 'OK baixa duplicada bloqueada'; end;
end $$;
-- 3) pagamento duplicado (mesma chave) bloqueado
do $$ begin
  begin insert into payments(direction,method,amount,sale_id,idempotency_key) select 'in','pix',1,id,'k1' from sales;
    raise exception 'FALHA: pagamento duplicado aceito';
  exception when unique_violation then raise notice 'OK pagamento duplicado bloqueado'; end;
end $$;
-- 4) quitar o recebível: pagamento confirmado atualiza o status
insert into payments(direction, method, amount, status, sale_id, receivable_id, paid_at)
  select 'in','pix',360,'confirmado',s.id,r.id,now() from sales s, receivables r;
do $$ begin
  if (select status from receivables) <> 'quitado' then raise exception 'FALHA recebível não quitou'; end if;
  raise notice 'OK recebível quitado por pagamento confirmado';
end $$;
-- 5) ledger imutável
do $$ begin
  begin update financial_entries set amount = 1; raise exception 'FALHA: ledger editável';
  exception when others then if sqlerrm like 'FALHA%' then raise; end if; raise notice 'OK financeiro imutável'; end;
end $$;
-- 6) cancelamento estorna tudo
select public.cancel_sale((select id from sales), 'Teste de cancelamento');
do $$ declare v numeric; begin
  select available into v from product_stock where sku='CAM-01';
  if v <> 5 then raise exception 'FALHA estoque após cancelar esperado 5, obtido %', v; end if;
  if (select coalesce(sum(amount),0) from financial_entries) <> 0 then raise exception 'FALHA caixa deveria zerar'; end if;
  if (select status from warranties) <> 'cancelada' then raise exception 'FALHA garantia'; end if;
  raise notice 'OK cancelamento: estoque 5, caixa zerado, garantia cancelada, histórico preservado (% movimentos)', (select count(*) from stock_movements);
end $$;
-- 7) estoque insuficiente bloqueia venda
insert into sales(customer_id) select id from customers;
insert into sale_items(sale_id, product_id, description, quantity, unit_price)
  select s.id, p.id, p.name, 99, 250 from sales s, products p where s.status='rascunho';
do $$ begin
  begin perform public.finalize_sale((select id from sales where status='rascunho'));
    raise exception 'FALHA: vendeu sem estoque';
  exception when others then if sqlerrm like 'FALHA%' then raise; end if; raise notice 'OK estoque insuficiente bloqueado: %', sqlerrm; end;
end $$;
select 'auditoria' as step, count(*) as registros from audit_log;
