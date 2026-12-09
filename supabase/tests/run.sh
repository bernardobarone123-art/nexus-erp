#!/usr/bin/env bash
# Recria o banco de teste, aplica as migrações e roda os testes (PostgreSQL local)
set -e; cd "$(dirname "$0")/.."
DB=nexus_test
su postgres -c "psql -q -c 'drop database if exists $DB' -c 'create database $DB'" 2>/dev/null
q(){ su postgres -c "psql -q -v ON_ERROR_STOP=1 -d $DB -f $PWD/$1"; }
q tests/00_stub_auth.sql; for f in migrations/*.sql; do q $f; done
q tests/10_flow.sql; q tests/20_security.sql
