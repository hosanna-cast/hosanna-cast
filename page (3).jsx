import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeRole } from "@/lib/roles";
import { getLocale } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";
import Dashboard from "./Dashboard";

export const dynamic = "force-dynamic";
const DAY = 86400000;

// Supabase renvoie 1000 lignes au maximum par requête : on lit page par page
async function all(db, table, cols, order) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(cols).order(order).range(from, from + 999);
    if (error) throw new Error(`${table} : ${error.message}`);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
async function allUsers(db) {
  const out = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    out.push(...data.users);
    if (data.users.length < 1000) return out;
  }
}

async function load(db) {
  const [churches, members, profiles, users, library, plans, ads, off] = await Promise.all([
    all(db, "churches", "*", "id"),
    all(db, "memberships", "user_id, church_id, role", "user_id"),
    all(db, "profiles", "*", "user_id"),
    allUsers(db),
    all(db, "library_items", "church_id, kind", "id"),
    all(db, "service_plans", "church_id", "id").catch(() => []),     // tables optionnelles
    all(db, "announcements", "church_id", "id").catch(() => []),
    all(db, "church_status", "church_id", "church_id"),        // demande superadmin-eglises.sql
  ]);
  const U = new Map(users.map((u) => [u.id, u]));
  const P = new Map(profiles.map((p) => [p.user_id, p]));
  const since = (iso, days) => !!iso && Date.now() - new Date(iso).getTime() < days * DAY;

  // on n'envoie au navigateur que ce qui est affiché (jamais le jeton d'écran)
  const rows = churches.map((c) => {
    const team = members.filter((m) => m.church_id === c.id).map((m) => ({ ...m, u: U.get(m.user_id), p: P.get(m.user_id) }));
    const dates = (k) => team.map((m) => m.u?.[k]).filter(Boolean).sort();
    const last = dates("last_sign_in_at").at(-1) || null;
    const lib = library.filter((x) => x.church_id === c.id);
    return {
      id: c.id, name: c.name || "", city: c.city || "", country: c.country || "",
      created: c.created_at || dates("created_at")[0] || null, last, quiet: !since(last, 30),
      users: team.length,
      roles: team.reduce((a, m) => { const r = normalizeRole(m.role); a[r] = (a[r] || 0) + 1; return a; }, {}),
      disabled: off.some((x) => x.church_id === c.id),
      protected: team.some((m) => m.u?.app_metadata?.superadmin),
      members: team.map((m) => ({ id: m.user_id, email: m.u?.email || "", phone: m.p?.phone || "", role: normalizeRole(m.role), last: m.u?.last_sign_in_at || null })),
      chants: lib.filter((x) => x.kind === "chants").length, notes: lib.filter((x) => x.kind === "notes").length,
      plans: plans.filter((x) => x.church_id === c.id).length, ads: ads.filter((x) => x.church_id === c.id).length,
    };
  }).sort((a, b) => String(b.created).localeCompare(String(a.created)));

  const ids = new Set(members.map((m) => m.user_id));
  const team = users.filter((u) => ids.has(u.id));
  const stats = {
    churches: rows.length, users: team.length,
    avg: rows.length ? Math.round((members.length / rows.length) * 10) / 10 : 0,
    active7: team.filter((u) => since(u.last_sign_in_at, 7)).length,
    active30: team.filter((u) => since(u.last_sign_in_at, 30)).length,
    new30: rows.filter((r) => since(r.created, 30)).length,
    pending: team.filter((u) => u.app_metadata?.must_change_password).length,
  };
  return { rows, stats };
}

// Réservé au superadmin : les autres reçoivent une page « introuvable »
export default async function SuperAdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.must_change_password) redirect("/change-password");
  if (user.app_metadata?.superadmin !== true) notFound();

  const t = makeT(await getLocale());
  const db = createAdminClient();
  let data, problem = db ? "" : t("api.keyMissing");
  if (db) try { data = await load(db); } catch (e) { problem = e.message; }
  if (problem) return <main className="min-h-screen p-6 text-amber-300">{t("sa.error", { msg: problem })}</main>;
  return <Dashboard {...data} />;
}
