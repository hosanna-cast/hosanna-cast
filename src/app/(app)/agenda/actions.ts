"use server";

import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { audit } from "@/lib/audit";
import { DATE_RE, TIME_RE, toUtc } from "@/lib/time";
import { fail, go, str, UUID_RE } from "@/lib/form";
import { staffInBusiness } from "@/lib/guards";
import { syncReminder } from "@/lib/reminders";
import type { Status } from "@/lib/types";
import { getTr } from "@/lib/lang";
import { notifyStaff } from "@/lib/staff-notify";
import { statusLocked } from "@/lib/status-lock";
import { clientLinks } from "@/lib/client-link";
import { channelFor, sendNoticeEmail, type NoticeKind } from "@/lib/notify";
import type { SupabaseClient } from "@supabase/supabase-js";

const OVERLAP_MSG = "Ce créneau est déjà pris ou complet pour cet intervenant. Choisissez une autre heure.";

export async function createAppointment(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, user } = await getContext();
  const date = str(formData, "date");
  const time = str(formData, "time");
  const serviceId = str(formData, "service_id");
  const staffId = str(formData, "staff_id");
  let clientId = str(formData, "client_id");
  const notes = str(formData, "notes");
  const status = str(formData, "status") === "pending" ? "pending" : "confirmed";

  const back = `/agenda/new?date=${DATE_RE.test(date) ? date : ""}&staff=${staffId}&client=${clientId}`;
  if (!DATE_RE.test(date) || !TIME_RE.test(time)) go(back, "error", tr("Date ou heure invalide."));
  if (!UUID_RE.test(serviceId) || !UUID_RE.test(staffId)) go(back, "error", tr("Choisissez un service et un intervenant."));

  if (!(await staffInBusiness(supabase, businessId, staffId))) go(back, "error", tr("Intervenant introuvable."));

  const { data: service } = await supabase
    .from("services")
    .select("id, duration_min, price_minor")
    .eq("id", serviceId)
    .eq("business_id", businessId)
    .maybeSingle();
  if (!service) go(back, "error", tr("Service introuvable."));

  // Client existant ou nouveau client
  let client: { id: string; email: string | null; email_consent: boolean } | null = null;
  if (UUID_RE.test(clientId)) {
    const { data } = await supabase
      .from("clients")
      .select("id, email, email_consent")
      .eq("id", clientId)
      .eq("business_id", businessId)
      .maybeSingle();
    client = data;
  } else {
    const name = str(formData, "new_name");
    if (!name) go(back, "error", tr("Choisissez un client ou saisissez le nom d'un nouveau client."));
    const email = str(formData, "new_email") || null;
    const consent = formData.get("new_consent") === "on" && !!email;
    const { data, error } = await supabase
      .from("clients")
      .insert({
        business_id: businessId,
        staff_id: staffId,
        full_name: name,
        phone: str(formData, "new_phone") || null,
        email,
        email_consent: consent,
        consent_at: consent ? new Date().toISOString() : null,
      })
      .select("id, email, email_consent")
      .single();
    if (error || !data) fail(back, "Création du client", error);
    client = data;
    clientId = data!.id;
    await audit(supabase, businessId, user.id, "client.create", "client", data!.id);
  }
  if (!client) go(back, "error", tr("Client introuvable."));

  const startsAt = toUtc(date, time);
  const endsAt = new Date(startsAt.getTime() + service!.duration_min * 60_000);

  const { data: appt, error } = await supabase
    .from("appointments")
    .insert({
      business_id: businessId,
      client_id: client!.id,
      staff_id: staffId,
      service_id: serviceId,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
      status,
      source: "internal",
      notes: notes || null,
      price_minor: service!.price_minor,
    })
    .select("id, status, starts_at")
    .single();
  if (error || !appt) {
    if (error?.code === "23P01") go(back, "error", OVERLAP_MSG);
    fail(back, "Création", error);
  }

  await syncReminder(supabase, businessId, appt!, client!);
  await audit(supabase, businessId, user.id, "appointment.create", "appointment", appt!.id);
  await notifyStaff("new", appt!.id, staffId, user.email);
  go(`/agenda?date=${date}`, "ok", tr("Rendez-vous créé."));
}


/**
 * Prévient le client selon sa préférence de contact.
 * - Email: envoyé automatiquement.
 * - WhatsApp / appel: impossible à envoyer automatiquement, la page du rendez-vous propose
 *   le message prêt à envoyer (voir ?notify=...).
 * Retourne les paramètres à ajouter à l'adresse de retour.
 */
