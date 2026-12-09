import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.redirect(`${origin}/login?erro=oauth`);
  const { error } = await supabaseServer().auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?erro=oauth`);
  return NextResponse.redirect(`${origin}/dashboard`); // o middleware valida OWNER_EMAIL em seguida
}
