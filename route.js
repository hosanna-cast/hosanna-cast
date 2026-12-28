import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isChurchDisabled } from "@/lib/churchStatus";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_IDS, normalizeRole } from "@/lib/roles";
import { getT } from "@/lib/i18n/server";
import { randomBytes } from "crypto";
import { deliver } from "@/lib/welcomeMessage";

const fail = (error, status = 400) => NextResponse.json({ error }, { status });
// téléphone : « +230 5712 3456 » (indicatif compris), vide = aucun
const cleanTel = (v) => { const s = String(v || "").replace(/[^\d+\s().-]/g, "").trim().slice(0, 30); return s.replace(/\D/g, "").length >= 4 ? s : null; };

// L'administrateur crée directement le compte d'un membre (email + mot de passe provisoire + profil)
export async function POST(req) {
  const t = await getT();
  // 1) l'appelant doit être un administrateur connecté
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(t("api.loginRequired"), 401);
  const { data: m } = await supabase.from("memberships").select("church_id, role").eq("user_id", user.id).limit(1).maybeSingle();
  if (!m || normalizeRole(m.role) !== "admin") return fail(t("api.adminOnly"), 403);

  if (await isChurchDisabled(m.church_id)) return fail(t("sus.title"), 403);
  // 2) données saisies
  const b = await req.json().catch(() => ({}));
  const first = String(b.first || "").trim();
  const last = String(b.last || "").trim();
  const email = String(b.email || "").trim().toLowerCase();
  const channel = b.channel;
  const password = randomBytes(24).toString("base64url");   // jamais montré : la personne choisit le sien via le lien
  const role = b.role;
  if (!first || !email.includes("@")) return fail(t("api.firstEmailRequired"));
  if (!["email", "whatsapp"].includes(channel)) return fail(t("msg.channelRequired"));
  if (!ROLE_IDS.includes(role)) return fail(t("api.unknownRole"));

  // 3) création du compte (clé « service » à ajouter dans Vercel)
  const admin = createAdminClient();
  if (!admin) {
    // diagnostic (noms seulement, jamais les valeurs) : montre ce que ce déploiement reçoit réellement de Vercel
    const seen = Object.keys(process.env).filter((k) => /SUPABASE|SERVICE/i.test(k)).join(", ") || "aucune";
    return fail(`Clé non reçue par ce déploiement. Environnement : ${process.env.VERCEL_ENV || "inconnu"} · variables Supabase vues : ${seen}`, 500);
  }

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { must_change_password: true } });
  if (error) return fail(/already|registered|exists/i.test(error.message) ? t("api.emailExists") : error.message);
  const uid = data.user.id;

  const { error: e2 } = await admin.from("memberships").insert({ user_id: uid, church_id: m.church_id, role });
  if (e2) { await admin.auth.admin.deleteUser(uid); return fail(e2.message, 500); }

  const { data: upd } = await admin.from("profiles").update({ first_name: first, last_name: last }).eq("user_id", uid).select("user_id");
  if (!upd?.length) await admin.from("profiles").insert({ user_id: uid, first_name: first, last_name: last });
  // à part : si la colonne « phone » n'existe pas encore (supabase/phone.sql), le reste est quand même enregistré
  const phone = cleanTel(b.phone);
  if (phone) await admin.from("profiles").update({ phone }).eq("user_id", uid);

  const { data: ch } = await supabase.from("churches").select("name").eq("id", m.church_id).maybeSingle();
  const sent = await deliver(req, { userId: uid, channel, locale: b.locale, role, email, name: [first, last].filter(Boolean).join(" "), church: ch?.name || "" });
  return NextResponse.json({ ok: true, sent });
}
