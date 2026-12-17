"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { canManageMember, parseAssignableRole, type Permission } from "@/lib/permissions";
import { memberAccount } from "@/lib/members";
import { siteUrl } from "@/lib/config";
import { waLink } from "@/lib/whatsapp";
import { sendEmail } from "@/lib/email";
import { allow, fingerprint } from "@/lib/rate-limit";
import { setSecurityStep } from "@/lib/security";
import { WELCOME_COOKIE, accessMessage } from "@/lib/staff-access";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEMP_PASSWORD_MAX, TEMP_PASSWORD_MIN, generateTempPassword } from "@/lib/temp-password";
import { audit } from "@/lib/audit";
import { COLOR_RE, fail, go, str, UUID_RE } from "@/lib/form";
import { servicesInBusiness, staffInBusiness } from "@/lib/guards";
import { DATE_RE, TIME_RE, addDays, hhmmToMin, toUtc } from "@/lib/time";
import { getTr } from "@/lib/lang";
import { ownStaff } from "@/lib/leave";

async function requirePerm(permission: Permission, back: string, msg = "Vous n'avez pas le droit de modifier l'équipe.") {
  const ctx = await getContext();
  if (!ctx.can(permission)) go(back, "error", msg);
  return ctx;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Erreur de saisie du formulaire de création: renvoyée au formulaire (sans le recharger) au lieu d'une redirection. */
class FormError extends Error {
  constructor(
    message: string,
    public field?: string,
  ) {
    super(message);
  }
}
const NEW_STAFF_PATH = "/team/new";

/** Erreur de saisie: sur le formulaire de création on la renvoie au formulaire, ailleurs on redirige avec ?error=. */
function bail(back: string, msg: string, field?: string): never {
  if (back === NEW_STAFF_PATH) throw new FormError(msg, field);
  go(back, "error", msg);
}

/** Erreur de base de données sur le formulaire de création (détail journalisé côté serveur, message générique affiché). */
function formFail(tr: Awaited<ReturnType<typeof getTr>>, what: string, error: { message?: string; code?: string } | null | undefined): never {
  console.error(`[${what}]`, error?.code, error?.message);
  let msg = tr("{what} impossible pour le moment. Réessayez dans un instant.", { what: tr(what) });
  if (error?.code === "23505") msg = tr("{what} impossible: cet élément existe déjà.", { what: tr(what) });
  else if (error?.code === "42501") msg = tr("Action non autorisée.");
  throw new FormError(msg);
}

/** Refus de l'index unique « staff_phone_unique » de la base. */
function isPhoneTaken(error: { code?: string; message?: string } | null): boolean {
  return error?.code === "23505" && !!error.message?.includes("staff_phone_unique");
}

/** Email et téléphone d'un intervenant: tous deux obligatoires. */
function staffContact(formData: FormData, back: string, tr: Awaited<ReturnType<typeof getTr>>) {
  const email = str(formData, "email").slice(0, 150).toLowerCase();
  const phone = str(formData, "phone").slice(0, 30);
  if (!email) bail(back, tr("L'email est obligatoire."), "email");
  if (!EMAIL_RE.test(email)) bail(back, tr("Adresse email invalide pour ce membre."), "email");
  if (!phone) bail(back, tr("Le téléphone est obligatoire."), "phone");
  return { email, phone };
}

type HourRow = { business_id: string; staff_id: string; weekday: number; start_minute: number; end_minute: number };

/** Lit les champs h_{jour}_{s1,e1,s2,e2} du formulaire. Redirige vers `back` si une plage est invalide. */
function parseHourRows(formData: FormData, businessId: string, staffId: string, back: string, tr: Awaited<ReturnType<typeof getTr>>): HourRow[] {
  const rows: HourRow[] = [];
  for (let wd = 0; wd < 7; wd++) {
    for (const n of [1, 2]) {
      const s = str(formData, `h_${wd}_s${n}`);
      const e = str(formData, `h_${wd}_e${n}`);
      if (!s && !e) continue;
      if (!TIME_RE.test(s) || !TIME_RE.test(e) || hhmmToMin(e) <= hhmmToMin(s)) {
        bail(back, tr("Horaires invalides: l'heure de fin doit être après l'heure de début."));
      }
      rows.push({ business_id: businessId, staff_id: staffId, weekday: wd, start_minute: hhmmToMin(s), end_minute: hhmmToMin(e) });
    }
  }
  return rows;
}

/** Lit les absences du formulaire de création (off_start / off_end / off_reason, une valeur par ligne). */
function parseTimeOffRows(formData: FormData, businessId: string, staffId: string, back: string, tr: Awaited<ReturnType<typeof getTr>>) {
  const starts = formData.getAll("off_start").map((v) => String(v).trim());
  const ends = formData.getAll("off_end").map((v) => String(v).trim());
  const reasons = formData.getAll("off_reason").map((v) => String(v).trim());
  const rows: { business_id: string; staff_id: string; starts_at: string; ends_at: string; reason: string | null }[] = [];
  starts.forEach((start, i) => {
    const end = ends[i] || start;
    if (!start && !ends[i]) return; // ligne vide
    if (!DATE_RE.test(start) || !DATE_RE.test(end) || end < start) bail(back, tr("Dates invalides."));
    rows.push({
      business_id: businessId,
      staff_id: staffId,
      starts_at: toUtc(start, "00:00").toISOString(),
      ends_at: toUtc(addDays(end, 1), "00:00").toISOString(),
      reason: (reasons[i] ?? "").slice(0, 100) || null,
    });
  });
  return rows;
}

/** Annule la création d'un compte (profil + utilisateur) si la suite échoue. */
async function rollbackAccount(admin: SupabaseClient, userId: string) {
  await admin.from("profiles").delete().eq("id", userId);
  await admin.auth.admin.deleteUser(userId);
}

async function createStaffInner(formData: FormData) {
  const tr = await getTr();
  const back = "/team/new";
  const { supabase, businessId, business, user, role: ctxRole } = await requirePerm("team.create", "/team");
  const name = str(formData, "name");
  const color = str(formData, "color");
  if (!name) bail(back, tr("Le nom est obligatoire."), "name");
  const contact = staffContact(formData, back, tr);

  // Accès à l'application: toujours créé, avec un mot de passe provisoire et un canal d'envoi obligatoire
  const sendVia = str(formData, "send_via");
  if (sendVia !== "email" && sendVia !== "whatsapp") bail(back, tr("Choisissez comment envoyer les accès : email ou WhatsApp."), "send_via");
  const channel: "email" | "whatsapp" = sendVia === "whatsapp" ? "whatsapp" : "email";
  const password = String(formData.get("temp_password") ?? "").trim() || generateTempPassword();
  if (password.length < TEMP_PASSWORD_MIN) bail(back, tr("Le mot de passe provisoire doit contenir au moins 8 caractères."), "temp_password");
  if (password.length > TEMP_PASSWORD_MAX) bail(back, tr("Le mot de passe provisoire est trop long."), "temp_password");

  // On valide tout AVANT de créer, pour ne pas laisser un membre à moitié créé.
  const serviceIds = await servicesInBusiness(
    supabase,
    businessId,
    formData.getAll("service_id").filter((v): v is string => typeof v === "string" && UUID_RE.test(v)),
  );
  const hourRows = parseHourRows(formData, businessId, "", back, tr);
  const offRows = parseTimeOffRows(formData, businessId, "", back, tr);

  // Compte de connexion: créé déjà confirmé, avec l'obligation de changer de mot de passe à la première connexion
  const admin = createAdminClient();
  let accountId: string | null = null;
  {
    if (!(await allow(admin, fingerprint("staff-access", businessId), 20, 3600))) {
      bail(back, tr("Trop de créations d'accès en peu de temps. Réessayez plus tard."));
    }
    const { data: created, error: userError } = await admin.auth.admin.createUser({
      email: contact.email,
      password,
      email_confirm: true,
      user_metadata: { full_name: name },
    });
    if (userError || !created?.user) {
      if (userError?.code === "email_exists" || /already|registered/i.test(userError?.message ?? "")) {
        bail(back, tr("Cette adresse a déjà un compte."), "email");
      }
      if (userError?.code === "weak_password") bail(back, tr("Mot de passe provisoire trop faible. Cliquez sur « Générer »."), "temp_password");
      formFail(tr, "Création de l'accès", userError);
    }
    accountId = created!.user.id;

    const stepError = await setSecurityStep(accountId, "password");
    if (stepError) {
      await rollbackAccount(admin, accountId);
      formFail(tr, "Création de l'accès", stepError);
    }
    const { error: profileError } = await admin
      .from("profiles")
      .insert({ id: accountId, business_id: businessId, full_name: name, role: ctxRole === "owner" ? parseAssignableRole(str(formData, "role")) : "staff" });
    if (profileError) {
      await rollbackAccount(admin, accountId);
      formFail(tr, "Création de l'accès", profileError);
    }
  }

  const { data, error } = await supabase
    .from("staff")
    .insert({
      business_id: businessId,
      name,
      ...contact,
      title: str(formData, "title") || null,
      color: COLOR_RE.test(color) ? color : "#3b82f6",
      active: formData.get("active") !== null ? formData.get("active") === "on" : true,
      bookable_online: formData.get("bookable_online") !== null ? formData.get("bookable_online") === "on" : true,
    })
    .select("id")
    .single();
  if (error || !data) {
    if (accountId) await rollbackAccount(admin, accountId);
    if (isPhoneTaken(error)) bail(back, tr("Ce numéro de téléphone est déjà utilisé."), "phone");
    formFail(tr, "Création", error);
  }
  const newId = data!.id as string;
  const next = `/team/${newId}`;

  if (serviceIds.length) {
    const { error: e } = await supabase
      .from("staff_services")
      .insert(serviceIds.map((service_id) => ({ business_id: businessId, staff_id: newId, service_id })));
    if (e) fail(next, "Enregistrement des services", e);
  }
  if (hourRows.length) {
    const { error: e } = await supabase.from("working_hours").insert(hourRows.map((r) => ({ ...r, staff_id: newId })));
    if (e) fail(next, "Enregistrement des horaires", e);
  }
  if (offRows.length) {
    const { error: e } = await supabase.from("time_off").insert(offRows.map((r) => ({ ...r, staff_id: newId })));
    if (e) fail(next, "Enregistrement des congés", e);
  }

  await audit(supabase, businessId, user.id, "staff.access", "staff", newId);

  // Message d'accès (signé du nom de l'établissement): connexion, mot de passe provisoire, horaires
  const msg = accessMessage(
    {
      staffName: name,
      businessName: business.name,
      email: contact.email,
      password,
      loginUrl: `${siteUrl()}/login`,
      slots: hourRows,
      brandColor: business.brand_color,
      logoUrl: business.logo_url,
    },
    tr,
  );

  // WhatsApp: on ouvre directement l'application avec le message prêt à envoyer au numéro du membre
  if (channel === "whatsapp") redirect(waLink(contact.phone, msg.text));

  // Email: envoi automatique. Seul un échec d'envoi amène sur la page d'envoi manuel.
  const sent = await sendEmail({ to: contact.email, subject: msg.subject, html: msg.html, text: msg.text });
  if (sent.ok) go("/team", "ok", tr("Membre ajouté. Accès et horaires envoyés à {email}.", { email: contact.email }));
  console.error("[createStaff] email d'accès non envoyé", sent.error);

  (await cookies()).set(WELCOME_COOKIE, JSON.stringify({ id: newId, pw: password }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/team/${newId}/welcome`,
    maxAge: 900,
  });
  go(`${next}/welcome`, "error", tr("Membre ajouté, mais l'email n'a pas pu être envoyé. Envoyez le message ci-dessous vous-même."));
}

export type StaffFormState = { error: string; field?: string } | undefined;

/** Création d'un membre. Les erreurs de saisie sont renvoyées au formulaire (qui garde tout ce qui a été saisi). */
export async function createStaff(formData: FormData): Promise<StaffFormState> {
  try {
    await createStaffInner(formData);
  } catch (e) {
    if (e instanceof FormError) return { error: e.message, field: e.field };
    throw e; // redirections et erreurs inattendues
  }
}

/** Copie les horaires d'un membre vers un autre (remplace ceux de la cible). Retourne true si des horaires ont été copiés. */
async function copyHours(supabase: SupabaseClient, businessId: string, fromId: string, toId: string): Promise<boolean> {
  const { data: src } = await supabase
    .from("working_hours")
    .select("weekday, start_minute, end_minute")
    .eq("staff_id", fromId)
    .eq("business_id", businessId);
  if (!src?.length) return false;
  const { error: delErr } = await supabase.from("working_hours").delete().eq("staff_id", toId).eq("business_id", businessId);
  if (delErr) fail(`/team/${toId}`, "Copie des horaires", delErr);
  const { error } = await supabase.from("working_hours").insert(
    src.map((h: { weekday: number; start_minute: number; end_minute: number }) => ({ business_id: businessId, staff_id: toId, ...h })),
  );
  if (error) fail(`/team/${toId}`, "Copie des horaires", error);
  return true;
}

export async function copyWorkingHours(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  const from = str(formData, "copy_from");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const back = `/team/${id}`;
  const { supabase, businessId } = await requirePerm("team.schedule", back);
  if (!UUID_RE.test(from) || from === id) go(back, "error", tr("Choisissez un membre dans la liste."));
  if (!(await staffInBusiness(supabase, businessId, id)) || !(await staffInBusiness(supabase, businessId, from))) {
    go("/team", "error", tr("Membre introuvable."));
  }
  const ok = await copyHours(supabase, businessId, from, id);
  if (!ok) go(back, "error", tr("Ce membre n'a pas encore d'horaires à copier."));
  go(back, "ok", tr("Horaires copiés. Vous pouvez encore les ajuster."));
}

export async function updateStaff(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const back = `/team/${id}`;
  const ctx = await requirePerm("team.edit", back);
  const { supabase, businessId } = ctx;
  const account = await requireMemberAccess(ctx, id, back);
  const name = str(formData, "name");
  const color = str(formData, "color");
  if (!name) go(back, "error", tr("Le nom est obligatoire."));
  const contact = staffContact(formData, back, tr);

  const managerId = str(formData, "manager_id");
  const managerPatch =
    ctx.role === "owner" && formData.has("manager_id")
      ? { manager_id: UUID_RE.test(managerId) && managerId !== id && (await staffInBusiness(supabase, businessId, managerId)) ? managerId : null }
      : {};

  const { error } = await supabase
    .from("staff")
    .update({
      ...managerPatch,
      name,
      ...contact,
      title: str(formData, "title") || null,
      color: COLOR_RE.test(color) ? color : "#3b82f6",
      bookable_online: formData.get("bookable_online") === "on",
    })
    .eq("id", id)
    .eq("business_id", businessId);
  if (isPhoneTaken(error)) go(back, "error", tr("Ce numéro de téléphone est déjà utilisé."));
  if (error) fail(back, "Modification", error);

  // Seul le propriétaire change le rôle (jamais celui d'un propriétaire)
  if (ctx.role === "owner" && account && account.role !== "owner" && account.id !== ctx.user.id) {
    const newRole = parseAssignableRole(str(formData, "role"));
    if (formData.get("role") !== null && newRole !== account.role) {
      const { error: roleError } = await createAdminClient().from("profiles").update({ role: newRole }).eq("id", account.id).eq("business_id", businessId);
      if (roleError) fail(back, "Modification du rôle", roleError);
      await audit(supabase, businessId, ctx.user.id, "user.role", "user", account.id);
    }
  }
  go("/team", "ok", tr("Membre enregistré."));
}

export async function deleteStaff(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const back = `/team/${id}`;
  const ctx = await requirePerm("team.edit", back);
  const { supabase, businessId, user } = ctx;
  if (!(await staffInBusiness(supabase, businessId, id))) go("/team", "error", tr("Membre introuvable."));
  const account = await requireMemberAccess(ctx, id, back);
  if (account?.role === "owner" || account?.id === user.id) go(back, "error", tr("Action impossible pour ce membre."));
  const comment = str(formData, "comment").slice(0, 500);
  if (!comment) go(back, "error", tr("Le commentaire est obligatoire."));

  // Un membre qui a des rendez-vous ne peut pas être supprimé (l'historique serait perdu): on le désactive.
  const { count } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("business_id", businessId)
    .eq("staff_id", id);
  if (count && count > 0) {
    go(back, "error", tr("Ce membre a des rendez-vous. Suspendez-le (⏸️) plutôt que de le supprimer, pour conserver l'historique."));
  }

  await logWithComment(ctx, "staff.delete", id, comment, back);

  for (const table of ["staff_services", "working_hours", "time_off"]) {
    const { error } = await supabase.from(table).delete().eq("staff_id", id).eq("business_id", businessId);
    if (error) fail(back, "Suppression", error);
  }
  const { error } = await supabase.from("staff").delete().eq("id", id).eq("business_id", businessId);
  if (error) {
    if (error.code === "23503") {
      go(back, "error", tr("Ce membre est lié à d'autres données. Suspendez-le (⏸️) plutôt que de le supprimer."));
    }
    fail(back, "Suppression", error);
  }
  go("/team", "ok", tr("Membre supprimé."));
}

export async function saveStaffServices(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const back = `/team/${id}`;
  const { supabase, businessId } = await requirePerm("team.schedule", back);

  if (!(await staffInBusiness(supabase, businessId, id))) go("/team", "error", tr("Membre introuvable."));
  const ids = await servicesInBusiness(
    supabase,
    businessId,
    formData.getAll("service_id").filter((v): v is string => typeof v === "string" && UUID_RE.test(v)),
  );

  const { error: delErr } = await supabase.from("staff_services").delete().eq("staff_id", id).eq("business_id", businessId);
  if (delErr) fail(back, "Modification", delErr);
  if (ids.length) {
    const { error } = await supabase
      .from("staff_services")
      .insert(ids.map((service_id) => ({ business_id: businessId, staff_id: id, service_id })));
    if (error) fail(back, "Modification", error);
  }
  go(back, "ok", tr("Services enregistrés."));
}

export async function saveWorkingHours(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const back = `/team/${id}`;
  const { supabase, businessId } = await requirePerm("team.schedule", back);
  if (!(await staffInBusiness(supabase, businessId, id))) go("/team", "error", tr("Membre introuvable."));

  const rows = parseHourRows(formData, businessId, id, back, tr);

  const { error: delErr } = await supabase.from("working_hours").delete().eq("staff_id", id).eq("business_id", businessId);
  if (delErr) fail(back, "Modification", delErr);
  if (rows.length) {
    const { error } = await supabase.from("working_hours").insert(rows);
    if (error) fail(back, "Modification", error);
  }
  go(back, "ok", tr("Horaires enregistrés."));
}

/** Ses propres congés passent par une demande approuvée par quelqu'un d'autre (sauf le propriétaire). */
async function guardOwnLeave(ctx: Awaited<ReturnType<typeof getContext>>, staffId: string | null | undefined) {
  if (ctx.role === "owner" || !staffId) return;
  const own = await ownStaff(createAdminClient(), ctx.businessId, ctx.user.email);
  if (own && own.id === staffId) go("/leave", "error", "Vos propres congés passent par une demande d'approbation.");
}

/** Vérifie que l'utilisateur a le droit de modifier CE membre (propriétaire: tous; chef d'équipe: les membres « Équipe »). */
async function requireMemberAccess(ctx: Awaited<ReturnType<typeof getContext>>, staffId: string, back: string) {
  const admin = createAdminClient();
  const { data } = await ctx.supabase.from("staff").select("email").eq("id", staffId).eq("business_id", ctx.businessId).maybeSingle();
  if (!data) go("/team", "error", "Membre introuvable.");
  const account = await memberAccount(admin, ctx.businessId, data!.email as string | null);
  if (!canManageMember(ctx.role, account?.role ?? "staff")) go(back, "error", "Vous ne pouvez pas modifier ce membre.");
  return account;
}

const TIME_OFF_MSG = "Seul le propriétaire peut modifier les congés et fermetures.";

export async function addTimeOff(formData: FormData) {
  const tr = await getTr();
  const staffId = str(formData, "staff_id");
  const start = str(formData, "start");
  const end = str(formData, "end") || start;
  const reason = str(formData, "reason").slice(0, 100) || null;
  const back = UUID_RE.test(staffId) ? `/team/${staffId}` : "/settings";
  const ctx = await requirePerm("team.schedule", back, TIME_OFF_MSG);
  const { supabase, businessId } = ctx;
  if (!UUID_RE.test(staffId) && !ctx.can("settings.edit")) go("/dashboard", "error", tr(TIME_OFF_MSG));
  await guardOwnLeave(ctx, staffId);
  if (UUID_RE.test(staffId) && !(await staffInBusiness(supabase, businessId, staffId))) {
    go("/team", "error", tr("Membre introuvable."));
  }

  if (!DATE_RE.test(start) || !DATE_RE.test(end) || end < start) go(back, "error", tr("Dates invalides."));
  const { error } = await supabase.from("time_off").insert({
    business_id: businessId,
    staff_id: UUID_RE.test(staffId) ? staffId : null,
    starts_at: toUtc(start, "00:00").toISOString(),
    ends_at: toUtc(addDays(end, 1), "00:00").toISOString(),
    reason,
  });
  if (error) fail(back, "Ajout", error);
  go(back, "ok", tr("Congé ou fermeture ajouté."));
}

export async function deleteTimeOff(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  const staffId = str(formData, "staff_id");
  const back = UUID_RE.test(staffId) ? `/team/${staffId}` : "/settings";
  const ctx = await requirePerm("team.schedule", back, TIME_OFF_MSG);
  const { supabase, businessId } = ctx;
  if (!UUID_RE.test(id)) go(back, "error", tr("Introuvable."));
  const { data: target } = await supabase.from("time_off").select("staff_id").eq("id", id).eq("business_id", businessId).maybeSingle();
  await guardOwnLeave(ctx, target?.staff_id as string | null | undefined);
  const { error } = await supabase.from("time_off").delete().eq("id", id).eq("business_id", businessId);
  if (error) fail(back, "Suppression", error);
  go(back, "ok", tr("Supprimé."));
}

export async function updateTimeOff(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  const staffId = str(formData, "staff_id");
  const start = str(formData, "start");
  const end = str(formData, "end") || start;
  const reason = str(formData, "reason").slice(0, 100) || null;
  const back = UUID_RE.test(staffId) ? `/team/${staffId}` : "/settings";
  const ctx = await requirePerm("team.schedule", back, TIME_OFF_MSG);
  const { supabase, businessId } = ctx;
  if (!UUID_RE.test(id)) go(back, "error", tr("Introuvable."));
  const { data: target } = await supabase.from("time_off").select("staff_id").eq("id", id).eq("business_id", businessId).maybeSingle();
  await guardOwnLeave(ctx, target?.staff_id as string | null | undefined);
  if (!DATE_RE.test(start) || !DATE_RE.test(end) || end < start) go(back, "error", tr("Dates invalides."));
  const { error } = await supabase
    .from("time_off")
    .update({
      starts_at: toUtc(start, "00:00").toISOString(),
      ends_at: toUtc(addDays(end, 1), "00:00").toISOString(),
      reason,
    })
    .eq("id", id)
    .eq("business_id", businessId);
  if (error) fail(back, "Modification", error);
  go(back, "ok", tr("Modifié."));
}

/** Nouveau mot de passe provisoire pour un membre, puis page d'envoi (WhatsApp ou email). */
export async function renewAccess(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const ctx = await requirePerm("team.create", "/team");
  const { supabase, businessId, user } = ctx;
  const account = await requireMemberAccess(ctx, id, "/team");
  if (!account) go("/team", "error", tr("Ce membre n'a pas de compte de connexion."));
  if (account!.role === "owner" || account!.id === user.id) go("/team", "error", tr("Nouveaux accès impossibles pour ce membre."));

  const admin = createAdminClient();
  if (!(await allow(admin, fingerprint("staff-access", businessId), 20, 3600))) {
    go("/team", "error", tr("Trop de créations d'accès en peu de temps. Réessayez plus tard."));
  }
  // Changement de mot de passe obligatoire posé AVANT le nouveau mot de passe
  const stepError = await setSecurityStep(account!.id, "password");
  if (stepError) fail("/team", "Création de l'accès", stepError);
  const password = generateTempPassword();
  const { error } = await admin.auth.admin.updateUserById(account!.id, { password });
  if (error) fail("/team", "Création de l'accès", error);
  await audit(supabase, businessId, user.id, "staff.access", "staff", id);

  (await cookies()).set(WELCOME_COOKIE, JSON.stringify({ id, pw: password }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: `/team/${id}/welcome`,
    maxAge: 900,
  });
  redirect(`/team/${id}/welcome`);
}

/** Trace le commentaire obligatoire dans le journal. S'il ne peut pas être enregistré, l'action est abandonnée. */
async function logWithComment(ctx: Awaited<ReturnType<typeof getContext>>, action: string, staffId: string, comment: string, back: string) {
  const admin = createAdminClient();
  const { data } = await admin.from("staff").select("name").eq("id", staffId).eq("business_id", ctx.businessId).maybeSingle();
  const { error } = await admin.from("audit_logs").insert({
    business_id: ctx.businessId,
    user_id: ctx.user.id,
    action,
    entity: "staff",
    entity_id: staffId,
    meta: { comment, name: data?.name ?? null },
  });
  if (error) fail(back, "Enregistrement du commentaire", error);
}

/** Suspend (commentaire obligatoire) ou réactive un membre et son compte de connexion. */
export async function setSuspended(formData: FormData) {
  const tr = await getTr();
  const id = str(formData, "id");
  if (!UUID_RE.test(id)) go("/team", "error", tr("Membre introuvable."));
  const ctx = await requirePerm("team.edit", "/team");
  const { supabase, businessId, user } = ctx;
  const account = await requireMemberAccess(ctx, id, "/team");
  if (account?.role === "owner" || account?.id === user.id) go("/team", "error", tr("Action impossible pour ce membre."));

  const suspend = str(formData, "suspend") === "1";
  const comment = str(formData, "comment").slice(0, 500);
  if (suspend && !comment) go("/team", "error", tr("Le commentaire est obligatoire."));
  if (suspend) await logWithComment(ctx, "staff.suspend", id, comment, "/team");

  if (account) {
    const { error } = await createAdminClient().auth.admin.updateUserById(account.id, { ban_duration: suspend ? "876000h" : "none" });
    if (error) fail("/team", "Suspension", error);
  }
  const { error } = await supabase.from("staff").update({ active: !suspend }).eq("id", id).eq("business_id", businessId);
  if (error) fail("/team", "Suspension", error);
  if (!suspend) await audit(supabase, businessId, user.id, "staff.reactivate", "staff", id);
  go("/team", "ok", suspend ? tr("Membre suspendu.") : tr("Membre réactivé."));
}
