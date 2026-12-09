#!/usr/bin/env bash
# Sobe PostgreSQL + PostgREST locais (imitando a API do Supabase) para testes de integração.
set -e; cd "$(dirname "$0")/.."
pkill -x postgrest 2>/dev/null || true; pkill -f "tests/proxy.mjs" 2>/dev/null || true
pg_ctlcluster 16 main start 2>/dev/null || true; sleep 2
DB=nexus_api
su postgres -c "psql -q -c 'drop database if exists $DB' -c 'create database $DB'" 2>/dev/null
q(){ su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB -f $PWD/$1" >/dev/null; }
q tests/00_stub_auth.sql; for f in migrations/*.sql; do q $f; done
su postgres -c "psql -q -d $DB" >/dev/null <<'SQL'
create role authenticator login noinherit password 'pw';
grant anon, authenticated to authenticator;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
insert into owner_profile(email) values ('dono@exemplo.com');
SQL
cat > /tmp/pgrst.conf <<CONF
db-uri = "postgres://authenticator:pw@localhost:5432/$DB"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "super-secret-jwt-key-with-at-least-32-chars"
server-port = 3200
CONF
setsid nohup /tmp/postgrest /tmp/pgrst.conf >/tmp/postgrest.log 2>&1 &
setsid nohup node tests/proxy.mjs >/tmp/proxy.log 2>&1 &
sleep 3; curl -s -m 5 localhost:3200/ -o /dev/null -w "postgrest http %{http_code}\n"
