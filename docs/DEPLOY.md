# Publicação do Nexus One (Vercel + Supabase)

## Estado atual da publicação
- Supabase: projeto `nexus-one` (região São Paulo), migrações 0001–0006 aplicadas, dono registrado.
- Vercel: projeto `nexus-one` ligado ao repositório `bernardobarone123-art/nexus-erp` (branch `main`); cada push publica automaticamente.
- Variáveis de produção já configuradas na Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `OWNER_EMAIL`.
- Pendente: provedor Google no Supabase Auth (Client ID/Secret do Google Cloud) e URLs de redirecionamento.

**Endereço de acesso:** a Vercel cria `https://<nome-do-projeto>.vercel.app` ao importar o repositório
(ex.: `https://nexus-one.vercel.app`, se o nome estiver livre — a Vercel mostra o endereço final).
Um domínio próprio (ex.: `app.seudominio.com.br`) pode ser ligado depois em Vercel › Settings › Domains.

Ordem recomendada (cerca de 30 minutos). Nada abaixo exige instalar programas.

## 1. Supabase (banco de dados)
1. supabase.com › **New project**. Região: **South America (São Paulo)**. Guarde a senha do banco.
2. **SQL Editor** › New query › cole o conteúdo de `supabase/bundle.sql` (gerado por `scripts/bundle-sql.sh` a partir das migrações) › **Run**.
3. Ainda no SQL Editor, registre o proprietário (troque pelo seu e-mail Google):
   `insert into public.owner_profile(email) values ('seu-email@gmail.com');`
4. **Project Settings › API**: copie a *Project URL* e a chave *anon public*. (Não use a `service_role` agora.)

## 2. Google (login)
1. console.cloud.google.com › novo projeto › **APIs e serviços › Tela de permissão OAuth**: tipo *Externo*; adicione seu e-mail como usuário de teste (ou publique o app).
2. **Credenciais › Criar credenciais › ID do cliente OAuth › Aplicativo da Web**.
   *URI de redirecionamento autorizado:* `https://<REF-DO-PROJETO>.supabase.co/auth/v1/callback`.
3. Copie o *Client ID* e o *Client Secret*.
4. Supabase › **Authentication › Providers › Google**: ative e cole os dois valores.

## 3. Vercel (site)
1. vercel.com › **Add New › Project** › importe `bernardobarone123-art/nexus-erp`.
2. Em **Environment Variables** (Production), cadastre:

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL do Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave anon public |
| `OWNER_EMAIL` | seu e-mail Google (o mesmo do passo 1.3) |
| `NEXT_PUBLIC_SITE_URL` | endereço final do site (`https://….vercel.app`) |

3. **Deploy**. Região das funções: `gru1` (São Paulo), definida em `vercel.json`.
4. Supabase › **Authentication › URL Configuration**: *Site URL* = endereço do site; em *Redirect URLs* adicione `https://<site>/auth/callback`.

## 4. Conferir antes de usar
1. Abra `https://<site>/api/health`. Deve mostrar `"ok": true` com as quatro verificações verdadeiras.
   `migrations: false` = faltou rodar o SQL; `owner_email: false` = faltou `OWNER_EMAIL` na Vercel.
2. Abra o site › **Entrar com Google** com a conta do `OWNER_EMAIL`. Outra conta cai em "Acesso não autorizado".
3. Cadastre um cliente e um produto de teste, feche o navegador e abra de novo (a sessão deve continuar).

## 5. Instalar no celular (PWA)
- **Android (Chrome):** menu ⋮ › *Instalar app* (ou *Adicionar à tela inicial*).
- **iPhone (Safari):** botão Compartilhar › *Adicionar à Tela de Início*.
O ícone atual é provisório até a logomarca oficial ser colocada em `public/brand/`.

## Atenção: projetos gratuitos do Supabase pausam por inatividade
No plano gratuito, o Supabase **pausa o projeto após cerca de 7 dias sem uso** e o endereço do banco deixa de existir (erro `DNS_PROBE_FINISHED_NXDOMAIN` ou "fetch failed" no `/api/health`).
- Mitigação aplicada: um agendamento diário da Vercel (`vercel.json › crons`) consulta `/api/health`, o que conta como atividade. Não é garantia contra pausas.
- Para uso real da empresa, o recomendado é o plano **Pro** do Supabase (também traz backups diários).
- Para reativar: Supabase › projeto › **Restore project**, ou peça ao Claude.

## Segurança
- A chave *anon* é pública por desenho; quem protege os dados é a RLS (somente o dono, e-mail verificado) — testada em `supabase/tests`.
- Nunca coloque a `service_role` em variável `NEXT_PUBLIC_*`. Ela só será necessária nas etapas de Drive/backup, apenas no servidor.
- O service worker não guarda páginas nem dados privados; offline mostra apenas um aviso.

## Backup (importante)
Este passo-a-passo **não** configura backup. O backup só será considerado ativo depois da rotina para o Drive (Etapa 5) e de uma restauração testada. Até lá, use também os backups do Supabase (plano Pro) ou exportações manuais.
