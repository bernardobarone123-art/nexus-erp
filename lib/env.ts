// Variáveis lidas só no servidor. OWNER_EMAIL nunca é presumido.
export const ownerEmail = () => (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
export const hasSupabase = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
