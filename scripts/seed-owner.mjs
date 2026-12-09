// Registra o e-mail do proprietário no banco (uma vez, na configuração).
// Uso: OWNER_EMAIL=... DATABASE_URL=... node scripts/seed-owner.mjs   (ou cole o SQL abaixo no SQL Editor do Supabase)
const email = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
if (!email) { console.error("Defina OWNER_EMAIL (não vou presumir o e-mail)."); process.exit(1); }
console.log(`insert into public.owner_profile(email) values ('${email.replace(/'/g, "''")}') on conflict do nothing;`);
