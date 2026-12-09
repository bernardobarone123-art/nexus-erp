import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Camada 1 de proteção (a camada 2 é a RLS no banco): só o OWNER_EMAIL com e-mail verificado entra.
const PUBLIC = ["/login", "/acesso-negado", "/auth", "/catalogo", "/manifest.webmanifest", "/brand", "/icon", "/api/health", "/offline.html"];

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBLIC.some((p) => path === p || path.startsWith(p + "/"))) return NextResponse.next();

  const owner = (process.env.OWNER_EMAIL ?? "").trim().toLowerCase();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!owner || !url || !key) return NextResponse.redirect(new URL("/login?erro=config", req.url)); // falha fechada

  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser(); // valida o token no servidor
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const verified = Boolean(user.email_confirmed_at) || user.app_metadata?.provider === "google";
  if (!verified || (user.email ?? "").toLowerCase() !== owner) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/acesso-negado", req.url));
  }
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js).*)"] };
