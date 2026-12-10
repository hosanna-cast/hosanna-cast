import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readActivation } from "@/lib/activation";

// Robots d'aperçu (WhatsApp…) : une page avec le logo seulement, sans toucher au compte
const PREVIEW_BOT = /^WhatsApp\/|facebookexternalhit|Facebot|TelegramBot|Twitterbot|Slackbot/i;
const preview = (origin) => new Response(`<!doctype html><html><head><meta charset="utf-8"><title>Hosanna Cast</title>
<meta property="og:title" content="Hosanna Cast">
<meta property="og:description" content="Bible verses, songs and announcements on your church screen, controlled live from any device.">
<meta property="og:image" content="${origin}/og-image-v2.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
</head><body></body></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

// Au clic : si la personne n'a pas encore choisi son mot de passe, on crée une session de récupération toute neuve
export async function GET(req) {
  const url = new URL(req.url);
  if (PREVIEW_BOT.test(req.headers.get("user-agent") || "")) return preview(url.origin);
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
