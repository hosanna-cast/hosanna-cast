import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isChurchDisabled } from "@/lib/churchStatus";
import { createAdminClient } from "@/lib/supabase/admin";
import { ROLE_IDS, normalizeRole } from "@/lib/roles";
import { getT } from "@/lib/i18n/server";
import { deliver } from "@/lib/welcomeMessage";

const fail = (error, status = 400) => NextResponse.json({ error }, { status });
// téléphone : « +230 5712 3456 » (indicatif compris), vide = aucun
const cleanTel = (v) => { const s = String(v || "").replace(/[^\d+\s().-]/g, "").trim().slice(0, 30); return s.replace(/\D/g, "").length >= 4 ? s : null; };

// Vérifie que l'appelant est administrateur et retrouve la personne visée (de la même église)
async function guard(target, t) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { err: fail(t("api.loginRequired"), 401) };
  const { data: m } = await supabase.from("memberships").select("church_id, role").eq("user_id", user.id).limit(1).maybeSingle();
  if (!m || normalizeRole(m.role) !== "admin") return { err: fail(t("api.adminOnly"), 403) };
  if (await isChurchDisabled(m.church_id)) return { err: fail(t("sus.title"), 403) };
  if (!target) return { err: fail(t("api.targetMissing")) };
  const admin = createAdminClient();
  if (!admin) return { err: fail(t("api.keyMissing"), 500) };
  const { data: row } = await admin.from("memberships").select("role").eq("user_id", target).eq("church_id", m.church_id).maybeSingle();
  if (!row) return { err: fail(t("api.notYourChurch"), 404) };
  // le compte superadmin ne peut être modifié par personne d'autre (sinon on pourrait en prendre le contrôle)
  if (target !== user.id) {
    const { data: tu } = await admin.auth.admin.getUserById(target);
    if (tu?.user?.app_metadata?.superadmin) return { err: fail(t("api.protectedAccount"), 403) };
  }
  return { user, m, admin, targetRole: normalizeRole(row.role) };
}

// Il doit toujours rester au moins un administrateur
async function lastAdmin(admin, churchId) {
  const { count } = await admin.from("memberships").select("user_id", { count: "exact", head: true })
    .eq("church_id", churchId).in("role", ["owner", "admin"]);
  return (count ?? 0) <= 1;
}

// Modifier un profil : prénom, nom, email, profil (rôle)
export async function PATCH(req) {
  const b = await req.json().catch(() => ({}));
  const t = await getT();
  const g = await guard(b.userId, t);
  if (g.err) return g.err;
  const { user, m, admin, targetRole } = g;

  const first = String(b.first || "").trim();
  const last = String(b.last || "").trim();
  const email = String(b.email || "").trim().toLowerCase();
  const role = b.role;
  if (!first) return fail(t("api.firstRequired"));
  if (!email.includes("@")) return fail(t("api.emailInvalid"));
  if (!ROLE_IDS.includes(role)) return fail(t("api.unknownRole"));
  if (targetRole === "admin" && role !== "admin" && (await lastAdmin(admin, m.church_id)))
    return fail(t("api.keepOneAdmin"));

  // compte (email)
  const { data: cur, error: e0 } = await admin.auth.admin.getUserById(b.userId);
  if (e0 || !cur?.user) return fail(t("api.accountNotFound"), 404);
  const attrs = {};
  if (email !== (cur.user.email || "").toLowerCase()) { attrs.email = email; attrs.email_confirm = true; }
  if (Object.keys(attrs).length) {
    const { error } = await admin.auth.admin.updateUserById(b.userId, attrs);
    if (error) return fail(/already|registered|exists/i.test(error.message) ? t("api.emailExists") : error.message);
  }

  // profil (rôle) et nom
  const { error: e1 } = await admin.from("memberships").update({ role }).eq("user_id", b.userId).eq("church_id", m.church_id);
  if (e1) return fail(e1.message, 500);
  const { data: upd } = await admin.from("profiles").update({ first_name: first, last_name: last }).eq("user_id", b.userId).select("user_id");
  if (!upd?.length) await admin.from("profiles").insert({ user_id: b.userId, first_name: first, last_name: last });
  if ("phone" in b) {
    const { error: e3 } = await admin.from("profiles").update({ phone: cleanTel(b.phone) }).eq("user_id", b.userId);
    if (e3) return fail(/phone/i.test(e3.message) ? t("api.phoneColumnMissing") : e3.message, 500);
  }

  return NextResponse.json({ ok: true });
}

// Renvoyer le lien « choisir mon mot de passe » (e-mail ou WhatsApp)
export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const t = await getT();
  const g = await guard(b.userId, t);
  if (g.err) return g.err;
  const { user, m, admin, targetRole } = g;
  if (!["email", "whatsapp"].includes(b.channel)) return fail(t("msg.channelRequired"));
  if (b.userId === user.id) return fail(t("msg.self"));
  const [{ data: u }, { data: p }, { data: ch }] = await Promise.all([
    admin.auth.admin.getUserById(b.userId),
    admin.from("profiles").select("first_name, last_name").eq("user_id", b.userId).maybeSingle(),
    admin.from("churches").select("name").eq("id", m.church_id).maybeSingle(),
  ]);
  if (!u?.user) return fail(t("api.accountNotFound"), 404);
  // tant qu'aucun mot de passe n'est choisi, la console reste fermée
  await admin.auth.admin.updateUserById(b.userId, { app_metadata: { ...(u.user.app_metadata || {}), must_change_password: true } });
  const sent = await deliver(req, { userId: b.userId, channel: b.channel, reset: b.reset === true, locale: b.locale, role: targetRole, email: u.user.email,
    name: [p?.first_name, p?.last_name].filter(Boolean).join(" "), church: ch?.name || "" });
  return NextResponse.json({ ok: true, sent });
}

// Supprimer un profil : le compte est supprimé définitivement
export async function DELETE(req) {
  const b = await req.json().catch(() => ({}));
  const t = await getT();
  const g = await guard(b.userId, t);
  if (g.err) return g.err;
  const { user, m, admin, targetRole } = g;

  if (b.userId === user.id) return fail(t("api.cannotDeleteSelf"));
  if (targetRole === "admin" && (await lastAdmin(admin, m.church_id))) return fail(t("api.keepOneAdmin"));

  const { error: e1 } = await admin.from("memberships").delete().eq("user_id", b.userId).eq("church_id", m.church_id);
  if (e1) return fail(e1.message, 500);
  await admin.from("profiles").delete().eq("user_id", b.userId);
  const { error: e2 } = await admin.auth.admin.deleteUser(b.userId);
  if (e2) return fail(t("api.removedButNotDeleted", { msg: e2.message }), 500);

  return NextResponse.json({ ok: true });
}
