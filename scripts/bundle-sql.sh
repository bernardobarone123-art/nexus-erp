#!/usr/bin/env bash
# Junta as migrações em um único arquivo para colar no SQL Editor do Supabase: supabase/bundle.sql
set -e; cd "$(dirname "$0")/.."
cat supabase/migrations/*.sql > supabase/bundle.sql && echo "gerado supabase/bundle.sql ($(wc -l < supabase/bundle.sql) linhas)"
