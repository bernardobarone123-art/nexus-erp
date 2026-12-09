# Nexus One

Publicação online: veja [DEPLOY.md](./DEPLOY.md). Abaixo, o uso em desenvolvimento local.

## Rodando
1. Crie um projeto no Supabase e um cliente OAuth no Google Cloud (redirect: `<SUPABASE_URL>/auth/v1/callback`); ative Google em Auth > Providers.
2. Copie `.env.example` para `.env.local` e preencha (inclua `OWNER_EMAIL`).
3. Aplique `supabase/migrations/*.sql` em ordem (SQL Editor ou `supabase db push`).
4. Registre o dono: `OWNER_EMAIL=seu@gmail.com node scripts/seed-owner.mjs` e execute o SQL impresso.
5. `npm install && npm run dev`.

## Logomarca
Coloque os arquivos oficiais em `public/brand/`: `logo-nexus-one.png`, `logo-compact.png` e substitua `icon-192.png`/`icon-512.png` (hoje provisórios).

## Testes do banco
`npm run test:db` (PostgreSQL local): venda, estoque, caixa, estorno, duplicidade, imutabilidade e RLS.

## Testes
- `npm test`: unitários (validadores, CPF/CNPJ, dinheiro pt-BR, mapas, CEP, períodos).
- `bash supabase/tests/api_up.sh && npm run test:api`: integração real dos cadastros contra PostgreSQL + PostgREST locais (mesma API do Supabase), incluindo RLS com usuário intruso e anônimo.
- `npm run test:db`: regras transacionais de venda/estoque/caixa em SQL puro.