async function notifyClient(
  supabase: SupabaseClient,
  businessId: string,
  business: { name: string; address: string | null; logo_url?: string | null; brand_color?: string | null },
  kind: NoticeKind,
  appt: { id: string; starts_at: string; client_id: string; service_id: string; staff_id: string; contact_preference?: "whatsapp" | "phone" | "email" | null; notes?: string | null },
): Promise<string> {
  const [{ data: client }, { data: service }, { data: staff }] = await Promise.all([
    supabase.from("clients").select("*").eq("id", appt.client_id).eq("business_id", businessId).maybeSingle(),
    supabase.from("services").select("name").eq("id", appt.service_id).maybeSingle(),
    supabase.from("staff").select("name").eq("id", appt.staff_id).maybeSingle(),
  ]);
  let qs = `notify=${kind}`;
  if (channelFor({ contact_preference: client?.contact_preference ?? appt.contact_preference, notes: appt.notes }, client) === "email") {
    const mail = await sendNoticeEmail(kind, client?.email, {
      clientName: client?.full_name ?? "",
      startsAt: appt.starts_at,
      businessName: business.name,
      address: business.address,
      serviceName: service?.name,
      staffName: staff?.name,
      ...(await clientLinks(appt.id)),
      logoUrl: business.logo_url,
      brandColor: business.brand_color,
    });
    qs += `&mail=${mail}`;
  }
  return qs;
}

const STATUSES: Status[] = ["pending", "confirmed", "cancelled", "no_show", "done"];

export async function setStatus(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, user, business } = await getContext();
  const id = str(formData, "id");
  const status = str(formData, "status") as Status;
  if (!UUID_RE.test(id) || !STATUSES.includes(status)) redirect("/agenda");
  const back = `/agenda/${id}`;

  const { data: current } = await supabase.from("appointments").select("staff_id").eq("id", id).eq("business_id", businessId).maybeSingle();
  if (!current) redirect("/agenda");
  if (await statusLocked(supabase, businessId, user.email, current!.staff_id)) {
    go(back, "error", tr("Seule la personne concernée peut changer le statut."));
  }

  const { data: appt, error } = await supabase
    .from("appointments")
    .update({ status, cancelled_at: status === "cancelled" ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("business_id", businessId)
    .select("*")
    .single();
  if (error || !appt) {
    if (error?.code === "23P01") go(back, "error", OVERLAP_MSG);
    fail(back, "Modification", error);
  }

  const { data: client } = await supabase
    .from("clients")
    .select("email, email_consent")
    .eq("id", appt!.client_id)
    .maybeSingle();
  await syncReminder(supabase, businessId, appt!, client ?? {});
  await audit(supabase, businessId, user.id, "appointment.status", "appointment", id, { status });
  if (status === "cancelled") await notifyStaff("cancelled", id, appt!.staff_id, user.email);
  // Confirmation ou annulation: le client est prévenu selon sa préférence de contact
  if (status === "confirmed" || status === "cancelled") {
    const qs = await notifyClient(supabase, businessId, business, status, appt!);
    go(`${back}?${qs}`, "ok", status === "confirmed" ? tr("Rendez-vous confirmé.") : tr("Rendez-vous annulé."));
  }
  go(back, "ok", tr("Statut mis à jour."));
}

export async function moveAppointment(formData: FormData) {
  const tr = await getTr();
  const { supabase, businessId, user, business } = await getContext();
  const id = str(formData, "id");
  const date = str(formData, "date");
  const time = str(formData, "time");
  const staffId = str(formData, "staff_id");
  const back = `/agenda/${id}`;
  if (!UUID_RE.test(id) || !UUID_RE.test(staffId)) redirect("/agenda");
  if (!DATE_RE.test(date) || !TIME_RE.test(time)) go(back, "error", tr("Date ou heure invalide."));

  if (!(await staffInBusiness(supabase, businessId, staffId))) go(back, "error", tr("Intervenant introuvable."));

  const { data: current } = await supabase
    .from("appointments")
    .select("starts_at, ends_at, staff_id")
    .eq("id", id)
    .eq("business_id", businessId)
    .maybeSingle();
  if (!current) redirect("/agenda");

  // Sans ce contrôle, on pourrait s'attribuer le rendez-vous pour contourner la règle du statut
  if (staffId !== current!.staff_id && (await statusLocked(supabase, businessId, user.email, current!.staff_id))) {
    go(back, "error", tr("Seule la personne concernée peut transférer ce rendez-vous."));
  }

  const duration = new Date(current!.ends_at).getTime() - new Date(current!.starts_at).getTime();
  const startsAt = toUtc(date, time);
  const { data: appt, error } = await supabase
    .from("appointments")
    .update({
      staff_id: staffId,
      starts_at: startsAt.toISOString(),
      ends_at: new Date(startsAt.getTime() + duration).toISOString(),
    })
    .eq("id", id)
    .eq("business_id", businessId)
    .select("*")
    .single();
  if (error || !appt) {
    if (error?.code === "23P01") go(back, "error", OVERLAP_MSG);
    fail(back, "Déplacement", error);
  }

  const { data: client } = await supabase
    .from("clients")
    .select("email, email_consent")
    .eq("id", appt!.client_id)
    .maybeSingle();
  await syncReminder(supabase, businessId, appt!, client ?? {});
  await audit(supabase, businessId, user.id, "appointment.move", "appointment", id);
  if (staffId !== current!.staff_id) {
    await notifyStaff("removed", id, current!.staff_id, user.email);
    await notifyStaff("new", id, staffId, user.email);
  } else if (startsAt.getTime() !== new Date(current!.starts_at).getTime()) {
    await notifyStaff("moved", id, staffId, user.email);
  }
  const qs = await notifyClient(supabase, businessId, business, "moved", appt!);
  go(`/agenda/${id}?${qs}`, "ok", tr("Rendez-vous déplacé."));
}

