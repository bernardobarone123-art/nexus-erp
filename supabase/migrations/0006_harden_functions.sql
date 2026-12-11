-- NEXUS ONE · 0006 · Funções internas não ficam expostas a visitantes anônimos pela API
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema public grant execute on functions to authenticated;
