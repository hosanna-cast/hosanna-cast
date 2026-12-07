import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Lien reçu par email (confirmation d'inscription, mot de passe oublié).
// Deux formats acceptés : ?code=… (PKCE, le défaut) et ?token_hash=…&type=… (modèle d'email personnalisé,
// fonctionne même si le lien est ouvert dans un autre navigateur que celui de la demande).
const TYPES = ["recovery", "signup", "email", "invite", "magiclink", "email_change"];

// « next » : uniquement un chemin de CE site (jamais d'adresse externe → pas de redirection ouverte)
function safeNext(n, origin) {
  const s = String(n || "");
  if (!s.startsWith("/") || s.startsWith("//") || s.includes("\\")) return "/control";
  try {
    const u = new URL(s, origin);
    return u.origin === origin ? u.pathname + u.search : "/control";
  } catch { return "/control"; }
}

export async function GET(req) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  let next = safeNext(url.searchParams.get("next"), url.origin);
  if (type === "recovery") next = "/reset-password";     // un lien « mot de passe oublié » mène toujours au choix du nouveau mot de passe

  let error = null;
  if (tokenHash && TYPES.includes(type)) {
    const supabase = await createClient();
    ({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }));
  } else if (code) {
    const supabase = await createClient();
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  }
  if (error) return NextResponse.redirect(new URL("/login?link=invalid", url.origin));   // lien expiré, déjà utilisé ou invalide
  return NextResponse.redirect(new URL(next, url.origin));
}
