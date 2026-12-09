"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export function GoogleButton() {
  const [loading, setLoading] = useState(false);
  async function go() {
    setLoading(true);
    const { error } = await supabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
    });
    if (error) { setLoading(false); location.href = "/login?erro=oauth"; }
  }
  return (
    <button onClick={go} disabled={loading} className="btn-primary w-full py-3 disabled:opacity-60">
      {loading ? "Redirecionando…" : "Entrar com Google"}
    </button>
  );
}
