"use server";

import { CURRENCIES } from "@/lib/currency";
import { slugify } from "@/lib/slug";
import { siteUrl } from "@/lib/config";
import { getContext } from "@/lib/context";
import { COLOR_RE, fail, go, str } from "@/lib/form";
import { DEFAULT_BRAND, isReadableBrand } from "@/lib/theme";
import { DATE_RE, addDays, hhmmToMin, mauDateStr, toUtc, weekdayOf } from "@/lib/time";
import { isCountry } from "@/lib/countries";
import { createAdminClient } from "@/lib/supabase/admin";
import { LOGO_BUCKET, LOGO_MAX_BYTES, sniffImage } from "@/lib/logo";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { THEME_COOKIE } from "@/lib/theme-pref";
import { getTr } from "@/lib/lang";

/** Recrée le lien à partir du nom; l'ancien reste redirigé. null = lien inchangé, false = échec. */
async function renameSlug(businessId: string, name: string): Promise<string | null | false> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("businesses").select("slug, old_slugs").eq("id", businessId).single();
  const base = slugify(name);
  if (error) {
    console.error("[lien de réservation]", error.message);
    return false;
  }
  if (base.length < 3 || base === data.slug) return null;
  let next = base;
  const [{ data: used }, { data: former }] = await Promise.all([
    admin.from("businesses").select("id").eq("slug", next).neq("id", businessId).limit(1),
    admin.from("businesses").select("id").contains("old_slugs", [next]).neq("id", businessId).limit(1),
  ]);
  if (used?.length || former?.length) next = `${base.slice(0, 32)}-${Math.random().toString(36).slice(2, 5)}`;
  const old = [...new Set([...((data.old_slugs ?? []) as string[]), data.slug as string])].filter((x) => x !== next);
  const { error: saveError } = await admin.from("businesses").update({ slug: next, old_slugs: old }).eq("id", businessId);
  if (saveError) {
    console.error("[lien de réservation]", saveError.message);
    return false;
  }
  return next;
}

export async function updateBusiness(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("settings.edit")) go("/settings", "error", tr("Seul le propriétaire peut modifier ces informations."));
  const name = str(formData, "name");
  if (!name) go("/settings", "error", tr("Le nom est obligatoire."));
  const country = str(formData, "country");
  if (!isCountry(country)) go("/settings", "error", tr("Choisissez un pays dans la liste."));
  const { data: before } = await supabase.from("businesses").select("name").eq("id", businessId).maybeSingle();
  const { error } = await supabase
    .from("businesses")
    .update({
      name,
      country,
      ...(CURRENCIES.includes(str(formData, "currency")) ? { currency: str(formData, "currency") } : {}),
      email: str(formData, "email") || null,
      phone: str(formData, "phone") || null,
      address: str(formData, "address") || null,
    })
    .eq("id", businessId);
  if (error) fail("/settings", "Modification", error);
  // Nom corrigé, ou mise à jour du lien demandée
  const slug = before?.name !== name || formData.get("update_link") === "on" ? await renameSlug(businessId, name) : null;
  if (slug === false) go("/settings?section=etablissement", "error", tr("Nom enregistré, mais le lien n'a pas pu changer. Vérifiez que supabase-civilite.sql a été exécuté."));
  if (slug) go("/settings?section=etablissement", "ok", tr("Votre lien de réservation a changé : {link}", { link: `${siteUrl()}/book/${slug}` }));
  go("/settings", "ok", tr("Informations enregistrées."));
}

/** Option "Confirmation automatique" des réservations en ligne (désactivée par défaut). */
export async function updateAutoConfirm(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("settings.edit")) go("/settings", "error", tr("Seul le propriétaire peut modifier ce réglage."));
  const { error } = await supabase
    .from("businesses")
    .update({ auto_confirm: formData.get("auto_confirm") === "on" })
    .eq("id", businessId);
  if (error) {
    console.error("[auto_confirm]", error.code, error.message);
    go("/settings", "error", tr("Impossible d'enregistrer : la base de données doit d'abord être mise à jour (voir le fichier SQL fourni)."));
  }
  go("/settings", "ok", tr("Réglage enregistré."));
}

