import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readActivation } from "@/lib/activation";

// Au clic : si la personne n'a pas encore choisi son mot de passe, on crée une session de récupération toute neuve
export async function GET(req) {
  const url = new URL(req.url);
  const to = (path) => NextResponse.redirect(new URL(path, url.origin));
  const userId = readActivation(url.searchParams.get("k"));
  const admin = createAdminClient();
  if (!userId || !admin) return to("/login?link=invalid");
  const { data } = await admin.auth.admin.getUserById(userId);
  if (!data?.user) return to("/login?link=invalid");
  if (!data.user.app_metadata?.must_change_password) return to("/login");   // déjà fait : simple connexion
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "recovery", email: data.user.email });
  if (error) return to("/login?link=invalid");
  return to(`/auth/callback?type=recovery&token_hash=${encodeURIComponent(link.properties.hashed_token)}`);
}
