import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getT } from "@/lib/i18n/server";

const fail = (error, status = 400) => NextResponse.json({ error }, { status });

// Fichiers d'annonces de l'église (rangés dans le dossier <id de l'église>)
async function removeFiles(db, folder) {
  const bucket = db.storage.from("announcements");
  for (;;) {
    const { data } = await bucket.list(folder, { limit: 100 });
    if (!data?.length) return;
    const { error } = await bucket.remove(data.map((f) => `${folder}/${f.name}`));
    if (error) return;
  }
}

export async function POST(req) {
  const t = await getT();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail(t("api.loginRequired"), 401);
  if (user.app_metadata?.superadmin !== true) return fail(t("api.adminOnly"), 403);
  const db = createAdminClient();
  if (!db) return fail(t("api.keyMissing"), 500);

  const { id, action, confirm } = await req.json().catch(() => ({}));
  if (!["disable", "enable", "delete"].includes(action)) return fail("action");
  const { data: church } = await db.from("churches").select("id, name").eq("id", id).maybeSingle();
  if (!church) return fail(t("sa.none"), 404);

  if (action === "enable") {
    const { error } = await db.from("church_status").delete().eq("church_id", id);
    return error ? fail(error.message, 500) : NextResponse.json({ ok: true });
  }

  const { data: team, error: e0 } = await db.from("memberships").select("user_id").eq("church_id", id);
  if (e0) return fail(e0.message, 500);
  const accounts = [];
  for (const m of team) {
    const { data } = await db.auth.admin.getUserById(m.user_id);
    if (data?.user) accounts.push(data.user);
  }
  // l'église d'un superadmin ne peut être ni désactivée ni supprimée
  if (accounts.some((u) => u.app_metadata?.superadmin)) return fail(t("sa.protected"), 403);

  if (action === "disable") {
    const { error } = await db.from("church_status").upsert({ church_id: id });
    if (error) return fail(error.message, 500);
    await db.from("invites").delete().eq("church_id", id);
    return NextResponse.json({ ok: true });
  }

  // suppression : le nom doit être retapé à l'identique
  if (String(confirm || "").trim() !== String(church.name || "").trim()) return fail(t("sa.nameMismatch"));
  const { error } = await db.rpc("superadmin_delete_church", { c: id });
  if (error) return fail(error.message, 500);
  await removeFiles(db, id);
  let left = 0;
  for (const u of accounts) {
    const { count, error: e1 } = await db.from("memberships").select("user_id", { count: "exact", head: true }).eq("user_id", u.id);
    if (e1 || count) continue;                       // membre d'une autre église : on garde son compte
    await db.from("profiles").delete().eq("user_id", u.id);
    const { error: e2 } = await db.auth.admin.deleteUser(u.id);
    if (e2) left++;
  }
  return NextResponse.json({ ok: true, warning: left ? t("sa.accountsLeft", { n: left }) : "" });
}