/** Retire du stockage les anciens fichiers de logo de l'établissement (sauf `keep`). */
async function cleanOldLogos(admin: ReturnType<typeof createAdminClient>, businessId: string, keep?: string) {
  const { data } = await admin.storage.from(LOGO_BUCKET).list(businessId);
  const old = (data ?? []).map((f) => `${businessId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await admin.storage.from(LOGO_BUCKET).remove(old);
}

export async function uploadLogo(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("settings.edit")) go("/settings", "error", tr("Seul le propriétaire peut modifier le logo."));
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) go("/settings", "error", tr("Choisissez une image."));
  const f = file as File;
  if (f.size > LOGO_MAX_BYTES) go("/settings", "error", tr("Image trop lourde (500 Ko maximum)."));
  const bytes = new Uint8Array(await f.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) go("/settings", "error", tr("Format non accepté : PNG, JPG ou WebP uniquement."));

  const admin = createAdminClient();
  const path = `${businessId}/logo-${Date.now()}.${kind!.ext}`;
  const opts = { contentType: kind!.mime, cacheControl: "31536000" };
  let up = await admin.storage.from(LOGO_BUCKET).upload(path, bytes, opts);
  if (up.error && /not found|bucket/i.test(up.error.message)) {
    // Premier envoi: on crée le bucket public puis on réessaie
    await admin.storage.createBucket(LOGO_BUCKET, {
      public: true,
      fileSizeLimit: LOGO_MAX_BYTES,
      allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
    });
    up = await admin.storage.from(LOGO_BUCKET).upload(path, bytes, opts);
  }
  if (up.error) fail("/settings", "Envoi du logo", up.error);

  const url = admin.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.from("businesses").update({ logo_url: url }).eq("id", businessId);
  if (error) fail("/settings", "Enregistrement du logo", error);
  await cleanOldLogos(admin, businessId, path);
  revalidatePath("/", "layout");
  go("/settings", "ok", tr("Logo enregistré."));
}

export async function updateBranding(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("settings.edit")) go("/settings", "error", tr("Seul le propriétaire peut modifier l'apparence."));
  const color = str(formData, "brand_color").toLowerCase();
  if (color && !COLOR_RE.test(color)) go("/settings", "error", tr("Couleur invalide."));
  if (color && !isReadableBrand(color)) go("/settings", "error", tr("Cette couleur est trop claire : le texte blanc des boutons serait illisible. Choisissez une teinte plus foncée."));
  const welcome = str(formData, "welcome_message").slice(0, 300);
  const { error } = await supabase
    .from("businesses")
    .update({ brand_color: !color || color === DEFAULT_BRAND ? null : color, welcome_message: welcome || null })
    .eq("id", businessId);
  if (error) fail("/settings", "Enregistrement de l'apparence", error);
  revalidatePath("/", "layout");
  go("/settings", "ok", tr("Apparence enregistrée."));
}

export async function removeLogo() {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("settings.edit")) go("/settings", "error", tr("Seul le propriétaire peut modifier le logo."));
  const { error } = await supabase.from("businesses").update({ logo_url: null }).eq("id", businessId);
  if (error) fail("/settings", "Suppression du logo", error);
  await cleanOldLogos(createAdminClient(), businessId);
  revalidatePath("/", "layout");
  go("/settings", "ok", tr("Logo supprimé."));
}

/** Ajoute en une fois les jours fériés cochés (liste intégrée ou recherche en ligne) comme fermetures de l'établissement. */
export async function addHolidays(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("settings.edit")) go("/settings", "error", tr("Seul le propriétaire peut modifier les fermetures."));
  const picks = [...new Set(formData.getAll("pick").map((v) => Number(v)))].filter((n) => Number.isInteger(n) && n >= 0 && n < 100);
  if (!picks.length) go("/settings", "error", tr("Cochez au moins un jour férié."));

  const rows: { business_id: string; staff_id: null; starts_at: string; ends_at: string; reason: string | null }[] = [];
  const seen = new Set<string>();
  for (const i of picks) {
    const date = str(formData, `d_${i}`);
    if (!DATE_RE.test(date) || seen.has(date)) continue;
    seen.add(date);
    rows.push({
      business_id: businessId,
      staff_id: null,
      starts_at: toUtc(date, "00:00").toISOString(),
      ends_at: toUtc(addDays(date, 1), "00:00").toISOString(),
      reason: str(formData, `r_${i}`).slice(0, 100) || null,
    });
  }
  if (!rows.length) go("/settings", "error", tr("Dates invalides."));

  // On n'ajoute pas deux fois la même journée de fermeture
  const { data: existing } = await supabase
    .from("time_off")
    .select("starts_at")
    .eq("business_id", businessId)
    .is("staff_id", null);
  const have = new Set((existing ?? []).map((e: { starts_at: string }) => new Date(e.starts_at).getTime()));
  const fresh = rows.filter((r) => !have.has(new Date(r.starts_at).getTime()));
  if (!fresh.length) go("/settings", "ok", tr("Ces jours étaient déjà ajoutés."));

  const { error } = await supabase.from("time_off").insert(fresh);
  if (error) fail("/settings", "Ajout", error);
  go("/settings", "ok", fresh.length === 1 ? tr("1 jour férié ajouté.") : tr("{n} jours fériés ajoutés.", { n: fresh.length }));
}

// Petit générateur pseudo-aléatoire déterministe (pour que la démo soit toujours la même)
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

const DEMOS = {
  dentist: {
    services: [
      { name: "Consultation", duration_min: 30, price: 150000 },
      { name: "Détartrage", duration_min: 45, price: 250000 },
      { name: "Soin de carie", duration_min: 60, price: 350000 },
      { name: "Contrôle", duration_min: 20, price: 80000 },
    ],
    staff: [
      { name: "Dr Anaïs Laurent", title: "Chirurgien-dentiste", color: "#2563eb" },
      { name: "Dr Kevin Ramsamy", title: "Chirurgien-dentiste", color: "#16a34a" },
    ],
  },
  salon: {
    services: [
      { name: "Coupe femme", duration_min: 45, price: 80000 },
      { name: "Coupe homme", duration_min: 30, price: 40000 },
      { name: "Coloration", duration_min: 60, price: 180000 },
      { name: "Brushing", duration_min: 30, price: 50000 },
    ],
    staff: [
      { name: "Priya", title: "Coiffeuse", color: "#db2777" },
      { name: "Jordan", title: "Coiffeur", color: "#ea580c" },
    ],
  },
} as const;

const CLIENT_NAMES = [
  "Priya Doorgakant",
  "Kevin Lagesse",
  "Anita Beeharry",
  "Jean-Luc Rivet",
  "Sarah Gungadin",
  "Mohammed Jeewa",
  "Marie-Ange Ah-Kine",
  "Vikash Ramdin",
  "Laura Sooben",
  "Nathan Pillay",
  "Shanti Bundhun",
  "Olivier Lan",
];

/** Remet le compte à zéro (rendez-vous, clients, équipe, services, horaires) pour pouvoir recharger une démo propre. */
export async function resetData(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("data.reset")) go("/settings", "error", tr("Seul le propriétaire peut réinitialiser les données."));
  if (!["SUPPRIMER", "DELETE"].includes(str(formData, "confirm").toUpperCase())) go("/settings", "error", tr("Tapez SUPPRIMER pour confirmer la réinitialisation."));

  // Ordre important: d'abord ce qui dépend des autres données
  const steps: [string, () => PromiseLike<{ error: { message?: string; code?: string } | null }>][] = [
    ["reminders", () => supabase.from("reminders").delete().eq("business_id", businessId)],
    ["appointments", () => supabase.from("appointments").delete().eq("business_id", businessId)],
    ["staff_services", () => supabase.from("staff_services").delete().eq("business_id", businessId)],
    ["working_hours", () => supabase.from("working_hours").delete().eq("business_id", businessId)],
    // Congés des membres seulement: les fermetures de l'établissement sont conservées
    ["time_off", () => supabase.from("time_off").delete().eq("business_id", businessId).not("staff_id", "is", null)],
    ["staff", () => supabase.from("staff").delete().eq("business_id", businessId)],
    ["services", () => supabase.from("services").delete().eq("business_id", businessId)],
    ["clients", () => supabase.from("clients").delete().eq("business_id", businessId)],
  ];
  for (const [table, run] of steps) {
    const { error } = await run();
    if (error) fail("/settings", `Réinitialisation (${table})`, error);
  }
  revalidatePath("/", "layout");
  go("/settings", "ok", tr("Données réinitialisées. Vous pouvez recharger une démo ou commencer à zéro."));
}

export async function loadDemo(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, can } = await getContext();
  if (!can("data.reset")) go("/settings", "error", tr("Seul le propriétaire peut charger la démo."));
  const kind = str(formData, "kind") === "salon" ? "salon" : "dentist";
  const demo = DEMOS[kind];

  const [{ count: sCount }, { count: stCount }, { count: cCount }] = await Promise.all([
    supabase.from("services").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    supabase.from("staff").select("id", { count: "exact", head: true }).eq("business_id", businessId),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("business_id", businessId),
  ]);
  if ((sCount ?? 0) + (stCount ?? 0) + (cCount ?? 0) > 0) {
    go("/settings", "error", tr("La démo ne peut être chargée que sur un compte vide (aucun service, membre ou client)."));
  }

  const { data: services, error: e1 } = await supabase
    .from("services")
    .insert(
      demo.services.map((s) => ({
        business_id: businessId,
        name: s.name,
        duration_min: s.duration_min,
        price_minor: s.price,
      })),
    )
    .select("id, duration_min, price_minor");
  if (e1 || !services) fail("/settings", "Démo", e1);

  const { data: staff, error: e2 } = await supabase
    .from("staff")
    .insert(demo.staff.map((s) => ({ business_id: businessId, active: true, bookable_online: true, ...s })))
    .select("id");
  if (e2 || !staff) fail("/settings", "Démo", e2);

  const links = staff!.flatMap((st) => services!.map((sv) => ({ business_id: businessId, staff_id: st.id, service_id: sv.id })));
  const { error: e3 } = await supabase.from("staff_services").insert(links);
  if (e3) fail("/settings", "Démo", e3);

  // Horaires: lundi-vendredi 9h-12h30 / 13h30-17h30, samedi 9h-13h
  const hours: { business_id: string; staff_id: string; weekday: number; start_minute: number; end_minute: number }[] = [];
  for (const st of staff!) {
    for (let wd = 1; wd <= 5; wd++) {
      hours.push({ business_id: businessId, staff_id: st.id, weekday: wd, start_minute: hhmmToMin("09:00"), end_minute: hhmmToMin("12:30") });
      hours.push({ business_id: businessId, staff_id: st.id, weekday: wd, start_minute: hhmmToMin("13:30"), end_minute: hhmmToMin("17:30") });
    }
    hours.push({ business_id: businessId, staff_id: st.id, weekday: 6, start_minute: hhmmToMin("09:00"), end_minute: hhmmToMin("13:00") });
  }
  const { error: e4 } = await supabase.from("working_hours").insert(hours);
  if (e4) fail("/settings", "Démo", e4);

  const { data: clients, error: e5 } = await supabase
    .from("clients")
    .insert(
      CLIENT_NAMES.map((n, i) => ({
        business_id: businessId,
        full_name: n,
        phone: `5${String(7000000 + i * 111113).slice(0, 7)}`,
      })),
    )
    .select("id");
  if (e5 || !clients) fail("/settings", "Démo", e5);

  // Rendez-vous: 14 jours passés + 7 jours à venir. Créneaux d'une heure, jamais de chevauchement.
  const rand = rng(42);
  const today = mauDateStr(new Date());
  const now = Date.now();
  const rows: Record<string, unknown>[] = [];
  for (let d = -14; d <= 7; d++) {
    const date = addDays(today, d);
    const wd = weekdayOf(date);
    if (wd === 0) continue;
    const startTimes = wd === 6 ? ["09:00", "10:00", "11:00", "12:00"] : ["09:00", "10:00", "11:00", "14:00", "15:00", "16:00"];
    for (const st of staff!) {
      for (const t of startTimes) {
        if (rand() < 0.35) continue;
        const sv = services![Math.floor(rand() * services!.length)];
        const cl = clients![Math.floor(rand() * clients!.length)];
        const startsAt = toUtc(date, t);
        const endsAt = new Date(startsAt.getTime() + sv.duration_min * 60_000);
        let status: string;
        if (endsAt.getTime() < now) status = rand() < 0.14 ? "no_show" : "done";
        else status = rand() < 0.15 ? "pending" : "confirmed";
        rows.push({
          business_id: businessId,
          client_id: cl.id,
          staff_id: st.id,
          service_id: sv.id,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          status,
          source: status === "pending" ? "online" : "internal",
          price_minor: sv.price_minor,
        });
      }
    }
  }
  const { error: e6 } = await supabase.from("appointments").insert(rows);
  if (e6) fail("/settings", "Démo", e6);

  go("/dashboard", "ok", tr("Données de démonstration chargées."));
}

/** Couleur personnelle: change seulement l'affichage de cet utilisateur (cookie), jamais celle de l'établissement. */
export async function setMyTheme(formData: FormData) {
  const tr = await getTr();
  await getContext(); // connexion obligatoire
  const color = str(formData, "brand_color").toLowerCase();
  if (!COLOR_RE.test(color)) go("/settings", "error", tr("Couleur invalide."));
  if (!isReadableBrand(color)) go("/settings", "error", tr("Cette couleur est trop claire : le texte blanc des boutons serait illisible. Choisissez une teinte plus foncée."));
  (await cookies()).set(THEME_COOKIE, color, { path: "/", maxAge: 31536000, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  revalidatePath("/", "layout");
  go("/settings", "ok", tr("Couleur enregistrée."));
}

export async function resetMyTheme() {
  const tr = await getTr();
  await getContext();
  (await cookies()).delete(THEME_COOKIE);
  revalidatePath("/", "layout");
  go("/settings", "ok", tr("Couleur de l'établissement rétablie."));
}
